// Checks the in-browser engine against Python (scikit-learn predict_proba + shap.TreeExplainer).
// Run from the repository root after tools/export_site_data.py:   node tools/test_model.js
const fs = require("fs");
const vm = require("vm");
const ctx = { window: {}, globalThis: {} };
vm.createContext(ctx);
for (const f of ["data/model.js", "assets/js/engine.js"]) vm.runInContext(fs.readFileSync(f, "utf8"), ctx);
const M = ctx.window.MODEL, E = ctx.window.Engine;
const ref = JSON.parse(fs.readFileSync("tools/reference.json", "utf8"));

const lines = fs.readFileSync("data/batch_template.csv", "utf8").trim().split(/\r?\n/);
const head = lines[0].split(",");
const rows = lines.slice(1).map((l) => Object.fromEntries(l.split(",").map((v, i) => [head[i], isNaN(+v) ? v : +v])));

let maxP = 0, maxS = 0;
rows.forEach((r, i) => {
  const c = E.completeRow(r);
  const x = E.preprocess(c, M);
  maxP = Math.max(maxP, Math.abs(E.predict(r, M) - ref.proba[i]));
  E.treeShap(x, M).forEach((v, j) => (maxS = Math.max(maxS, Math.abs(v - ref.shap[i][j]))));
});
const dBase = Math.abs(E.expectedValue(M) - ref.base);
console.log(`rows ${rows.length} | max |proba diff| ${maxP.toExponential(2)} | max |SHAP diff| ${maxS.toExponential(2)} | base diff ${dBase.toExponential(2)}`);
const ok = maxP < 1e-9 && maxS < 1e-6 && dBase < 1e-6;
console.log(ok ? "PASS: browser model matches Python" : "FAIL");
process.exit(ok ? 0 : 1);
