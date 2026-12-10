"""Export the trained model and all results for the static website.

Inputs  (tools/source/):  model/final_model.joblib, model/app_info.json,
                          results/*.csv, results/insights.json
Outputs (data/):          model.js  (preprocessing + 100 trees, used for in-browser prediction and TreeSHAP)
                          site.js   (all tables, curves and the finding texts shown on the site)

Run from the repository root (needs scikit-learn==1.6.1 and imbalanced-learn==0.13.0):
    python tools/export_site_data.py

The finding texts are built here with the same formulas as the original Streamlit app,
so every number on the website comes straight from the notebook outputs.
"""
import ast
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "tools" / "source"
OUT = ROOT / "data"

info = json.load(open(SRC / "model" / "app_info.json"))
I = json.load(open(SRC / "results" / "insights.json"))
pipe = joblib.load(SRC / "model" / "final_model.joblib")


def table(name):
    return pd.read_csv(SRC / "results" / name)


# ------------------------------------------------------------------ model export
prep, gb = pipe.named_steps["prep"], pipe.named_steps["model"]
num_pipe, cat_pipe = prep.named_transformers_["num"], prep.named_transformers_["cat"]
enc = cat_pipe.named_steps["onehot"]
cat_cols = info["categorical_features"]
cat_spec = []
for col, cats, drop, fill in zip(cat_cols, enc.categories_, enc.drop_idx_, cat_pipe.named_steps["impute"].statistics_):
    kept = [c for i, c in enumerate(cats) if drop is None or i != drop]
    cat_spec.append({"name": col, "fill": str(fill), "columns": [str(c) for c in kept]})

trees = []
for it in gb._predictors:
    n = it[0].nodes
    trees.append({
        "left": n["left"].astype(int).tolist(), "right": n["right"].astype(int).tolist(),
        "feature": n["feature_idx"].astype(int).tolist(),
        "threshold": [float(v) for v in n["num_threshold"]],
        "value": [float(v) for v in n["value"]], "count": n["count"].astype(int).tolist(),
        "leaf": n["is_leaf"].astype(int).tolist(),
    })

encoded_names = [s.split("__", 1)[1] for s in prep.get_feature_names_out()]
groups = []
for s in prep.get_feature_names_out():
    kind, rest = s.split("__", 1)
    groups.append(rest if kind == "num" else next(c for c in cat_cols if rest.startswith(c + "_")))

model = {
    "name": info["final_model"], "threshold": info["threshold"],
    "numeric": {"names": info["numeric_features"],
                "fill": num_pipe.named_steps["impute"].statistics_.tolist(),
                "mean": num_pipe.named_steps["scale"].mean_.tolist(),
                "scale": num_pipe.named_steps["scale"].scale_.tolist()},
    "categorical": cat_spec, "encoded_names": encoded_names, "encoded_groups": groups,
    "baseline": float(np.ravel(gb._baseline_prediction)[0]), "trees": trees,
    "categories": info["categories"], "numeric_ranges": info["numeric_ranges"],
    "versions": info["versions"],
}

# ------------------------------------------------------------------ texts (same formulas as the Streamlit app)
d, E, B = I["dataset"], I["eda"], I["bands"]
ts, cm = info["test_scores"], I["confusion"]
base = B["base_rate"] / 100
cap = {c["k_pct"]: c for c in I["capacity"]}
top15 = cap[15]
mc = table("model_comparison.csv").set_index("model")
sm = table("imbalance_smote_effect.csv").rename(columns={"Unnamed: 0": "setting"}).set_index("setting")
tu = table("tuning_before_after.csv").set_index("model")
sg = {(s["feature"], str(s["group"])): s for s in I["subgroups"]}
cmeans = I["shap_global"]["categorical_mean_shap"]


def rate(t, g):
    return next(r["rate"] for r in E[t] if r["group"] == g)


T = {}
T["kpi_overview"] = [
    {"label": "Children studied", "value": f"{d['n_children']:,}", "sub": f"{d['n_households']:,} households"},
    {"label": "Dropped out this year", "value": f"{d['dropout_rate']}%", "sub": f"{d['n_dropouts']:,} children"},
    {"label": "Final model ROC-AUC (test)", "value": f"{ts['roc_auc']:.3f}", "sub": info["final_model"]},
    {"label": "Dropouts found in top 15% of risk", "value": f"{top15['recall']:.0f}%",
     "sub": f"{top15['lift']}x better than random"},
]
T["problem"] = (
    "In Bangladesh most children who drop out leave **quietly**: a child who attended last year simply does not "
    "come back. Schools usually notice only after weeks of absence, when it is hard to bring the child back. "
    f"In our study population, **{d['dropout_rate']}% of children who attended school last year were not attending "
    f"this year**. The rate climbs from about 1-2% at ages 7-10 to **{E['age'][-1]['rate']}% at age 17**, and it peaks "
    "right after the board-exam years (Class 5, 8 and 10).")
T["benefit_targeting"] = (
    f"On held-out test data, the High band (top {B['High']['share']}% of children) had a dropout rate of "
    f"**{B['High']['dropout_rate']}%**, which is **{B['High']['dropout_rate'] / B['base_rate']:.1f}x** the {B['base_rate']}% average.")
T["benefit_visits"] = (
    f"Visiting the top 15% by risk reaches **{top15['recall']:.0f}%** of all dropouts. Choosing children at random, "
    f"you would need to visit about {top15['recall']:.0f}% of all children to reach the same share.")

# data and EDA
T["dataset_items"] = [
    "**Source:** Bangladesh Multiple Indicator Cluster Survey 2019 (MICS6), Bangladesh Bureau of Statistics and UNICEF, "
    "mics.unicef.org/surveys. Access was approved by the MICS team; the microdata is **not** redistributed in this application.",
    "**Files:** hl.sav (one row per household member) merged with hh.sav (one row per household) on the household ID.",
    f"**Study population:** children aged 6-17 who **attended school last year** and whose current attendance is known: "
    f"**{d['n_children']:,} children in {d['n_households']:,} households**.",
    f"**Target:** dropout = 1 if the child is not attending this year (ED9 = 2), else 0. "
    f"**{d['n_dropouts']:,} dropouts ({d['dropout_rate']}%)**: a strongly imbalanced problem.",
    f"**Features:** {d['n_features_raw']} inputs (19 numeric, 5 categorical), {d['n_features_encoded']} columns after one-hot encoding.",
    "**Sanity check:** notebook 01 reproduces UNICEF's published out-of-school rates from the same files, which confirms the merge and the codes.",
]
T["split"] = (f"**Split:** 80/20 by **household** (StratifiedGroupKFold), so siblings never appear in both train "
              f"and test. Train {d['n_train']:,} / test {d['n_test']:,} children, dropout rate {d['dropout_rate_test']}% in both.")
T["f_target_age"] = (
    f"Only {d['dropout_rate']}% of children drop out, so accuracy is misleading: a model that always says "
    f"'attending' is {100 - d['dropout_rate']:.1f}% accurate and useless. We therefore use F1, recall and ROC-AUC. "
    f"Risk is low at ages 7-10 (about {rate('age', 8)}-{rate('age', 10)}%) and climbs steeply after 12, "
    f"reaching {rate('age', 16)}% at 16 and {rate('age', 17)}% at 17.")
T["f_schooling"] = (
    f"Dropout spikes right after the **public-exam / transition years**: {rate('grade_last_year', 5)}% after Class 5 "
    f"(end of primary), {rate('grade_last_year', 8)}% after Class 8, and **{rate('grade_last_year', 10)}% after Class 10 (SSC)**, "
    f"compared with {rate('grade_last_year', 1)}-{rate('grade_last_year', 3)}% in the early classes. "
    f"Our engineered **over-age** feature also works: children 3 or more years behind drop out at "
    f"{rate('over_age', 3)}-{rate('over_age', 6)}%, against {rate('over_age', 0)}% for children on time.")
T["f_family"] = (
    f"Disadvantage adds up. Children of mothers with no education drop out at {rate('mother_edu', 0)}% against "
    f"{rate('mother_edu', 3)}% for mothers with higher secondary or more ({rate('mother_edu', 0) / rate('mother_edu', 3):.1f}x). "
    f"The poorest quintile is at {rate('wealth_quintile', 1)}% against {rate('wealth_quintile', 5)}% for the richest. "
    f"The strongest family signal is living arrangements: children who do not live with their mother drop out at "
    f"{rate('lives_with_mother', 0)}%, and 'other relative' children at {rate('relation_to_head', 'Other relative')}%. "
    f"Boys ({rate('sex', 'Male')}%) drop out slightly more than girls ({rate('sex', 'Female')}%), and rural children "
    f"({rate('area', 'Rural')}%) more than urban ({rate('area', 'Urban')}%).")
hi = max(E["division"], key=lambda r: r["rate"])
lo = min(E["division"], key=lambda r: r["rate"])
T["f_region"] = (f"{hi['group']} has the highest rate ({hi['rate']}%) and {lo['group']} the lowest ({lo['rate']}%). "
                 "Regional differences are real but smaller than the age and class effects, so region alone is a weak screening rule.")
mp = d["missing_pct"]
T["f_quality"] = (
    f"Missing data is small except father's education ({mp.get('father_edu', 0)}%, mostly fathers who do not live in "
    f"the household). Missing values are filled inside the model pipeline (median for numbers, most frequent for "
    f"categories), fitted on training data only. Household size and number of children were capped with the IQR "
    f"rule using training-set limits. No single feature is strongly correlated with the target (the strongest, age, "
    f"has |r| of only about 0.11), so a non-linear model that combines many weak signals is needed.")

# models and tuning
w, s = sm.loc["Without SMOTE"], sm.loc["With SMOTE"]
T["f_smote"] = (
    f"Logistic Regression without SMOTE has high accuracy ({w['accuracy']:.1%}) but finds only "
    f"**{w['recall']:.1%}** of dropouts. With SMOTE, recall rises to **{s['recall']:.1%}**. "
    f"ROC-AUC hardly changes ({w['roc_auc']:.3f} vs {s['roc_auc']:.3f}): SMOTE does not make the model rank "
    f"better, it moves the decision boundary so the minority class gets predicted at all.")
m = mc
T["f_models"] = (
    f"Boosting ensembles lead: AdaBoost has the best untuned F1 ({m.loc['AdaBoost', 'f1']:.3f}) and Gradient "
    f"Boosting the best ROC-AUC ({m.loc['Gradient Boosting', 'roc_auc']:.3f}). Accuracy alone would pick the wrong "
    f"model: Gradient Boosting scores {m.loc['Gradient Boosting', 'accuracy']:.1%} accuracy yet finds only "
    f"{m.loc['Gradient Boosting', 'recall']:.1%} of dropouts at the default threshold. Fully grown trees overfit: "
    f"Decision Tree train F1 {m.loc['Decision Tree', 'train_f1']:.3f} vs test {m.loc['Decision Tree', 'f1']:.3f}, "
    f"Random Forest {m.loc['Random Forest', 'train_f1']:.3f} vs {m.loc['Random Forest', 'f1']:.3f}. "
    "This told us which models to tune.")
t = tu
T["f_tuning"] = (
    f"Tuning improved all three models. The biggest gain is the Decision Tree: F1 {t.loc['Decision Tree', 'f1_before']:.3f} → "
    f"{t.loc['Decision Tree', 'f1_after']:.3f} and ROC-AUC {t.loc['Decision Tree', 'auc_before']:.3f} → "
    f"{t.loc['Decision Tree', 'auc_after']:.3f}, because min_samples_leaf = 100 stops it memorising noise. "
    f"Random Forest: F1 {t.loc['Random Forest', 'f1_before']:.3f} → {t.loc['Random Forest', 'f1_after']:.3f}. "
    f"Gradient Boosting: F1 {t.loc['Gradient Boosting', 'f1_before']:.3f} → {t.loc['Gradient Boosting', 'f1_after']:.3f}, "
    f"with recall more than doubled ({t.loc['Gradient Boosting', 'recall_before']:.3f} → {t.loc['Gradient Boosting', 'recall_after']:.3f}). "
    "The winning settings are all regularising: shallower trees, larger leaves, a small learning rate.")
best = t["cv_f1_tuned"].idxmax()
T["selection"] = [
    f"**Chosen model: {info['final_model']}**, because it has the highest **cross-validated** F1 "
    f"({t.loc[best, 'cv_f1_tuned']:.3f}, vs {t.loc['Random Forest', 'cv_f1_tuned']:.3f} for Random Forest and "
    f"{t.loc['Decision Tree', 'cv_f1_tuned']:.3f} for Decision Tree). We chose on CV, not on the test set, so the test score stays an honest estimate. "
    "It is also fast (a few ms per child) and works with SHAP's exact TreeExplainer.",
    "**Threshold:** chosen from cross-validated probabilities on the **training** set (F1-maximising), not from the test set. "
    f"The best value, **{info['threshold']}**, is close to the default 0.5, so the default was already sensible.",
]

# evaluation
T["eval_intro"] = (f"Final model: **{info['final_model']}** (tuned), threshold **{info['threshold']}**, evaluated once on the "
                   f"held-out test set ({d['n_test']:,} children from households never seen in training, {d['n_dropouts_test']} dropouts).")
T["kpi_eval"] = [
    {"label": "ROC-AUC", "value": f"{ts['roc_auc']:.3f}", "sub": ""},
    {"label": "F1 (dropout)", "value": f"{ts['f1']:.3f}", "sub": ""},
    {"label": "Precision", "value": f"{ts['precision']:.1%}", "sub": f"{ts['precision'] / base:.1f}x random"},
    {"label": "Recall", "value": f"{ts['recall']:.1%}", "sub": ""},
    {"label": "Accuracy", "value": f"{ts['accuracy']:.1%}", "sub": f"no-skill: {1 - base:.1%}"},
]
T["f_final"] = (f"Of {cm['tp'] + cm['fp']} children the model flags, **{cm['tp']} really dropped out** "
                f"({ts['precision']:.1%}). Flagging at random would give only {base:.1%}, so the flag list is "
                f"**{ts['precision'] / base:.1f}x more concentrated** in real dropouts. It still misses {cm['fn']} of "
                f"{cm['tp'] + cm['fn']} dropouts at this strict threshold, which is why the app also has a wider **Watch** band.")
T["f_bands"] = (f"High + Watch together are {B['High']['share'] + B['Watch']['share']:.0f}% of children but contain "
                f"{B['High']['share_of_all_dropouts'] + B['Watch']['share_of_all_dropouts']:.0f}% of dropouts. "
                f"The Low band's dropout rate ({B['Low']['dropout_rate']}%) is well below average.")
dec = I["deciles"]
T["f_deciles"] = (f"Actual dropout falls almost steadily from {dec[0]['dropout_rate']}% in the top decile to "
                  f"{dec[-1]['dropout_rate']}% in the bottom decile: the score **ranks** children correctly.")
T["f_fairness"] = (
    f"The model ranks girls better than boys (ROC-AUC {sg[('sex', 'Female')]['auc']} vs "
    f"{sg[('sex', 'Male')]['auc']}) and catches more of the girls who drop out (recall "
    f"{sg[('sex', 'Female')]['recall']}% vs {sg[('sex', 'Male')]['recall']}%). Urban recall is also lower "
    f"({sg[('area', 'Urban')]['recall']}% vs {sg[('area', 'Rural')]['recall']}% rural). Boys' dropout is "
    "probably driven by things the survey does not measure well (paid work, migration), so a school using this "
    "system should not treat a 'Low' boy as safe.")
T["f_xai"] = (
    "Both methods agree on the top of the list: **age and last year's class** matter most, followed by "
    "**over-age, sex, mother's education, relation to head and division**. Directions match the EDA: older children, "
    "children in transition classes and over-age children score higher; higher mother's education and household wealth "
    f"lower the score; being an 'other relative' of the head raises it (mean SHAP {cmeans['relation_to_head']['Other relative']:+.2f}) "
    f"while being a girl lowers it (mean SHAP {cmeans['sex']['Female']:+.2f}). The model learned patterns that make sense "
    "to an education officer, which is what makes its flags trustworthy enough to act on.")

# impact
k50 = next(c["k_pct"] for c in I["capacity"] if c["recall"] >= 50)
T["impact_measured"] = [
    f"Flag list hit rate **{ts['precision']:.1%}**, against {B['base_rate']}% by chance (**{ts['precision'] / (B['base_rate'] / 100):.1f}x**).",
    f"Visiting the top **10%** reaches **{cap[10]['recall']}%** of dropouts; the top **20%** reaches **{cap[20]['recall']}%**.",
    f"To reach about half of the dropouts, an office visits about **{k50}%** of children instead of about 50% with random visits: "
    f"roughly **{50 / k50:.1f}x fewer visits**.",
    "Every prediction is explained (SHAP), so staff can check it and act on a specific reason.",
]
T["limitations"] = [
    f"**Modest accuracy for individuals.** F1 is {ts['f1']:.2f}: most flagged children will *not* drop out, and many "
    "dropouts are missed. The system is a **prioritisation tool**, not a verdict about a child.",
    f"**Weaker for boys and urban children.** Recall is {sg[('sex', 'Male')]['recall']}% for boys vs {sg[('sex', 'Female')]['recall']}% "
    f"for girls, and {sg[('area', 'Urban')]['recall']}% for urban children. Likely drivers (child labour, migration) are not in the data.",
    "**Survey data, one point in time.** MICS 2019 is a household survey taken before COVID-19 school closures. Patterns may have changed, "
    "and real schools hold different data (attendance, marks) that the model has never seen.",
    "**Scores are not probabilities.** SMOTE changes the score scale; the app reports bands and percentiles instead.",
    "**Unweighted rates.** EDA rates are sample rates without survey weights, so they are not official national estimates.",
    "**Sensitive features.** Sex, region and ethnicity are inputs. They must be used only to *offer support*, never to deny a child anything.",
    "**Wealth quintile is hard to know at a school.** In practice it has to be approximated from assets or stipend status.",
]

# band meaning sentences used by the risk checker
T["band_meaning"] = {}
for band in ["High", "Watch", "Low"]:
    bs = B[band]
    cut = ("≥ " + str(B["threshold"]) if band == "High" else
           ("≥ " + str(round(B["watch_cutoff"], 3)) if band == "Watch" else "< " + str(round(B["watch_cutoff"], 3))))
    T["band_meaning"][band] = (
        f"**What this band means (held-out test set):** children in the **{band}** band (score {cut}, "
        f"{bs['share']:.1f}% of children) dropped out at **{bs['dropout_rate']}%**, against a {B['base_rate']}% average "
        f"({bs['dropout_rate'] / B['base_rate']:.1f}x).")

# ------------------------------------------------------------------ tables
tun = table("tuning_before_after.csv")
tun["best_params"] = tun["best_params"].apply(lambda s: ", ".join(f"{k}={v}" for k, v in ast.literal_eval(s).items()))
th = table("threshold_comparison.csv").rename(columns={"Unnamed: 0": "threshold"})
pi = table("permutation_importance.csv")
pi.columns = ["feature", "importance"]
site = {
    "insights": I, "info": {k: v for k, v in info.items() if k != "categories"},
    "tables": {
        "smote": table("imbalance_smote_effect.csv").rename(columns={"Unnamed: 0": "setting"}).to_dict("records"),
        "models": table("model_comparison.csv").to_dict("records"),
        "tuning": tun.to_dict("records"), "threshold": th.to_dict("records"),
        "permutation": pi.to_dict("records"),
    },
    "text": T,
    "template_csv": (OUT / "batch_template.csv").read_text(),
}

OUT.mkdir(exist_ok=True)
(OUT / "model.js").write_text("// Generated by tools/export_site_data.py. Do not edit by hand.\nwindow.MODEL = "
                              + json.dumps(model, separators=(",", ":")) + ";\n")
(OUT / "site.js").write_text("// Generated by tools/export_site_data.py. Do not edit by hand.\nwindow.SITE = "
                             + json.dumps(site, separators=(",", ":"), ensure_ascii=False) + ";\n")
print("Wrote data/model.js and data/site.js")

# reference values for the JavaScript test (first 5 synthetic template rows)
X = pd.read_csv(OUT / "batch_template.csv")
sys_path = ROOT / "tools"
X["over_age"] = (X["age"] - 1) - (X["grade_last_year"] + 5)
Xm = X[info["numeric_features"] + cat_cols]
proba = pipe.predict_proba(Xm)[:, 1]
import shap  # noqa: E402
sv = shap.TreeExplainer(gb)(prep.transform(Xm))
json.dump({"proba": proba.tolist(), "shap": sv.values.tolist(), "base": float(np.ravel(sv.base_values)[0])},
          open(ROOT / "tools" / "reference.json", "w"))
print("Wrote tools/reference.json (for tools/test_model.js)")
