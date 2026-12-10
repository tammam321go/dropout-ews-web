/* Prediction engine: runs the exported Gradient Boosting model in the browser.
 * preprocess() reproduces the scikit-learn ColumnTransformer (median/most-frequent imputation,
 * standard scaling, one-hot encoding), predict() walks the 100 trees, and treeShap() is the exact
 * TreeSHAP algorithm (Lundberg et al., 2018), the same algorithm shap.TreeExplainer uses.
 * tools/test_model.js checks the outputs against Python (scikit-learn + shap).
 */
(function (root) {
  "use strict";

  const LABELS = {
    age: "Age (years)", sex: "Sex", grade_last_year: "Class attended last year",
    over_age: "Years over-age for class", relation_to_head: "Relation to household head",
    mother_alive: "Mother alive", father_alive: "Father alive", lives_with_mother: "Lives with mother",
    lives_with_father: "Lives with father", mother_edu: "Mother's education", father_edu: "Father's education",
    head_edu: "Household head's education", wealth_quintile: "Wealth quintile", area: "Area", division: "Division",
    ethnicity: "Ethnicity", household_size: "Household size", children_5_17: "Children aged 5-17 in household",
    has_electricity: "Electricity", has_mobile: "Mobile phone", has_internet: "Internet at home",
    owns_land: "Owns farm land", has_bank_account: "Bank account", owns_house: "Owns the dwelling",
  };
  const EDU = { 0: "None / pre-primary", 1: "Primary", 2: "Secondary", 3: "Higher secondary or above" };
  const WEALTH = { 1: "1 (poorest)", 2: "2", 3: "3", 4: "4", 5: "5 (richest)" };
  const YES_NO = ["mother_alive", "father_alive", "lives_with_mother", "lives_with_father", "has_electricity",
    "has_mobile", "has_internet", "owns_land", "has_bank_account", "owns_house"];

  const isMissing = (v) => v === null || v === undefined || v === "" || (typeof v === "number" && isNaN(v));

  function featureColumns(M) {
    return M.numeric.names.concat(M.categorical.map((c) => c.name));
  }

  function computeOverAge(age, grade) {
    return (age - 1) - (grade + 5);
  }

  /* Fill over_age if it is missing (same rule as notebook 02 with age as school-entry age). */
  function completeRow(row) {
    const r = Object.assign({}, row);
    if (isMissing(r.over_age) && !isMissing(r.age) && !isMissing(r.grade_last_year)) {
      r.over_age = computeOverAge(Number(r.age), Number(r.grade_last_year));
    }
    return r;
  }

  function preprocess(row, M) {
    const x = [];
    M.numeric.names.forEach((name, i) => {
      let v = row[name];
      v = isMissing(v) ? M.numeric.fill[i] : Number(v);
      if (isNaN(v)) v = M.numeric.fill[i];
      x.push((v - M.numeric.mean[i]) / M.numeric.scale[i]);
    });
    M.categorical.forEach((c) => {
      let v = row[c.name];
      v = isMissing(v) ? c.fill : String(v).trim();
      c.columns.forEach((col) => x.push(v === col ? 1 : 0));
    });
    return x;
  }

  function rawScore(x, M) {
    let s = M.baseline;
    for (const t of M.trees) {
      let n = 0;
      while (!t.leaf[n]) n = x[t.feature[n]] <= t.threshold[n] ? t.left[n] : t.right[n];
      s += t.value[n];
    }
    return s;
  }

  const sigmoid = (z) => 1 / (1 + Math.exp(-z));

  function predict(row, M) {
    return sigmoid(rawScore(preprocess(completeRow(row), M), M));
  }

  /* ---------------- exact TreeSHAP ---------------- */
  function extendPath(fi, zf, of, pw, d, zero, one, feat) {
    fi[d] = feat; zf[d] = zero; of[d] = one; pw[d] = d === 0 ? 1 : 0;
    for (let i = d - 1; i >= 0; i--) {
      pw[i + 1] += one * pw[i] * (i + 1) / (d + 1);
      pw[i] = zero * pw[i] * (d - i) / (d + 1);
    }
  }

  function unwindPath(fi, zf, of, pw, d, p) {
    const one = of[p], zero = zf[p];
    let next = pw[d];
    for (let i = d - 1; i >= 0; i--) {
      if (one !== 0) {
        const tmp = pw[i];
        pw[i] = next * (d + 1) / ((i + 1) * one);
        next = tmp - pw[i] * zero * (d - i) / (d + 1);
      } else {
        pw[i] = (pw[i] * (d + 1)) / (zero * (d - i));
      }
    }
    for (let i = p; i < d; i++) { fi[i] = fi[i + 1]; zf[i] = zf[i + 1]; of[i] = of[i + 1]; }
  }

  function unwoundSum(fi, zf, of, pw, d, p) {
    const one = of[p], zero = zf[p];
    let next = pw[d], total = 0;
    for (let i = d - 1; i >= 0; i--) {
      if (one !== 0) {
        const tmp = next * (d + 1) / ((i + 1) * one);
        total += tmp;
        next = pw[i] - tmp * zero * ((d - i) / (d + 1));
      } else {
        total += (pw[i] / zero) / ((d - i) / (d + 1));
      }
    }
    return total;
  }

  function recurse(t, x, phi, node, d, pfi, pzf, pof, ppw, zero, one, feat) {
    const fi = pfi.slice(), zf = pzf.slice(), of = pof.slice(), pw = ppw.slice();
    extendPath(fi, zf, of, pw, d, zero, one, feat);
    if (t.leaf[node]) {
      for (let i = 1; i <= d; i++) {
        const w = unwoundSum(fi, zf, of, pw, d, i);
        phi[fi[i]] += w * (of[i] - zf[i]) * t.value[node];
      }
      return;
    }
    const split = t.feature[node];
    const hot = x[split] <= t.threshold[node] ? t.left[node] : t.right[node];
    const cold = hot === t.left[node] ? t.right[node] : t.left[node];
    const w = t.count[node];
    let inZero = 1, inOne = 1, p = 0;
    while (p <= d && fi[p] !== split) p++;
    if (p !== d + 1) {
      inZero = zf[p]; inOne = of[p];
      unwindPath(fi, zf, of, pw, d, p);
      d -= 1;
    }
    recurse(t, x, phi, hot, d + 1, fi, zf, of, pw, (t.count[hot] / w) * inZero, inOne, split);
    recurse(t, x, phi, cold, d + 1, fi, zf, of, pw, (t.count[cold] / w) * inZero, 0, split);
  }

  function nodeExpectation(t, n) {
    if (t.leaf[n]) return t.value[n];
    const l = t.left[n], r = t.right[n];
    return (t.count[l] * nodeExpectation(t, l) + t.count[r] * nodeExpectation(t, r)) / t.count[n];
  }

  let _expected = null;
  function expectedValue(M) {
    if (_expected === null) _expected = M.baseline + M.trees.reduce((s, t) => s + nodeExpectation(t, 0), 0);
    return _expected;
  }

  /* SHAP values (log-odds) for the encoded columns. */
  function treeShap(x, M) {
    const phi = new Array(x.length).fill(0);
    for (const t of M.trees) recurse(t, x, phi, 0, 0, [], [], [], [], 1, 1, -1);
    return phi;
  }

  /* SHAP values summed back to the 24 original features. */
  function explain(row, M) {
    const r = completeRow(row);
    const x = preprocess(r, M);
    const phi = treeShap(x, M);
    const byFeature = {};
    featureColumns(M).forEach((f) => (byFeature[f] = 0));
    phi.forEach((v, i) => (byFeature[M.encoded_groups[i]] += v));
    return { row: r, score: sigmoid(rawScore(x, M)), contributions: byFeature, base: expectedValue(M) };
  }

  function bandOf(score, insights) {
    const b = insights.bands;
    if (score >= b.threshold) return "High";
    if (score >= b.watch_cutoff) return "Watch";
    return "Low";
  }

  /* Share of held-out test children with a lower score (0-100). Same as numpy searchsorted(side="right"). */
  function percentileOf(score, q) {
    let lo = 0, hi = q.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (q[mid] <= score) lo = mid + 1; else hi = mid; }
    return (lo / q.length) * 100;
  }

  function describe(f, v) {
    if (isMissing(v)) return "unknown";
    if (YES_NO.includes(f)) return Number(v) === 1 ? "yes" : "no";
    if (["mother_edu", "father_edu", "head_edu"].includes(f)) return EDU[Math.round(v)] ?? String(v);
    if (f === "wealth_quintile") return WEALTH[Math.round(v)] ?? String(v);
    if (f === "grade_last_year") return Math.round(v) === 0 ? "pre-primary" : `Class ${Math.round(v)}`;
    if (f === "over_age") {
      const k = Math.round(v);
      return k === 0 ? "on time" : k > 0 ? `${k} yr older than usual` : `${-k} yr younger than usual`;
    }
    return typeof v === "number" ? String(+v.toFixed(4)) : String(v);
  }

  /* Rule-based follow-up suggestions (NOT part of the ML model), same rules as the original app. */
  function suggestedActions(row, contrib) {
    const up = Object.entries(contrib).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const top = new Set(up.slice(0, 6).map(([f]) => f));
    const num = (k, dflt) => (isMissing(row[k]) ? dflt : Number(row[k]));
    const acts = [];
    const g = num("grade_last_year", null);
    if (top.has("grade_last_year") && [5, 8, 10].includes(g))
      acts.push("Transition year: confirm the child is enrolled at the next level (primary to secondary, JSC, or SSC to HSC) before term starts.");
    if (top.has("over_age") && num("over_age", 0) >= 1)
      acts.push("Over-age for class: offer catch-up or remedial learning so the child does not fall further behind.");
    if (top.has("age") && num("age", 0) >= 13)
      acts.push("Adolescent: check for work demands (paid or family work) or early-marriage pressure; involve the parents.");
    if (top.has("wealth_quintile") && num("wealth_quintile", 5) <= 2)
      acts.push("Poor household: check eligibility for stipend or cash-support programmes.");
    if (top.has("mother_edu") || top.has("head_edu"))
      acts.push("Low parental education: plan a home visit or parent meeting about the value of continuing school.");
    if (top.has("relation_to_head") && ["Other relative", "Domestic worker", "Grandchild"].includes(row.relation_to_head))
      acts.push("Not a child of the household head: refer to a social worker or child-protection focal point.");
    if ((top.has("lives_with_mother") && num("lives_with_mother", 1) === 0) || (top.has("lives_with_father") && num("lives_with_father", 1) === 0))
      acts.push("Lives apart from a parent: identify the main caregiver and keep them in contact with the school.");
    if (top.has("children_5_17") && num("children_5_17", 0) >= 3)
      acts.push("Many school-age children at home: check if siblings also need support (fees, materials).");
    if (!acts.length) acts.push("No specific trigger: keep routine attendance monitoring.");
    return acts;
  }

  root.Engine = { LABELS, EDU, WEALTH, featureColumns, computeOverAge, completeRow, preprocess, predict, treeShap,
    explain, expectedValue, bandOf, percentileOf, describe, suggestedActions, isMissing };
})(typeof window !== "undefined" ? window : globalThis);
