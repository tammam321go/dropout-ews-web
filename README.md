# School Dropout Early-Warning System for Bangladesh

CSE431 Machine Learning project (Fall 2026, Daffodil International University).
A static web application for a Gradient Boosting model trained on Bangladesh MICS 2019.
It predicts which children are at risk of dropping out, explains each prediction with SHAP,
and presents the full evidence (EDA, 8-model comparison, tuning, evaluation, explainability).

The trained model runs **in the browser**: it is exported from scikit-learn to JSON, and exact
TreeSHAP is computed in JavaScript. There is no server, so the site loads instantly, never sleeps,
and no data a user enters leaves their computer.

## Folder structure

```
index.html                 page shell
assets/css/style.css       design
assets/js/engine.js        model: preprocessing, 100 trees, exact TreeSHAP, follow-up rules
assets/js/charts.js        small SVG chart library (no external dependencies)
assets/js/app.js           pages and interaction
data/team.js               team names, IDs, contributions, AI usage   <- EDIT THIS
data/model.js              exported model (generated)
data/site.js               result tables and finding texts (generated)
data/batch_template.csv    40 synthetic children for the batch demo
figures/                   fig01-fig19 from the notebooks
tools/export_site_data.py  regenerates data/model.js and data/site.js from the notebook outputs
tools/test_model.js        checks the browser model against Python
tools/source/              notebook outputs used by the export (model, result tables, aggregates)
```

## 1. Fill in the team details

Open `data/team.js` and replace every `FILL IN` (group number, IDs, contribution %, AI usage).
These appear in the footer of every page and on the Team page.

## 2. Run it on your computer

No installation needed. Either:

- **Double-click `index.html`.** It opens in your browser and works offline.
- Or serve the folder, which behaves exactly like the hosted site:
  ```powershell
  python -m http.server 8000
  ```
  then open http://localhost:8000

## 3. Put it on GitHub

```powershell
git init
git add .
git commit -m "Dropout early-warning web application"
git branch -M main
git remote add origin https://github.com/tammam321go/dropout-ews-web.git
git push -u origin main
```

Create the empty repository `dropout-ews-web` on github.com first (no README).

## 4. Host it on Vercel

1. Go to https://vercel.com and sign in with GitHub.
2. Click **Add New... > Project** and import `dropout-ews-web`.
3. Framework Preset: **Other**. Leave Build Command empty. Output Directory: leave as the root (`./`).
4. Click **Deploy**. After about 30 seconds you get a link like `https://dropout-ews-web.vercel.app`.

Every `git push` to `main` redeploys the site automatically.

GitHub Pages also works: repository **Settings > Pages > Deploy from branch > main / root**.

## Regenerating the data (only if you retrain)

Copy the new notebook outputs into `tools/source/` (same file names), then, in a Python 3.12
environment with `scikit-learn==1.6.1`, `imbalanced-learn==0.13.0`, `shap==0.54.1`, `pandas`:

```powershell
python tools/export_site_data.py
node tools/test_model.js
```

The test prints `PASS: browser model matches Python` when the browser predictions and SHAP values
equal scikit-learn and shap (differences around 1e-16).

## Data privacy

MICS microdata was used under UNICEF's terms and must not be redistributed. This repository contains
**no child-level survey rows**: only the trained model, result tables, figures and aggregate statistics.
The demo profiles and the batch template are synthetic. `.gitignore` blocks the private files.

## Suggested live demo (about 3 minutes)

1. **Risk Assessment:** profile A (Low), then E (High). Show the SHAP bars: Class 10 and age push the risk up.
2. Profile F (rich girl, Class 10) is still High: the SSC transition outweighs wealth. Link this to the
   EDA finding (12.84% dropout after Class 10).
3. What-if: choose *Class attended last year* and show the jumps at Class 5, 8 and 10.
4. **Batch Screening:** use the synthetic template, set capacity to 10, download the ranked list.
5. **Evaluation:** move the capacity slider to 15% and read out "48% of dropouts reached, 3.2x better than random".
