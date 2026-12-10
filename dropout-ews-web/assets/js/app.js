/* Page rendering, routing and interaction. Data comes from data/site.js (results), data/model.js (model)
 * and data/team.js (team). All finding texts are taken unchanged from SITE.text. */
(function () {
  "use strict";
  const S = window.SITE, M = window.MODEL, TEAM = window.TEAM, E = window.Engine, C = window.Charts;
  const I = S.insights, T = S.text, INFO = S.info, B = I.bands, D = I.dataset;
  const COLORS = { High: "#b42318", Watch: "#b54708", Low: "#067647", navy: "#1d4f86", grey: "#98a2b3", red: "#c0392b", green: "#2e8b57" };

  /* ---------------- helpers ---------------- */
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>");
  const f3 = (v) => (typeof v === "number" ? v.toFixed(3) : esc(v));
  const pyRound = (x) => { const r = Math.round(x); return Math.abs(x % 1) === 0.5 ? (r % 2 === 0 ? r : r - 1) : r; };

  const head = (eyebrow, title, lead) =>
    `<div class="page-head"><div class="eyebrow">${eyebrow}</div><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}</div>`;
  const finding = (text, tag = "Finding", warn = false) =>
    `<div class="finding${warn ? " warn" : ""}"><span class="tag">${esc(tag)}</span>${md(text)}</div>`;
  const kpis = (list, cls = "g4") =>
    `<div class="grid ${cls}">${list.map((k) => `<div class="kpi"><div class="label">${esc(k.label)}</div><div class="value">${esc(k.value)}</div>${k.sub ? `<div class="sub">${esc(k.sub)}</div>` : ""}</div>`).join("")}</div>`;
  const fig = (name, num, caption) =>
    `<figure><img src="figures/${name}.png" alt="${esc(caption)}" data-caption="Figure ${num}. ${esc(caption)}"><figcaption><b>Figure ${num}.</b> ${esc(caption)}</figcaption></figure>`;
  function table(cols, rows, opts = {}) {
    const th = cols.map((c) => `<th class="${c.num ? "num" : ""}">${esc(c.label)}</th>`).join("");
    const tr = rows.map((r, i) => `<tr class="${opts.hl && opts.hl(r, i) ? "hl" : ""}">${cols.map((c) => {
      const v = c.html ? c.html(r) : c.fmt ? c.fmt(r[c.key], r) : esc(r[c.key]);
      return `<td class="${c.num ? "num" : ""}">${v}</td>`;
    }).join("")}</tr>`).join("");
    return `<div class="table-wrap"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
  }
  const barCell = (v, max, txt) =>
    `<div class="bar-cell"><div class="track"><div class="fill" style="width:${Math.max(0, Math.min(100, (v / max) * 100))}%"></div></div><span class="num">${txt}</span></div>`;
  function tabs(id, items) {
    return `<div class="tabs" data-tabs="${id}">${items.map((t, i) => `<button class="tab${i ? "" : " active"}" data-tab="${t.id}">${esc(t.label)}</button>`).join("")}</div>
      ${items.map((t, i) => `<div class="tab-panel${i ? "" : " active"}" data-panel="${id}:${t.id}">${t.html}</div>`).join("")}`;
  }
  function wireTabs(root, onShow) {
    $$("[data-tabs]", root).forEach((bar) => {
      const id = bar.dataset.tabs;
      bar.addEventListener("click", (e) => {
        const b = e.target.closest(".tab"); if (!b) return;
        $$(".tab", bar).forEach((x) => x.classList.toggle("active", x === b));
        $$(`[data-panel^="${id}:"]`, root).forEach((p) => p.classList.toggle("active", p.dataset.panel === `${id}:${b.dataset.tab}`));
        if (onShow) onShow(id, b.dataset.tab);
      });
    });
  }
  function seg(name, options, value) {
    return `<div class="seg" data-seg="${name}">${options.map(([v, l]) => `<button type="button" data-v="${esc(v)}" class="${String(v) === String(value) ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;
  }
  function download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  const rateOf = (t, g) => I.eda[t].find((r) => String(r.group) === String(g));

  /* ---------------- pages ---------------- */
  const pages = {};

  pages.overview = (v) => {
    const top15 = I.capacity.find((c) => c.k_pct === 15);
    v.innerHTML = `
      ${head("Education | Industry-oriented machine learning", "School Dropout Early-Warning System for Bangladesh",
        "An end-to-end machine learning system that identifies children at risk of leaving school before the school year starts, explains why, and suggests a follow-up action. Data: Bangladesh Multiple Indicator Cluster Survey 2019 (MICS6, Bangladesh Bureau of Statistics and UNICEF).")}
      ${kpis(T.kpi_overview)}
      <div class="grid g2" style="margin-top:28px">
        <div class="card">
          <h3>The industry problem</h3>
          <p>${md(T.problem)}</p>
          <p>Teachers and upazila education officers cannot visit every family. They need to know <strong>which children to visit first</strong>, before the school year starts.</p>
          <h3 style="margin-top:18px">Intended users and stakeholders</h3>
          <ul>
            <li><strong>Class teachers and head teachers:</strong> check a child, or screen a whole class list at admission time.</li>
            <li><strong>Upazila / district education officers:</strong> plan home visits and follow-up within a fixed capacity.</li>
            <li><strong>Stipend and social-protection programmes, NGOs (second-chance education):</strong> target support to the children most at risk.</li>
            <li><strong>Parents and guardians:</strong> receive early, specific follow-up instead of a late warning.</li>
          </ul>
        </div>
        <div class="card">
          <h3>Proposed ML solution</h3>
          <p>A gradient-boosting classifier uses <strong>24 facts that are known at the start of the school year</strong> (age, last year's class, over-age, parents' education, household wealth and assets, family situation, region) and returns:</p>
          <ol>
            <li>a <strong>risk band</strong> (High, Watch, Low) with the evidence for that band,</li>
            <li>the <strong>reasons</strong> behind the score (SHAP explanation per child),</li>
            <li><strong>suggested follow-up actions</strong> a teacher can take.</li>
          </ol>
          <h3 style="margin-top:18px">Practical application</h3>
          <p>Two working tools in this application: <a href="#risk">Risk Assessment</a> for one child, and <a href="#batch">Batch Screening</a> for a whole class list. The trained model runs directly in the browser, so no data a user enters leaves their computer.</p>
        </div>
      </div>
      <h2>System architecture</h2>
      <p class="section-note">From raw survey files to the deployed application.</p>
      <div class="pipeline">
        <div class="step"><strong>MICS 2019</strong><span>hl.sav + hh.sav</span></div>
        <div class="step"><strong>Study population</strong><span>52,614 children</span></div>
        <div class="step"><strong>Features (24)</strong><span>leakage removed</span></div>
        <div class="step"><strong>Household-grouped</strong><span>80/20 split</span></div>
        <div class="step"><strong>Preprocess + SMOTE</strong><span>8 models, 7 families</span></div>
        <div class="step"><strong>Tune 3 models</strong><span>+ threshold</span></div>
        <div class="step"><strong>Gradient Boosting</strong><span>+ SHAP</span></div>
        <div class="step final"><strong>Web application</strong><span>risk + reasons + actions</span></div>
      </div>
      <h2>Expected industry benefits and measurable outcomes</h2>
      <div class="grid g3" style="margin-top:14px">
        <div class="card flat"><h3>Better targeting</h3><p>${md(T.benefit_targeting)}</p></div>
        <div class="card flat"><h3>Fewer wasted visits</h3><p>${md(T.benefit_visits)}</p></div>
        <div class="card flat"><h3>Explainable decisions</h3><p>Every score comes with its main reasons and a suggested action, so a teacher can check the reasoning and talk to the family about something specific.</p></div>
      </div>
      <h2>How to use this application</h2>
      ${table([{ key: "p", label: "Page", html: (r) => `<a href="#${r.h}"><strong>${r.p}</strong></a>` }, { key: "d", label: "What it shows" }], [
        { h: "risk", p: "Risk Assessment", d: "Enter one child's details (or pick a demo profile) and get the risk band, reasons, actions and a what-if chart" },
        { h: "batch", p: "Batch Screening", d: "Upload a class list (CSV) and get a ranked follow-up list you can download" },
        { h: "data", p: "Data and EDA", d: "Dataset, target, leakage control and the patterns in the data" },
        { h: "models", p: "Models and Tuning", d: "8 models from 7 algorithm families, imbalance handling, tuning before and after" },
        { h: "evaluation", p: "Evaluation and Explainability", d: "Final test results, capacity curve, fairness check, permutation importance and SHAP" },
        { h: "impact", p: "Impact and Limitations", d: "Deployment scenario, benefits, limitations and future work" },
      ])}`;
  };

  /* ---------- Risk assessment ---------- */
  const BASE = { mother_alive: 1, father_alive: 1, lives_with_mother: 1, lives_with_father: 1, ethnicity: "Bengali",
    has_electricity: 1, has_mobile: 1, has_internet: 0, owns_land: 1, has_bank_account: 0, owns_house: 1,
    household_size: 5, children_5_17: 2, relation_to_head: "Child of head", area: "Rural",
    mother_edu: 1, father_edu: 1, head_edu: 1, wealth_quintile: 3, division: "Dhaka", age: 10, sex: "Female", grade_last_year: 4 };
  const PROFILES = {
    "Custom (start from an average child)": {},
    "A. Girl, 8, urban Dhaka, educated parents": { age: 8, sex: "Female", grade_last_year: 2, mother_edu: 2, father_edu: 3, head_edu: 3, wealth_quintile: 4, area: "Urban", division: "Dhaka", has_internet: 1, has_bank_account: 1, children_5_17: 1, household_size: 4 },
    "B. Girl, 11, just finished Class 5, poor family in Sylhet": { age: 11, sex: "Female", grade_last_year: 5, mother_edu: 0, father_edu: 0, head_edu: 0, wealth_quintile: 1, division: "Sylhet", children_5_17: 3, household_size: 6 },
    "C. Boy, 14, still in Class 5 (3 years over-age), Rangpur": { age: 14, sex: "Male", grade_last_year: 5, wealth_quintile: 2, division: "Rangpur", children_5_17: 3 },
    "D. Boy, 15, finished Class 8, poorest quintile, Khulna": { age: 15, sex: "Male", grade_last_year: 8, mother_edu: 0, father_edu: 0, head_edu: 0, wealth_quintile: 1, division: "Khulna", children_5_17: 4, household_size: 7 },
    "E. Boy, 16, finished Class 10 (SSC), poor family in Mymensingh": { age: 16, sex: "Male", grade_last_year: 10, mother_edu: 0, wealth_quintile: 1, division: "Mymenshing", children_5_17: 3, household_size: 6 },
    "F. Girl, 16, finished Class 10, richest quintile, urban Chattogram": { age: 16, sex: "Female", grade_last_year: 10, mother_edu: 3, father_edu: 3, head_edu: 3, wealth_quintile: 5, division: "Chattogram", area: "Urban", has_internet: 1, has_bank_account: 1 },
  };
  const riskState = { profile: Object.keys(PROFILES)[0], values: Object.assign({}, BASE), whatIf: "grade_last_year" };
  const EDU_OPTS = [0, 1, 2, 3].map((k) => [k, E.EDU[k]]);
  const gradeLabel = (g) => (g === 0 ? "Pre-primary" : `Class ${g}`);

  pages.risk = (v) => {
    const s = riskState.values;
    const opt = (list, val) => list.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(val) ? "selected" : ""}>${esc(l)}</option>`).join("");
    const sw = (k, label, dis) => `<label class="switch"><input type="checkbox" data-k="${k}" ${s[k] ? "checked" : ""} ${dis ? "disabled" : ""}>${label}</label>`;
    v.innerHTML = `
      ${head("Application | Single child", "Risk Assessment",
        "A teacher or education officer enters what is known about a child <strong>at the start of the school year</strong>. The model returns a risk band, the reasons, and suggested follow-up.")}
      <div class="field" style="max-width:640px">
        <label for="profile">Demo profile (synthetic examples, not real survey records)</label>
        <select id="profile">${Object.keys(PROFILES).map((p) => `<option ${p === riskState.profile ? "selected" : ""}>${esc(p)}</option>`).join("")}</select>
      </div>
      <div class="grid g-form" style="margin-top:8px">
        <form id="riskForm" onsubmit="return false">
          <div class="fieldset"><div class="legend">Child and schooling</div>
            <div class="field"><span class="label">Age (years)</span>
              <div class="range-row"><input type="range" min="6" max="17" step="1" value="${s.age}" data-k="age" data-num><output id="ageOut">${s.age}</output></div></div>
            <div class="field"><span class="label">Sex</span>${seg("sex", [["Female", "Female"], ["Male", "Male"]], s.sex)}</div>
            <div class="field"><label>Class attended last year</label>
              <select data-k="grade_last_year" data-num>${opt([...Array(13).keys()].map((g) => [g, gradeLabel(g)]), s.grade_last_year)}</select>
              <div class="hint" id="overAge"></div></div>
            <div class="field"><label>Relation to household head</label>
              <select data-k="relation_to_head">${opt(M.categories.relation_to_head.map((c) => [c, c]), s.relation_to_head)}</select></div>
          </div>
          <div class="fieldset"><div class="legend">Family</div>
            <div class="row2"><div>${sw("mother_alive", "Mother alive")}${sw("lives_with_mother", "Lives with mother", !s.mother_alive)}</div>
              <div>${sw("father_alive", "Father alive")}${sw("lives_with_father", "Lives with father", !s.father_alive)}</div></div>
            <div class="field"><label>Mother's education</label><select data-k="mother_edu" data-num>${opt(EDU_OPTS, s.mother_edu)}</select></div>
            <div class="field"><label>Father's education</label><select data-k="father_edu" data-num>${opt([[-1, "Unknown / not in household"]].concat(EDU_OPTS), s.father_edu)}</select></div>
            <div class="field"><label>Household head's education</label><select data-k="head_edu" data-num>${opt(EDU_OPTS, s.head_edu)}</select></div>
          </div>
          <div class="fieldset"><div class="legend">Household</div>
            <div class="field"><span class="label">Wealth quintile</span>${seg("wealth_quintile", [1, 2, 3, 4, 5].map((q) => [q, String(q)]), s.wealth_quintile)}
              <div class="hint">1 = poorest, 5 = richest. MICS wealth index from household assets; in practice a school can approximate it from assets or stipend lists.</div></div>
            <div class="row2">
              <div class="field"><span class="label">Area</span>${seg("area", [["Rural", "Rural"], ["Urban", "Urban"]], s.area)}</div>
              <div class="field"><span class="label">Ethnicity</span>${seg("ethnicity", [["Bengali", "Bengali"], ["Other", "Other"]], s.ethnicity)}</div>
            </div>
            <div class="field"><label>Division</label><select data-k="division">${opt(M.categories.division.map((c) => [c, c]), s.division)}</select></div>
            <div class="row2">
              <div class="field"><label>Household size</label><input type="number" min="1" max="9" value="${s.household_size}" data-k="household_size" data-num><div class="hint">Training data was capped at 9.</div></div>
              <div class="field"><label>Children aged 5-17</label><input type="number" min="1" max="6" value="${s.children_5_17}" data-k="children_5_17" data-num><div class="hint">Training data was capped at 6.</div></div>
            </div>
            <div class="row2"><div>${sw("has_electricity", "Electricity")}${sw("has_internet", "Internet at home")}${sw("has_bank_account", "Bank account")}</div>
              <div>${sw("has_mobile", "Mobile phone")}${sw("owns_land", "Owns farm land")}${sw("owns_house", "Owns the dwelling")}</div></div>
          </div>
        </form>
        <div class="card result" id="result"></div>
      </div>
      <h2>What-if analysis</h2>
      <p class="section-note">Change one factor and keep everything else the same. The dashed lines are the band cut-offs.</p>
      <div class="card">
        <div class="field">${seg("whatif", ["age", "grade_last_year", "wealth_quintile", "mother_edu", "children_5_17"].map((f) => [f, E.LABELS[f]]), riskState.whatIf)}</div>
        <div class="chart" id="whatIfChart"></div>
        ${C.legend([{ label: "Risk score", color: COLORS.navy }, { label: "High cut-off", color: COLORS.High, dash: true }, { label: "Watch cut-off", color: COLORS.Watch, dash: true }, { label: "Current child", color: "#101828" }])}
        <p class="small" id="whatIfNote" style="margin-top:8px"></p>
      </div>`;

    $("#profile", v).addEventListener("change", (e) => {
      riskState.profile = e.target.value;
      riskState.values = Object.assign({}, BASE, PROFILES[e.target.value]);
      pages.risk(v);
    });
    const form = $("#riskForm", v);
    form.addEventListener("input", (e) => {
      const el = e.target, k = el.dataset.k; if (!k) return;
      if (el.type === "checkbox") s[k] = el.checked ? 1 : 0;
      else s[k] = el.hasAttribute("data-num") ? Number(el.value) : el.value;
      if (k === "age") $("#ageOut", v).textContent = el.value;
      if (k === "mother_alive" || k === "father_alive") {
        const dep = k === "mother_alive" ? "lives_with_mother" : "lives_with_father";
        $(`[data-k="${dep}"]`, form).disabled = !s[k];
      }
      updateRisk(v);
    });
    $$("[data-seg]", v).forEach((g) => g.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      $$("button", g).forEach((x) => x.classList.toggle("on", x === b));
      const name = g.dataset.seg, val = b.dataset.v;
      if (name === "whatif") riskState.whatIf = val;
      else s[name] = name === "wealth_quintile" ? Number(val) : val;
      updateRisk(v);
    }));
    updateRisk(v);
  };

  function currentRow() {
    const r = Object.assign({}, riskState.values);
    if (!r.mother_alive) r.lives_with_mother = 0;
    if (!r.father_alive) r.lives_with_father = 0;
    if (r.father_edu === -1) r.father_edu = null;
    delete r.over_age;
    return r;
  }

  function updateRisk(v) {
    const row = currentRow();
    const oa = E.computeOverAge(row.age, row.grade_last_year);
    $("#overAge", v).innerHTML = `Over-age for class (calculated): <strong>${esc(E.describe("over_age", oa))}</strong>` +
      (oa < -2 ? `<div class="alert warn">The class looks too high for this age. Please check the inputs.</div>` : "");

    const ex = E.explain(row, M);
    const score = ex.score, band = E.bandOf(score, I), pct = E.percentileOf(score, I.score_quantiles);
    const c = ex.contributions;
    const top = Object.keys(c).sort((a, b) => Math.abs(c[b]) - Math.abs(c[a])).slice(0, 10);
    const ups = top.filter((f) => c[f] > 0).slice(0, 3), downs = top.filter((f) => c[f] < 0).slice(0, 2);
    const say = (f) => `${E.LABELS[f].split(" (")[0].toLowerCase()} is ${E.describe(f, ex.row[f])}`;
    const watchPos = 85, highPos = 100 - B.High.share;

    $("#result", v).innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <span class="band-pill band-${band}">${band} risk</span>
        <span class="small">Model: ${esc(M.name)} | threshold ${M.threshold}</span>
      </div>
      <div class="score-row">
        <div class="kpi"><div class="label">Risk score</div><div class="value">${score.toFixed(3)}</div></div>
        <div class="kpi"><div class="label">Risk percentile</div><div class="value">${Math.min(pct, 99.9).toFixed(1)}</div></div>
      </div>
      <div class="gauge" style="background:linear-gradient(90deg,${COLORS.Low} 0 ${watchPos}%,${COLORS.Watch} ${watchPos}% ${highPos}%,${COLORS.High} ${highPos}% 100%)"><i style="left:${Math.min(pct, 99.9)}%"></i></div>
      <div class="gauge-labels"><span>Low</span><span>Watch (top 15%)</span><span>High</span></div>
      <p class="small" style="margin-top:8px">The score is the model output (0 to 1). The model was trained with SMOTE, so the score ranks children well but is not a calibrated probability. Read the band and percentile.</p>
      <p style="margin-top:12px">${md(T.band_meaning[band])}</p>
      <h3 style="margin-top:18px">Why this score? (SHAP, top 10 factors)</h3>
      <div class="chart" id="shapChart"></div>
      ${C.legend([{ label: "Raises risk", color: COLORS.red }, { label: "Lowers risk", color: COLORS.green }])}
      <p class="small">Contribution to the score in log-odds, computed with exact TreeSHAP.</p>
      ${ups.length ? `<p style="margin-top:12px"><strong>Main reasons the risk is higher:</strong> ${esc(ups.map(say).join("; "))}.</p>` : ""}
      ${downs.length ? `<p><strong>Main protective factors:</strong> ${esc(downs.map(say).join("; "))}.</p>` : ""}
      <h3 style="margin-top:18px">Suggested follow-up</h3>
      <ul class="actions">${E.suggestedActions(ex.row, c).map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
      <p class="small">Suggestions come from simple rules linked to the top SHAP factors. They are not part of the ML model and do not replace a teacher's judgement.</p>`;

    C.hbar($("#shapChart", v), {
      labelWidth: 270, data: top.map((f) => ({
        label: `${E.LABELS[f]} = ${E.describe(f, ex.row[f])}`, value: c[f],
        color: c[f] > 0 ? COLORS.red : COLORS.green, tip: `${E.LABELS[f]} = ${E.describe(f, ex.row[f])}: ${c[f] >= 0 ? "+" : ""}${c[f].toFixed(3)}`,
      })),
    });

    const feat = riskState.whatIf;
    const opts = { age: [...Array(12).keys()].map((i) => i + 6), grade_last_year: [...Array(13).keys()], wealth_quintile: [1, 2, 3, 4, 5], mother_edu: [0, 1, 2, 3], children_5_17: [1, 2, 3, 4, 5, 6] }[feat];
    const pts = opts.map((val) => {
      const sc = E.predict(Object.assign({}, row, { [feat]: val }), M);
      return { x: val, y: sc, tip: `${E.describe(feat, val)}: ${sc.toFixed(3)}` };
    });
    const cur = pts.find((p) => p.x === row[feat]);
    C.line($("#whatIfChart", v), {
      categorical: true, height: 300, xLabel: E.LABELS[feat], yLabel: "Risk score",
      series: [{ name: "Risk score", color: COLORS.navy, points: pts, dots: true }],
      hlines: [{ y: B.threshold, color: COLORS.High }, { y: B.watch_cutoff, color: COLORS.Watch }],
      mark: cur ? { x: cur.x, y: cur.y, tip: `Current child: ${cur.y.toFixed(3)}` } : null,
    });
    $("#whatIfNote", v).textContent = feat === "age" ? "Changing age with the class kept fixed also changes over-age, as it would for a child who repeats classes." : "";
  }

  /* ---------- Batch screening ---------- */
  const batchState = { rows: null, source: "", cap: 10 };

  function parseCSV(text) {
    const out = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); out.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); out.push(row); }
    const rows = out.filter((r) => r.some((x) => x.trim() !== ""));
    const header = rows[0].map((h) => h.trim().replace(/^﻿/, ""));
    return { header, records: rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()]))) };
  }

  const toCSV = (cols, rows) => [cols.join(",")].concat(rows.map((r) => cols.map((c) => {
    const s = String(r[c] ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(","))).join("\n");

  function scoreBatch(parsed) {
    const num = new Set(M.numeric.names);
    const required = E.featureColumns(M).filter((c) => c !== "over_age");
    const missing = required.filter((c) => !parsed.header.includes(c));
    const rows = parsed.records.map((rec) => {
      const r = {};
      E.featureColumns(M).forEach((c) => {
        const raw = rec[c];
        if (raw === undefined || raw === "") r[c] = null;
        else r[c] = num.has(c) ? (isNaN(Number(raw)) ? null : Number(raw)) : raw;
      });
      const ex = E.explain(r, M);
      const upList = Object.entries(ex.contributions).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return {
        rec, row: ex.row, score: ex.score, band: E.bandOf(ex.score, I),
        pct: Math.round(Math.min(E.percentileOf(ex.score, I.score_quantiles), 99.9) * 10) / 10,
        contrib: ex.contributions,
        reasons: upList.map(([f]) => `${E.LABELS[f]}: ${E.describe(f, ex.row[f])}`).join("; ") || "-",
        action: E.suggestedActions(ex.row, ex.contributions)[0],
      };
    }).sort((a, b) => b.score - a.score);
    rows.forEach((r, i) => (r.rank = i + 1));
    return { rows, missing, header: parsed.header, allMissing: missing.length === required.length };
  }

  pages.batch = (v) => {
    v.innerHTML = `
      ${head("Application | Class list", "Batch Screening",
        "<strong>Scenario:</strong> at admission time a head teacher or upazila education officer uploads the list of children (one row per child). The system ranks them by risk, explains each flag, and produces a follow-up list that fits the team's visiting capacity.")}
      <div class="grid g2">
        <div class="dropzone" id="drop">
          <div class="field" style="margin:0"><label for="file">Upload a CSV class list</label>
            <input type="file" id="file" accept=".csv,text/csv">
            <div class="hint">Drag a file here or choose one. The file is processed in your browser and is not uploaded anywhere.</div></div>
        </div>
        <div class="card flat">
          <div class="btn-row">
            <button class="btn primary" id="useSample">Use the synthetic template as demo data</button>
            <button class="btn" id="dlTemplate">Download the template (40 synthetic children)</button>
          </div>
          <details style="margin-top:14px"><summary class="small" style="cursor:pointer">Required columns and codes</summary>
            <div style="margin-top:10px">${table([{ key: "c", label: "Column" }, { key: "v", label: "Values" }], [
              { c: "age", v: "6 to 17" }, { c: "sex", v: "Male / Female" }, { c: "grade_last_year", v: "0 (pre-primary) to 12" },
              { c: "relation_to_head", v: "Child of head / Grandchild / Other relative / Domestic worker" },
              { c: "mother_alive, father_alive, lives_with_mother, lives_with_father", v: "1 = yes, 0 = no" },
              { c: "mother_edu, father_edu, head_edu", v: "0 none, 1 primary, 2 secondary, 3 higher secondary+" },
              { c: "wealth_quintile", v: "1 (poorest) to 5 (richest)" }, { c: "area", v: "Rural / Urban" },
              { c: "division", v: "Barishal, Chattogram, Dhaka, Khulna, Mymenshing, Rajshahi, Rangpur, Sylhet" },
              { c: "ethnicity", v: "Bengali / Other" }, { c: "household_size, children_5_17", v: "counts" },
              { c: "has_electricity, has_mobile, has_internet, owns_land, has_bank_account, owns_house", v: "1 / 0" },
            ])}
            <p class="small" style="margin-top:8px">over_age is calculated from age and class if it is not given. Any extra column (for example a student ID) is kept. Empty cells are filled the same way as in training (median or most frequent value).</p></div>
          </details>
        </div>
      </div>
      <div id="batchOut"></div>`;
    const load = (text, src) => { batchState.rows = scoreBatch(parseCSV(text)); batchState.source = src; batchState.cap = Math.min(10, batchState.rows.rows.length); renderBatch(v); };
    $("#useSample", v).onclick = () => load(S.template_csv, "Synthetic template");
    $("#dlTemplate", v).onclick = () => download("batch_template.csv", S.template_csv);
    const readFile = (f) => { const r = new FileReader(); r.onload = () => load(String(r.result), f.name); r.readAsText(f); };
    $("#file", v).addEventListener("change", (e) => e.target.files[0] && readFile(e.target.files[0]));
    const dz = $("#drop", v);
    ["dragenter", "dragover"].forEach((n) => dz.addEventListener(n, (e) => { e.preventDefault(); dz.classList.add("drag"); }));
    ["dragleave", "drop"].forEach((n) => dz.addEventListener(n, (e) => { e.preventDefault(); dz.classList.remove("drag"); }));
    dz.addEventListener("drop", (e) => e.dataTransfer.files[0] && readFile(e.dataTransfer.files[0]));
    if (!batchState.rows) load(S.template_csv, "Synthetic template"); else renderBatch(v);
  };

  function renderBatch(v) {
    const out = $("#batchOut", v), res = batchState.rows;
    if (res.allMissing) { out.innerHTML = `<div class="alert err">None of the required columns were found. Please start from the template.</div>`; return; }
    const n = res.rows.length, cnt = { High: 0, Watch: 0, Low: 0 };
    res.rows.forEach((r) => cnt[r.band]++);
    const hasRef = res.header.includes("student_ref");
    out.innerHTML = `
      ${res.missing.length ? `<div class="alert warn">Missing columns, filled from training defaults: ${esc(res.missing.join(", "))}</div>` : ""}
      <h2>Results <span class="small" style="font-weight:400">| source: ${esc(batchState.source)}</span></h2>
      ${kpis([{ label: "Children screened", value: String(n) }, { label: "High risk", value: String(cnt.High) }, { label: "Watch", value: String(cnt.Watch) }, { label: "Low risk", value: String(cnt.Low) }])}
      <div class="card" style="margin-top:20px">
        <div class="field"><span class="label">Follow-up capacity: how many children can your team visit?</span>
          <div class="range-row"><input type="range" min="1" max="${n}" value="${batchState.cap}" id="capRange"><output id="capOut">${batchState.cap}</output></div></div>
        <h3 id="capTitle"></h3>
        <div id="capTable"></div>
        <p class="small" id="capEvidence" style="margin-top:10px"></p>
      </div>
      <div class="grid g2" style="margin-top:20px">
        <div class="card"><h3>Band distribution</h3><div class="chart" id="bandChart"></div></div>
        <div class="card"><h3>Most common risk drivers in this list</h3><div class="chart" id="driverChart"></div></div>
      </div>
      <div class="btn-row" style="margin-top:20px"><button class="btn primary" id="dlResults">Download the full ranked list (CSV)</button></div>`;

    const drawCap = () => {
      const k = batchState.cap;
      $("#capOut", v).textContent = k;
      $("#capTitle", v).textContent = `Follow-up list: top ${k} children`;
      const cols = [{ key: "rank", label: "Rank", num: true }]
        .concat(hasRef ? [{ label: "Student", html: (r) => esc(r.rec.student_ref) }] : [])
        .concat([
          { label: "Age", num: true, html: (r) => esc(r.row.age ?? "") }, { label: "Sex", html: (r) => esc(r.row.sex ?? "") },
          { label: "Class last year", num: true, html: (r) => esc(r.row.grade_last_year ?? "") },
          { label: "Band", html: (r) => `<span class="pill band-${r.band}">${r.band}</span>` },
          { label: "Risk score", html: (r) => barCell(r.score, 1, r.score.toFixed(3)) },
          { label: "Risk percentile", num: true, html: (r) => r.pct.toFixed(1) },
          { label: "Main reasons", html: (r) => esc(r.reasons) }, { label: "Suggested action", html: (r) => esc(r.action) },
        ]);
      $("#capTable", v).innerHTML = table(cols, res.rows.slice(0, k));
      const ev = I.capacity.find((c) => c.k_pct === Math.max(1, Math.min(50, pyRound((k / n) * 100))));
      $("#capEvidence", v).textContent = `Evidence from the held-out test set: following up the top ${ev.k_pct}% of children found ${ev.recall}% of the children who dropped out (${ev.lift}x better than choosing at random).`;
    };
    $("#capRange", v).addEventListener("input", (e) => { batchState.cap = Number(e.target.value); drawCap(); });
    drawCap();

    C.bar($("#bandChart", v), { height: 260, data: ["High", "Watch", "Low"].map((b) => ({ label: b, value: cnt[b], color: COLORS[b], tip: `${b}: ${cnt[b]} children` })), yLabel: "Children" });
    const avg = {};
    E.featureColumns(M).forEach((f) => (avg[f] = res.rows.reduce((s, r) => s + Math.max(0, r.contrib[f]), 0) / n));
    const topD = Object.keys(avg).sort((a, b) => avg[b] - avg[a]).slice(0, 8);
    C.hbar($("#driverChart", v), { labelWidth: 220, xLabel: "Average risk-raising SHAP", data: topD.map((f) => ({ label: E.LABELS[f], value: avg[f], color: COLORS.red, tip: `${E.LABELS[f]}: ${avg[f].toFixed(3)}` })) });

    $("#dlResults", v).onclick = () => {
      const base = res.header;
      const rows = res.rows.map((r) => Object.assign({ rank: r.rank }, r.rec, { risk_score: r.score.toFixed(4), band: r.band, percentile: r.pct.toFixed(1), main_reasons: r.reasons, suggested_action: r.action }));
      download("dropout_risk_ranked.csv", toCSV(["rank"].concat(base, ["risk_score", "band", "percentile", "main_reasons", "suggested_action"]), rows));
    };
  }

  /* ---------- Data and EDA ---------- */
  function edaBar(el, key, xlab, sortDesc) {
    let rows = I.eda[key].slice();
    if (sortDesc) rows.sort((a, b) => b.rate - a.rate);
    C.bar(el, {
      height: 280, xLabel: xlab, yLabel: "Dropout rate (%)", ref: D.dropout_rate,
      data: rows.map((r) => ({ label: String(r.group), value: r.rate, color: "#b0413e", tip: `${xlab} ${r.group}: ${r.rate}% (${r.n.toLocaleString()} children)` })),
    });
  }

  pages.data = (v) => {
    v.innerHTML = `
      ${head("Evidence | Requirement A and B", "Data and Exploratory Analysis", "")}
      <div class="grid g2">
        <div class="card"><h3>Dataset</h3><ul>${T.dataset_items.map((x) => `<li>${md(x)}</li>`).join("")}</ul></div>
        <div class="card"><h3>Columns deliberately not used (data-leakage control)</h3>
          ${table([{ key: "c", label: "Column" }, { key: "w", label: "Why excluded" }], [
            { c: "ED9", w: "The target itself" },
            { c: "ED10 to ED14", w: "Current-year level, class, school type, tuition: only filled for children who attend" },
            { c: "ED5A, ED5B, ED6", w: "Highest level ever attended: for attending children it describes this year" }])}
          <p style="margin-top:14px"><strong>Allowed:</strong> ED16A / ED16B (level and class attended <strong>last</strong> year), because they are known before the year starts.</p>
          <p>${md(T.split)}</p>
        </div>
      </div>
      <h2>Exploratory analysis</h2>
      ${tabs("eda", [
        { id: "t1", label: "Target and age", html: `<div class="grid g2">${fig("fig01_class_balance", 1, "Class balance of the target")}<div class="card"><div class="chart" id="cAge"></div><p class="small">Dropout rate by age. Dashed line = average.</p></div></div>${finding(T.f_target_age)}` },
        { id: "t2", label: "Schooling path", html: `<div class="grid g2"><div class="card"><div class="chart" id="cGrade"></div><p class="small">Dropout rate by class attended last year (0 = pre-primary). Dashed line = average.</p></div>${fig("fig06_dropout_by_over_age", 6, "Dropout rate by years over-age for class (engineered feature)")}</div>${finding(T.f_schooling)}` },
        { id: "t3", label: "Family and wealth", html: `${fig("fig03_dropout_by_groups", 3, "Dropout rate by sex, area, wealth quintile and mother's education")}<div class="grid g2" style="margin-top:20px"><div class="card"><div class="chart" id="cRel"></div><p class="small">Dropout rate by relation to household head. Dashed line = average.</p></div><div class="card"><div class="chart" id="cMother"></div><p class="small">Dropout rate by living with mother (1 = yes). Dashed line = average.</p></div></div>${finding(T.f_family)}` },
        { id: "t4", label: "Region", html: `<div class="grid g2">${fig("fig04_dropout_by_division", 4, "Dropout rate by division")}<div class="card"><div class="chart" id="cDiv"></div><p class="small">Dropout rate by division, highest first. Dashed line = average.</p></div></div>${finding(T.f_region)}` },
        { id: "t5", label: "Data quality", html: `<div class="grid g2"><div class="stack">${fig("fig05_missing_values", 5, "Missing values per feature (after 'don't know' codes became NaN)")}${fig("fig08_outliers_boxplot", 8, "Outliers in household size and number of children (IQR rule)")}</div>${fig("fig07_correlation_heatmap", 7, "Correlation heatmap of numeric features and the target")}</div>${finding(T.f_quality)}` },
      ])}`;
    const draw = { t1: () => edaBar($("#cAge", v), "age", "Age"), t2: () => edaBar($("#cGrade", v), "grade_last_year", "Class"),
      t3: () => { edaBar($("#cRel", v), "relation_to_head", "Relation"); edaBar($("#cMother", v), "lives_with_mother", "Lives with mother"); },
      t4: () => edaBar($("#cDiv", v), "division", "Division", true) };
    draw.t1();
    wireTabs(v, (id, tab) => draw[tab] && draw[tab]());
  };

  /* ---------- Models and tuning ---------- */
  pages.models = (v) => {
    const tb = S.tables;
    const metricCols = [{ key: "accuracy", label: "Accuracy" }, { key: "precision", label: "Precision" }, { key: "recall", label: "Recall" }, { key: "f1", label: "F1" }, { key: "roc_auc", label: "ROC-AUC" }].map((c) => Object.assign(c, { num: true, fmt: f3 }));
    v.innerHTML = `
      ${head("Evidence | Requirement C and D", "Models and Tuning", "")}
      <div class="card"><h3>Experimental setup</h3><ul>
        <li><strong>Pipeline (one object, no leakage):</strong> preprocessing (impute, scale, one-hot), then <strong>SMOTE</strong> oversampling, then the model. SMOTE runs only when the pipeline is fitted, so it only ever sees training rows; test rows are never resampled.</li>
        <li><strong>Split:</strong> 80/20 grouped by household. <strong>Cross-validation:</strong> 3-fold StratifiedGroupKFold, also grouped by household.</li>
        <li><strong>Main metric:</strong> F1 of the dropout class (balances precision and recall); ROC-AUC for ranking quality.</li>
        <li><strong>Seed:</strong> 42 everywhere. SVM (RBF) trains on a stratified 10,000-row sample because it scales badly with size.</li></ul></div>

      <h2>1. Why imbalance handling matters</h2>
      <div class="grid g2" style="margin-top:14px;align-items:start">
        ${table([{ key: "setting", label: "Logistic Regression" }].concat(metricCols), tb.smote)}
        <div>${finding(T.f_smote)}</div>
      </div>

      <h2>2. Eight models from seven algorithm families (untuned, test set)</h2>
      <div style="margin-top:14px">${table([
        { key: "model", label: "Model", html: (r) => `<strong>${esc(r.model)}</strong>` }, { key: "family", label: "Family" },
        { key: "accuracy", label: "Accuracy", num: true, fmt: f3 }, { key: "precision", label: "Precision", num: true, fmt: f3 },
        { key: "recall", label: "Recall", num: true, fmt: f3 },
        { label: "F1", html: (r) => barCell(r.f1, 0.3, r.f1.toFixed(3)) },
        { label: "ROC-AUC", html: (r) => barCell(r.roc_auc - 0.5, 0.3, r.roc_auc.toFixed(3)) },
        { key: "train_f1", label: "Train F1", num: true, fmt: f3 }, { key: "train_rows", label: "Train rows", num: true },
        { key: "seconds", label: "Seconds", num: true }], tb.models)}</div>
      <p class="small" style="margin-top:8px">Families: linear, instance-based, kernel/margin, tree, ensemble (bagging), ensemble (boosting), neural network. Ensembles: Random Forest, AdaBoost, Gradient Boosting. Neural network: MLP (64, 32).</p>
      ${tabs("mdl", [
        { id: "a", label: "Comparison", html: fig("fig09_model_comparison", 9, "F1, recall and ROC-AUC of the 8 models on the test set") },
        { id: "b", label: "ROC curves", html: fig("fig10_roc_all_models", 10, "ROC curves of all models (test set)") },
        { id: "c", label: "Overfitting check", html: fig("fig11_overfitting_check", 11, "Train vs test F1 (large gap = overfitting)") }])}
      ${finding(T.f_models)}

      <h2>3. Hyperparameter tuning (3 models)</h2>
      <p class="section-note">RandomizedSearchCV, scoring = F1, 3-fold household-grouped CV, SMOTE inside every fold.</p>
      ${table([{ key: "m", label: "Model" }, { key: "n", label: "Trials", num: true }, { key: "s", label: "Search space" }], [
        { m: "Decision Tree", n: 15, s: "max_depth [3, 5, 7, 10, 15, None]; min_samples_leaf [1, 5, 20, 50, 100]; criterion [gini, entropy]" },
        { m: "Random Forest", n: 8, s: "n_estimators [100, 200, 300]; max_depth [8, 12, 16, None]; min_samples_leaf [1, 5, 10, 20]; max_features [sqrt, 0.5]" },
        { m: "Gradient Boosting", n: 12, s: "learning_rate [0.03, 0.05, 0.1, 0.2]; max_iter [100, 200, 300]; max_depth [3, 5, None]; min_samples_leaf [20, 50, 100]; l2_regularization [0, 0.1, 1.0]" }])}
      <div style="margin-top:16px">${table([{ key: "model", label: "Model", html: (r) => `<strong>${esc(r.model)}</strong>` },
        { key: "cv_f1_tuned", label: "CV F1 (tuned)", num: true, fmt: f3 },
        { key: "f1_before", label: "F1 before", num: true, fmt: f3 }, { key: "f1_after", label: "F1 after", num: true, fmt: f3 },
        { key: "recall_before", label: "Recall before", num: true, fmt: f3 }, { key: "recall_after", label: "Recall after", num: true, fmt: f3 },
        { key: "auc_before", label: "AUC before", num: true, fmt: f3 }, { key: "auc_after", label: "AUC after", num: true, fmt: f3 },
        { key: "best_params", label: "Best parameters" }], tb.tuning, { hl: (r) => r.model === INFO.final_model })}</div>
      <div class="grid g2" style="margin-top:20px;align-items:start">${fig("fig12_tuning_before_after", 12, "Test F1 before vs after tuning")}<div>${finding(T.f_tuning)}</div></div>

      <h2>4. Final model selection and decision threshold</h2>
      <div class="grid g2" style="margin-top:14px;align-items:start">
        <div class="card">${T.selection.map((p) => `<p>${md(p)}</p>`).join("")}</div>
        ${fig("fig13_threshold_tuning", 13, "Precision, recall and F1 vs threshold (cross-validated, training set)")}
      </div>
      <div style="margin-top:20px">${table([{ key: "threshold", label: "Threshold (test set)" }].concat(metricCols), tb.threshold, { hl: (r) => r.threshold.startsWith("Chosen") })}</div>`;
    wireTabs(v);
  };

  /* ---------- Evaluation and explainability ---------- */
  pages.evaluation = (v) => {
    const cap = I.capacity, dec = I.deciles;
    v.innerHTML = `
      ${head("Evidence | Requirement E", "Evaluation and Explainability", md(T.eval_intro))}
      ${kpis(T.kpi_eval, "g5")}
      <h2>1. Final test results</h2>
      <div class="grid g3" style="margin-top:14px;align-items:start">
        ${fig("fig14_confusion_matrix", 14, "Confusion matrix at the chosen threshold")}
        ${fig("fig15_roc_final_model", 15, "ROC curve of the final model")}
        <div>${finding(T.f_final)}</div>
      </div>

      <h2>2. Operating the system: capacity curve</h2>
      <p class="section-note">An education office has a fixed number of home visits. If it follows up the top <em>k</em>% of children by risk score, how many dropouts does it reach? (held-out test set)</p>
      <div class="card">
        <div class="field"><span class="label">Share of children the team can follow up (%)</span>
          <div class="range-row"><input type="range" min="1" max="50" value="15" id="kRange"><output id="kOut">15</output></div></div>
        <div id="kKpis"></div>
        <div class="chart" id="capChart" style="margin-top:14px"></div>
        ${C.legend([{ label: "Model ranking", color: COLORS.navy }, { label: "Random choice", color: COLORS.grey, dash: true }])}
      </div>
      <div class="grid g2" style="margin-top:20px;align-items:start">
        <div><h3>Risk bands used in the application (test set)</h3>
          ${table([{ key: "b", label: "Band", html: (r) => `<span class="pill band-${r.b}">${r.b}</span>` },
            { key: "s", label: "Share of children (%)", num: true }, { key: "d", label: "Dropout rate (%)", num: true }, { key: "a", label: "Share of all dropouts (%)", num: true }],
            ["High", "Watch", "Low"].map((b) => ({ b, s: B[b].share, d: B[b].dropout_rate, a: B[b].share_of_all_dropouts })))}
          ${finding(T.f_bands)}</div>
        <div><h3>Dropout rate by risk decile (1 = highest scores)</h3><div class="card flat"><div class="chart" id="decChart"></div></div>${finding(T.f_deciles)}</div>
      </div>

      <h2>3. Fairness check: does it work equally for every group?</h2>
      <div style="margin-top:14px">${table([{ key: "feature", label: "Feature" }, { key: "group", label: "Group" }, { key: "n", label: "Children", num: true },
        { key: "dropout_rate", label: "Dropout %", num: true }, { key: "flagged_pct", label: "Flagged %", num: true },
        { key: "recall", label: "Recall %", num: true }, { key: "auc", label: "ROC-AUC", num: true }], I.subgroups)}</div>
      ${finding(T.f_fairness, "Limitation found", true)}

      <h2>4. Explainability</h2>
      <p class="section-note">We use two independent methods: <strong>permutation importance</strong> (how much test ROC-AUC drops when a feature is shuffled) and <strong>SHAP</strong> (TreeExplainer: how much each feature pushes each child's score up or down).</p>
      ${tabs("xai", [
        { id: "p", label: "Permutation importance", html: `<div class="grid g2" style="align-items:start">${fig("fig16_permutation_importance", 16, "Permutation importance (drop in ROC-AUC, 3,000 test children)")}<div>${table([{ key: "feature", label: "Feature" }, { key: "importance", label: "Drop in ROC-AUC", num: true, fmt: (x) => x.toFixed(4) }], S.tables.permutation.slice(0, 10))}</div></div>` },
        { id: "s", label: "SHAP: importance", html: `<div class="grid g2" style="align-items:start">${fig("fig17_shap_bar", 17, "Mean |SHAP| per encoded feature (500 test children)")}<div class="card"><h3>Mean |SHAP| grouped back to the 24 original features (2,000 test children)</h3><div class="chart" id="shapGlobal"></div></div></div>` },
        { id: "d", label: "SHAP: direction", html: fig("fig18_shap_beeswarm", 18, "SHAP beeswarm: red = high feature value, blue = low") },
        { id: "o", label: "SHAP: one child", html: `<div class="grid g2" style="align-items:start">${fig("fig19_shap_waterfall_one_child", 19, "SHAP waterfall for the highest-risk child in the SHAP sample")}<div class="card flat"><p>The <a href="#risk">Risk Assessment</a> page draws the same kind of explanation live for any child you enter.</p></div></div>` }])}
      ${finding(T.f_xai, "What the model learned")}`;

    const drawK = (k) => {
      const r = cap.find((c) => c.k_pct === k);
      $("#kOut", v).textContent = k;
      $("#kKpis", v).innerHTML = kpis([
        { label: "Children followed up", value: `${r.n_followed.toLocaleString()} of ${D.n_test.toLocaleString()}` },
        { label: "Dropouts reached", value: `${r.recall.toFixed(1)}%`, sub: `${r.dropouts_found} of ${D.n_dropouts_test}` },
        { label: "Hit rate among visits", value: `${r.precision.toFixed(1)}%`, sub: `${r.lift}x random` }], "g3");
      C.line($("#capChart", v), {
        height: 300, xLabel: "Children followed up (% of all, highest risk first)", yLabel: "Dropouts reached (%)",
        series: [{ name: "Model", color: COLORS.navy, points: cap.map((c) => ({ x: c.k_pct, y: c.recall })) },
          { name: "Random", color: COLORS.grey, dash: "6 4", width: 1.6, points: cap.map((c) => ({ x: c.k_pct, y: c.k_pct })) }],
        mark: { x: k, y: r.recall, tip: `Top ${k}%: ${r.recall}% of dropouts` },
      });
    };
    $("#kRange", v).addEventListener("input", (e) => drawK(Number(e.target.value)));
    drawK(15);
    C.bar($("#decChart", v), { height: 260, xLabel: "Risk decile", yLabel: "Actual dropout rate (%)",
      data: dec.map((d) => ({ label: String(d.decile), value: d.dropout_rate, color: COLORS.navy, tip: `Decile ${d.decile}: ${d.dropout_rate}% dropout, mean score ${d.mean_score}, ${d.n} children` })) });
    const drawShap = () => {
      const sg = Object.entries(I.shap_global.mean_abs).slice(0, 10);
      C.hbar($("#shapGlobal", v), { labelWidth: 230, xLabel: "Mean |SHAP|", data: sg.map(([f, val]) => ({ label: E.LABELS[f], value: val, color: COLORS.navy, tip: `${E.LABELS[f]}: ${val}` })) });
    };
    wireTabs(v, (id, tab) => tab === "s" && drawShap());
  };

  /* ---------- Impact ---------- */
  pages.impact = (v) => {
    v.innerHTML = `
      ${head("Industry relevance", "Impact and Limitations", "")}
      <h2 style="margin-top:0">Deployment scenario</h2>
      <div class="card" style="margin-top:12px"><ol>
        <li><strong>Before the school year (January):</strong> the school or upazila education office prepares the list of children enrolled last year, with the 24 facts the model needs (most can be collected on a one-page admission form).</li>
        <li><strong>Batch Screening:</strong> the list is uploaded and ranked. The office sets its capacity (for example 15% of children).</li>
        <li><strong>Follow-up:</strong> teachers use the reasons and suggested actions for each flagged child: catch-up classes, stipend referral, a home visit, or contact with the caregiver.</li>
        <li><strong>Monitoring:</strong> after the first term the office records who actually returned. These outcomes become new training data.</li></ol></div>
      <h2>Industry benefits, with measurable outcomes</h2>
      <div class="grid g2" style="margin-top:12px">
        <div class="card"><h3>Measured on held-out test data</h3><ul>${T.impact_measured.map((x) => `<li>${md(x)}</li>`).join("")}</ul></div>
        <div class="card"><h3>KPIs a pilot should track</h3><ul>
          <li>Dropouts reached per 100 home visits (compare with the current way of choosing visits).</li>
          <li>Re-enrolment rate of flagged children after one term.</li>
          <li>Share of flagged children who receive support within 30 days.</li>
          <li>Recall per group (girls / boys, rural / urban) to watch for unfair gaps.</li></ul></div>
      </div>
      <h2>Limitations</h2>
      <div class="card" style="margin-top:12px"><ul>${T.limitations.map((x) => `<li>${md(x)}</li>`).join("")}</ul></div>
      <h2>Future work</h2>
      <div class="card" style="margin-top:12px"><ul>
        <li>Add school records (attendance, exam marks, absences) for a much stronger, time-aware early-warning signal.</li>
        <li>Retrain and validate on newer survey rounds or administrative data when available.</li>
        <li>Calibrate the scores (Platt or isotonic) so they can be read as probabilities.</li>
        <li>Choose the threshold from the real cost of a visit vs the cost of a missed dropout; add group-aware evaluation.</li>
        <li>Bangla interface and a mobile-friendly form for teachers.</li></ul></div>`;
  };

  /* ---------- Team ---------- */
  pages.team = (v) => {
    v.innerHTML = `
      ${head("About", "Team and AI Usage", `<strong>Course:</strong> ${esc(TEAM.course)} | <strong>Group:</strong> ${esc(TEAM.group)}`)}
      <h2 style="margin-top:0">Team members and contributions</h2>
      <div style="margin-top:12px">${table([{ key: "name", label: "Name" }, { key: "id", label: "Student ID" }, { key: "role", label: "Responsibility" }, { key: "contribution", label: "Contribution" }], TEAM.members)}</div>
      <h2>AI usage declaration</h2>
      <div style="margin-top:12px">${table([{ key: "tool", label: "AI tool" }, { key: "purpose", label: "Purpose" }, { key: "sections", label: "Affected sections" }, { key: "percent", label: "Estimated assistance" }], TEAM.aiUsage)}</div>
      <h2>Reproducibility</h2>
      <div style="margin-top:12px">${table([{ key: "s", label: "Step" }, { key: "n", label: "Notebook / script", html: (r) => `<code>${esc(r.n)}</code>` }, { key: "o", label: "Main outputs" }], [
        { s: "Dataset and EDA", n: "01_Dataset_and_EDA.ipynb", o: "study population, Fig 1-4" },
        { s: "Preprocessing and features", n: "02_Preprocessing_and_Features.ipynb", o: "train/test split, preprocessor, Fig 5-8" },
        { s: "Model development", n: "03_Model_Development.ipynb", o: "8-model comparison, SMOTE effect, Fig 9-11" },
        { s: "Tuning and explainability", n: "04_Tuning_and_Explainability.ipynb", o: "final model, threshold, SHAP, Fig 12-19" },
        { s: "Application statistics", n: "build_insights.py", o: "aggregate numbers used by this application" },
        { s: "Model export", n: "tools/export_site_data.py", o: "model and results for the browser; tools/test_model.js verifies the browser model against Python" }])}</div>
      <p style="margin-top:14px">Library versions used to train the model: scikit-learn ${esc(M.versions.sklearn)}, SHAP ${esc(M.versions.shap)}. Random seed 42.</p>
      <p><strong>Data access:</strong> MICS microdata was used under UNICEF's terms. This application contains only the trained model, result tables, figures and aggregate statistics; no child-level survey record is included. Demo profiles and the batch template are synthetic.</p>`;
  };

  /* ---------------- shell ---------------- */
  function footer() {
    $("#footer").innerHTML = `<strong>${esc(TEAM.course)}</strong> | Group ${esc(TEAM.group)}<br>${TEAM.members.map((m) => `${esc(m.name)} (${esc(m.id)})`).join(" | ")}<br>Data: Bangladesh MICS 2019 (BBS and UNICEF). Research and teaching demo, not an official decision tool.`;
  }

  function route() {
    const name = (location.hash || "#overview").slice(1);
    const page = pages[name] ? name : "overview";
    $$(".sidebar a").forEach((a) => a.classList.toggle("active", a.dataset.page === page));
    const v = $("#view");
    pages[page](v);
    document.body.classList.remove("nav-open");
    window.scrollTo(0, 0);
    document.title = `${$(".sidebar a.active").textContent} | Dropout Early-Warning System`;
  }

  // tooltips
  const tip = $("#tooltip");
  document.addEventListener("mousemove", (e) => {
    const t = e.target.closest && e.target.closest("[data-tip]");
    if (!t) { tip.classList.remove("show"); return; }
    tip.textContent = t.getAttribute("data-tip");
    tip.classList.add("show");
    const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = x + "px"; tip.style.top = e.clientY + 14 + "px";
  });
  // figure lightbox
  const lb = $("#lightbox");
  document.addEventListener("click", (e) => {
    const img = e.target.closest("figure img");
    if (img) { $("img", lb).src = img.src; $("p", lb).textContent = img.dataset.caption; lb.classList.add("open"); return; }
    if (e.target === lb || e.target.closest(".lightbox-close")) lb.classList.remove("open");
  });
  document.addEventListener("keydown", (e) => e.key === "Escape" && lb.classList.remove("open"));
  // mobile nav
  $("#menuBtn").onclick = () => document.body.classList.toggle("nav-open");
  $("#scrim").onclick = () => document.body.classList.remove("nav-open");

  window.addEventListener("hashchange", route);
  footer();
  route();
})();
