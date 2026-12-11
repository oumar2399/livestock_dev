# ML model registry
Last updated: 2026-12-09 (Step 4 card S4-v1; M2 chosen; firmware clip to the training range). Previous: 2026-12-02 (M2 note redefined, decision 2026-10-26); Previous: 2026-10-25 (Versluijs and Morales-Vargas dataset facts; Step B shared pipeline; Step 3 card S3-v1); Previous: 2026-10-11 (Steps A, B, C; mapping v2, predictions, matched comparison; M2 pending note; device filter boundary)

One "model card" per model or evaluation run. M0 is the deployed model; every
Step 2 run gets an ID (R1, R2, …), a results folder under
`backend/ml/results/<run_name>/` (never overwritten) and a card below.

**Status:** `deployed` (loaded by the backend) · `reference` (reproduces a known
result, used as a check) · `candidate` (proposed to replace the deployed model,
needs your decision) · `experimental` (evaluation only, no model saved).

**Rules:** results of different label mappings are never compared with each
other (separate tables below). Since R12, every run also saves
`predictions.csv` (one row per window, predicted class per seed) and a
per-native-label breakdown in `metrics.json`; R1–R11 were made before and
have neither (R16 re-runs R4 with them). `behavior_classifier_v3_staged.pkl` and
`loao_metrics.json` are never modified; Step 2 runs save no model unless a
candidate is chosen. Commands run from `backend/`.

---

## Summary

Across-cow values = mean ± std (min) over the held-out cows of the headline seed
(42); every cow weighs the same. Pooled = all test predictions together.

The tables below are Step 2 runs on Japanese Black only. Step 3 (three
datasets, shared pipeline, pre-registered protocol) has its own card,
[S3-v1](#s3-v1--cross-dataset-evaluation-step-3-pre-registered), and is not
comparable with them. Step 4 (device-grid windows, two datasets) has its own
card, [S4-v1](#s4-v1--normalisation-and-smoothing-step-4-pre-registered), and
is not directly comparable with Step 3.

### Label mapping `active_resting_v1` (M0 classes: Active / Resting)

| ID | Status | Preprocessing | Trees | Validation (seeds) | Windows (Act/Rest) | Balanced acc. across cows | Macro-F1 across cows | Active recall across cows | Pooled BA | Δ mean BA vs M0 |
|---|---|---|---|---|---|---|---|---|---|---|
| M0 | deployed | 100 ms bin mean | 100 per fold, 200 final | LOAO (42) | 47 / 462 | 0.939 ± 0.047 (0.878) | 0.886 ± 0.110 (0.737)¹ | 0.925 ± 0.087 (0.800)¹ | 0.952 | — |
| R1 | reference | 100 ms bin mean | 100 | LOAO (42) | 47 / 462 | 0.939 ± 0.047 (0.878) | 0.886 ± 0.110 (0.737) | 0.925 ± 0.087 (0.800) | 0.952 | 0.000 (exact reproduction) |
| R2 | experimental | 100 ms bin mean | 200 | LOAO (42–46) | 47 / 462 | 0.940 ± 0.046 (0.878) | 0.892 ± 0.113 (0.737) | 0.925 ± 0.087 (0.800) | 0.953 | +0.002 |
| R4 | experimental | low-pass 1st order 5.1 Hz + point | 200 | LOAO (42–46) | 44 / 443² | 0.945 ± 0.052 (0.875) | 0.877 ± 0.123 (0.708) | 0.925 ± 0.117 (0.750) | 0.919 | +0.006² |
| R6 | experimental | low-pass 2nd order 5.1 Hz + point | 200 | LOAO (42–46) | 44 / 443² | 0.942 ± 0.050 (0.875) | 0.868 ± 0.123 (0.708) | 0.925 ± 0.117 (0.750) | 0.917 | +0.004² |
| R7 | experimental | low-pass 1st order 4.0 Hz + point | 200 | LOAO (42–46) | 44 / 443² | 0.951 ± 0.048 (0.900) | 0.886 ± 0.129 (0.708) | 0.933 ± 0.103 (0.800) | 0.932 | +0.012² |
| R8 | experimental | low-pass 1st order 6.0 Hz + point | 200 | LOAO (42–46) | 44 / 443² | 0.946 ± 0.054 (0.875) | 0.883 ± 0.128 (0.708) | 0.925 ± 0.117 (0.750) | 0.921 | +0.007² |
| R15 | experimental | 100 ms bin mean **on R4's windows** (matched) | 200 | LOAO (42–46) | 44 / 443² | 0.933 ± 0.048 (0.875) | 0.847 ± 0.118 (0.708) | 0.925 ± 0.117 (0.750) | 0.912 | −0.006² |
| R16 | experimental | = R4, re-run with predictions | 200 | LOAO (42–46) | 44 / 443² | 0.945 ± 0.052 (0.875) | 0.877 ± 0.123 (0.708) | 0.925 ± 0.117 (0.750) | 0.919 | +0.006² |

¹ Not in M0's saved metrics: computed by R1, which reproduces M0's LOAO exactly.
² Device-matched runs keep 487 windows instead of 509 (see R4), so the window
set differs from M0's: the Δ mixes "different preprocessing" and "different
windows".

### Label mapping `active_inactive_v2` (Active / Inactive, pen-only behaviours excluded) — current

Not comparable with M0 or with v1 (different classes or windows). Baseline for
this mapping = R12 (M0's preprocessing).

| ID | Status | Preprocessing | Trees | Validation (seeds) | Windows (Act/Inact) | Balanced acc. across cows | Macro-F1 across cows | Active recall across cows | Pooled BA | Δ mean BA vs R12 |
|---|---|---|---|---|---|---|---|---|---|---|
| R12 | experimental | 100 ms bin mean | 200 | LOAO (42–46) | 75 / 393 | 0.945 ± 0.057 (0.864) | 0.903 ± 0.103 (0.765) | 0.939 ± 0.110 (0.727) | 0.956 | — |
| R13 | experimental | low-pass 1st order 5.1 Hz + point | 200 | LOAO (42–46) | 73 / 378² | 0.935 ± 0.071 (0.812) | 0.884 ± 0.116 (0.744) | 0.924 ± 0.150 (0.625) | 0.951 | −0.010² |
| R14 | experimental | 100 ms bin mean **on R13's windows** (matched) | 200 | LOAO (42–46) | 73 / 378² | 0.933 ± 0.069 (0.812) | 0.884 ± 0.109 (0.744) | 0.924 ± 0.150 (0.625) | 0.951 | −0.012² |

**M2 candidate: pending.** M2 = device-matched preprocessing +
`active_inactive_v2` (evaluated as R13, which stays **experimental**). It is
not declared a candidate until two decisions are taken:

Superseded on 2026-10-26 — see the dated note below.

- **(a) orientation-independent features** (vector magnitude, VeDBA), to be
  tested as an ablation. The literature is mixed: Versluijs et al. 2023 found
  no gain from orientation-independent features (same fitting protocol in
  training and test), but the collar orientation of our device is not defined.
- **(b) clipping device data to ±2 g** for consistency with the training range
  (Japanese Black: ±2 g sensor; device: ±4 g). This is a recommendation of the
  project's own literature review (`docs/research/review_2026_10_10.md` §5.1),
  not an established practice.

R13 < R12 (−0.010 mean balanced accuracy) comes from the window sets, not the
preprocessing: on the same windows the two differ by 0.0004 (C2, matched
comparison below).

**M2 candidate — redefined (decision 2026-10-26).**
- The two open questions of the 2026-10-11 note are answered: Step 3 found no
  consistent effect of the MSA (orientation-independent) features (card S3-v1);
  clipping to [−2.048, 2.032] g is now part of the shared pipeline.
- M2 is now the 2-class model chosen by the step-4 decision rule and trained on
  Ito + Versluijs (`docs/ml/protocol_step4.md`, §7 step 5). Morales-Vargas is
  excluded until its authors grant permission.
- "Active" in M2 includes grazing, unlike M0 (grazing = Resting).
- M0 stays deployed. The step-4 card will be added after the full run.

### Label mapping `active_inactive_v1` (Active / Inactive) — superseded by v2

Different classes: compare these runs only with each other. Baseline for this
mapping = R3 (M0's preprocessing).

| ID | Status | Preprocessing | Trees | Validation (seeds) | Windows (Act/Inact) | Balanced acc. across cows | Macro-F1 across cows | Active recall across cows | Pooled BA | Δ mean BA vs R3 |
|---|---|---|---|---|---|---|---|---|---|---|
| R3 | experimental | 100 ms bin mean | 200 | LOAO (42–46) | 116 / 393 | 0.857 ± 0.133 (0.643) | 0.811 ± 0.128 (0.630) | 0.782 ± 0.290 (0.286) | 0.811 | — |
| R5 | experimental | low-pass 1st order 5.1 Hz + point | 200 | LOAO (42–46) | 109 / 378² | 0.835 ± 0.157 (0.609) | 0.784 ± 0.160 (0.578) | 0.738 ± 0.322 (0.219) | 0.801 | −0.022² |
| R9 | experimental | low-pass 2nd order 5.1 Hz + point | 200 | LOAO (42–46) | 109 / 378² | 0.837 ± 0.159 (0.609) | 0.787 ± 0.165 (0.578) | 0.738 ± 0.322 (0.219) | 0.802 | −0.020² |
| R10 | experimental | low-pass 1st order 4.0 Hz + point | 200 | LOAO (42–46) | 109 / 378² | 0.832 ± 0.153 (0.609) | 0.784 ± 0.155 (0.578) | 0.731 ± 0.315 (0.219) | 0.798 | −0.025² |
| R11 | experimental | low-pass 1st order 6.0 Hz + point | 200 | LOAO (42–46) | 109 / 378² | 0.832 ± 0.161 (0.594) | 0.780 ± 0.167 (0.553) | 0.733 ± 0.332 (0.188) | 0.797 | −0.025² |

---

## Dataset facts — Japanese Black (used by every run)

**Japanese Black Beef Cow Behavior Classification Dataset** (Ito et al., Zenodo,
doi:10.5281/zenodo.5849025), files in `backend/ml/data/` (git-ignored).

- Kionix KX122-1037, ±2 g, neck, **25 Hz**; 6 cows; **one recording day**
  (2020-06-12, 11:22–17:21 JST; cow5 only until 13:20).
- 1,391,224 raw rows, 0 dropped by the ±6 g / NaN check.
- 13 behaviour codes + ETC (other) + BLN/empty (no label).

| File | Bytes | SHA-256 |
|---|---|---|
| cow1.csv | 16274857 | `92cbb5a1691e16397358a1cefd3225c818843f7b6ecdfe97382afc2ea90e46e5` |
| cow2.csv | 14230432 | `4a7808e88939445fdb933928c3234cecab38cd2c2e08fa93832282f8abed83b7` |
| cow3.csv | 14178907 | `ec78f8e4574ac8e506273b3b7d5619fd8796ff0b0ab94900f867dc478d922036` |
| cow4.csv | 11728280 | `3f433b9ebb90aada5ca885898136bcdba2d0861ef9ee7bc53de71cea695c7ad4` |
| cow5.csv | 7104203 | `a4e6df9a5d2a0782397e1b9f298dea5ae8bbb594fee95d04e613dfae72ca9e9c` |
| cow6.csv | 9536358 | `55484465db6ab6ade47ae6862ff0bcaa8c174229bb5ab153d8577e5bbd42c306` |

**Label mappings** (`backend/ml/step2/label_maps/`; native labels are kept in
every window table, so a mapping never changes which windows exist):

| File | SHA-256 | Active | Resting / Inactive | Dropped |
|---|---|---|---|---|
| `active_resting_v1.json` (= M0) | `6d4df278d60ce6200e61c3e2822870e41f36227a609271e25b17d7f637e83fbd` | MOV, ATT, ESC | RES, RUS, GRZ, FES, SLT, DRN, LCK, URI, BMN, REL | BLN, ETC, empty |
| `active_inactive_v1.json` (decided 2026-10-10, superseded) | `b372eeabed38bebaaa5312e16c232d5b21dff9512b134b721a906415de8f83bf` | MOV, ATT, ESC, GRZ, FES, DRN, SLT, LCK | RES, RUS, URI, BMN, REL | BLN, ETC, empty |
| `active_inactive_v2.json` (decided 2026-10-11) | `3f772bb3da23db89d7f19bc420eec892d8bfd59a0113df6355310652fcac9719` | MOV, ATT, ESC, GRZ, DRN, LCK | RES, RUS, URI, REL | BLN, ETC, empty, **BMN, SLT, FES** |

Reasons for v2 (also stored in the map file, field `reasons`, and copied into
each run's `config.json`):
- **SLT (salt licking)** and **FES (feeding in a stancheon)** excluded: pen-only
  behaviours, absent from the extensive-pasture target, and each seen in one or
  two cows only, so not learnable under leave-one-animal-out (0/24 and 1/12
  correct in R5).
- **BMN (being mounted)** excluded: the cow is jolted by the mounting animal and
  it is an oestrus event, neither rest nor activity of the collared cow.
  No effect on Japanese Black (0 windows).
- **DRN (drinking)** kept as Active with grazing: also happens on pasture.

Windows per native label (bin mean, 509 windows; device-matched, 487 windows):
MOV 47/44, RES 285/276, RUS 108/100, GRZ 23/24, SLT 24/24, FES 17/12, DRN 4/4,
LCK 1/1, REL 0/2. ATT, ESC, URI, BMN: 0 windows (too short to fill 15 s).

**Common to all Step 2 runs (R1–R16):** 15 s non-overlapping windows (150 samples at
10 Hz) aligned to each segment start, never across a recording gap (> 300 ms)
or a day; window kept when its most frequent **native** label covers ≥ 80 %;
12 features = mean, std (ddof=0), min, max of X, Y, Z; Random Forest with
`max_depth=20`, `min_samples_leaf=5`, `max_features="sqrt"`,
`class_weight="balanced"` (computed on the training fold only), `n_jobs=-1`,
no hyperparameter tuning. Environment: Python 3.11.9, numpy 2.4.4,
pandas 3.0.2, scipy 1.17.1, scikit-learn 1.8.0.

**Known limits (all runs on this dataset):** one recording day, so no
leave-one-day-out; only 4–17 Active windows per cow, so one cow's Active recall
moves in steps of 6–25 %; 6 cows only (t-interval with 5 degrees of freedom);
one breed, one farm, Japan; sensor ±2 g vs device ±4 g.

---

## Dataset facts — Versluijs

**Versluijs et al.**, free-ranging cattle, virtual-fence collars (protocol
reference [1]; DataverseNO, doi:10.18710/ND4CLL), **CC0 1.0**
(`docs/ml/protocol_step3.md` §2). File `backend/ml/data/versluijs/annotated_acc_data.txt` (exact on-disk
name, lowercase; git-ignored); SHA-256 in `backend/ml/data/versluijs_sha256.txt`;
the loader stops on a mismatch.

From the result files:
- 6,395,193 rows, one per 10 Hz sample; **5,143,854 (80.4 %) carry no label**
  in any of the 8 category columns (`external_datasets_summary_v1/row_accounting.csv`).
- Values already on the 0.016 g grid: the mean x, y, z of every resting kind
  are identical with quantisation on and off
  (`external_datasets_summary_v1/gravity_resting.csv`).
- Missing samples inside windows are frequent: 4,155 valid 2-class windows
  (≥ 142 of 150 samples) but only 643 with all 150
  (`external_datasets_summary_v1/windows_per_class.csv`).
- 216,866 rows where the animal grazes while walking are excluded as
  conflicts, so "moving" is walking without grazing
  (`row_accounting.csv`, `excluded:conflict`; protocol §9).
- 37 animals have at least one window (protocol §2;
  `external_datasets_summary_v1/windows_per_class_per_animal.csv`).

From the inspection of 2026-10-13 (**outputs not archived, [to verify]**):
- 8-bit values: 256 levels per axis, 0.016 g steps, −2.048 to +2.032 g; rows at
  the low / high limit: x 1,410 / 570, y 757 / 30, z 166 / 11,096.
- Periodic dropouts: 41,312 steps of 0.9 s (8 samples missing in one second),
  every 7–28 s.
- 38 collars, 22 dates, 177.6 h of data.

---

## Dataset facts — Morales-Vargas

**Morales-Vargas et al.** (GitHub WASP-lab/db-cow-walking; article
*Front. Vet. Sci.* 2025, doi:10.3389/fvets.2025.1630083, as cited in
`project_master_handoff.md` §22).
**No licence file; permission requested from the authors; results not
publishable until they confirm** (protocol §2). Files under
`backend/ml/data/morales_vargas/` (git-ignored); SHA-256 of every CSV in
`backend/ml/data/morales_vargas_sha256.txt`; the loader stops on a mismatch.

- **One CSV per annotated event**, in four folders: 441 files, 271,351 rows
  (`external_datasets_summary_v1/row_accounting.csv`). The label comes from the
  file name, the time from the `Time` column (not the file name); no time zone,
  relative time only.
- **Only the MPU9250 body-frame acceleration is used** (`MPU9250_AX/AY/AZ`,
  m/s² ÷ 9.80665 → g; `external_datasets_summary_v1/config.json`, `mapping`).
- **Events overlap:** samples shared by several files (same cow and `Time`)
  are kept once, 923 duplicate rows removed; 307 shared samples carrying two
  different labels are kept as unused, so they end a segment (`row_accounting.csv`).
- Valid windows per label, each event file alone → after merging adjacent
  events: Walking 99 → 98, Grazing 504 → 502, Resting 751 → 750, Standing
  235 → 235, Drinking 2 → 2, Trotting 0 → 0
  (`external_datasets_summary_v1/morales_windows_before_after_merge.csv`).
- 10 cows with windows (protocol §2). The files hold annotated events only, so
  the gravity-alignment mean vector per animal-day is computed over event
  samples (protocol Amendment 1, item 9).

---

## M0 — deployed model

- **Name:** `behavior_classifier_v3_staged.pkl` (+ `loao_metrics.json`), loaded
  through `MODEL_15S_PATH` (`backend/app/core/config.py`).
- **Date:** trained 2026-09-01 11:43–11:45 (`backend/ml/train_log_v3_staged.txt`).
- **Commit:** trained on 2026-09-01 with `backend/ml/train_v2.py` from the
  working tree (no commit at training time); script, model and metrics then
  committed unchanged together in `b47bc89` (2026-09-06), unchanged since.
- **Status:** deployed.
- **Data:** Japanese Black, 6 cows, files above (hashes computed 2026-10-10,
  not recorded at training time).
- **Preprocessing:** 25 Hz → 10 Hz by the **mean of the raw samples in each
  100 ms bin** (2–3 samples: a crude boxcar filter, not the device's point
  sampling), label = bin mode; no other filter.
- **Windowing / purity:** common rules above.
- **Label mapping:** `train_v2.BEHAVIOR_MAP`, identical to
  `backend/ml/step2/label_maps/active_resting_v1.json` (checked by a test).
  Active = MOV, ATT, ESC; Resting = everything else, including grazing (GRZ),
  feeding, salt licking, drinking, licking. Windows: Active 47, Resting 462
  (509; all 47 Active windows are MOV).
- **Features / hyperparameters:** common rules above; **100 trees per LOAO fold,
  200 trees for the final model** (so the LOAO figures describe a smaller forest
  than the one deployed).
- **Validation:** LOAO, 6 folds, seed 42.
- **Results (saved in `loao_metrics.json`):** balanced accuracy 0.9386 ± 0.0467
  across cows (95 % t-interval 0.890–0.988), min 0.8777 (cow2); pooled 0.9519;
  pooled Active P/R/F1 0.746/0.936/0.830, Resting 0.993/0.968/0.980; pooled
  confusion matrix [[44, 3], [15, 447]] (rows = true Active, Resting). Macro-F1
  and per-cow per-class figures: see R1.
- **Known limits:** the shared ones above, plus the preprocessing mismatch with
  the device (bin mean vs point sampling, audit M5c) and the 100/200 tree gap.
- **Reproduce:** `cd backend/ml && python -m train_v2` would regenerate it but
  **overwrites the deployed files: do not run.** Use R1 instead.

---

## R1 — reproduction of M0's LOAO

- **Run:** `jb_loao_rf100_binmean_active_resting_repro` · 2026-10-11 00:35 +0900 ·
  commit `66d6802` + uncommitted `backend/ml/step2/` (code SHA-256 per file in
  `config.json`) · **reference**.
- **Data / preprocessing / windowing / features:** as M0 (the new code calls
  `train_v2`'s loader and `downsample_cow`, and its own windowing, which a test
  checks against `train_v2.apply_windowing`).
- **Label mapping:** `active_resting_v1.json` (SHA-256 `6d4df278d60c…`).
  Windows: Active 47, Resting 462 (per cow below).
- **Hyperparameters:** M0's, **100 trees**. **Validation:** LOAO, seed 42.
- **Reproduction check** (`reference_check.json`): the six fold balanced
  accuracies, n_train/n_test, pooled balanced accuracy, mean, std and pooled
  confusion matrix are **all equal** to `loao_metrics.json`. SHA-256 of M0's
  two files identical before and after the run.
- **Re-verified again after the predictions / matched-window changes**: run
  `jb_loao_rf100_binmean_active_resting_repro_after_pred`, 2026-10-11 01:28
  +0900, all checks equal.
- **Re-verified after Step C** (the run path changed): run
  `jb_loao_rf100_binmean_active_resting_repro_after_c`, 2026-10-11 01:03 +0900,
  same command, all checks equal again. R4 and R5 were also re-run with the
  Step C code (outside `results/`): identical `per_fold.csv` and
  `window_counts.csv`.

| Cow | Windows (Act/Rest) | Balanced acc. | Macro-F1 | Active recall | Resting recall | Confusion¹ |
|---|---|---|---|---|---|---|
| cow1 | 5 / 96 | 0.995 | 0.952 | 1.000 | 0.990 | [[5, 0], [1, 95]] |
| cow2 | 5 / 157 | 0.878 | 0.737 | 0.800 | 0.955 | [[4, 1], [7, 150]] |
| cow3 | 8 / 82 | 0.938 | 0.964 | 0.875 | 1.000 | [[7, 1], [0, 82]] |
| cow4 | 17 / 52 | 0.990 | 0.981 | 1.000 | 0.981 | [[17, 0], [1, 51]] |
| cow5 | 4 / 26 | 0.904 | 0.755 | 1.000 | 0.808 | [[4, 0], [5, 21]] |
| cow6 | 8 / 49 | 0.927 | 0.927 | 0.875 | 0.980 | [[7, 1], [1, 48]] |

¹ Rows = true class (Active, Resting), columns = predicted (Active, Resting).

Across cows (mean ± std, min): balanced accuracy 0.939 ± 0.047 (0.878);
macro-F1 0.886 ± 0.110 (0.737); Active precision 0.743 ± 0.270 (0.364),
recall 0.925 ± 0.087 (0.800), F1 0.801 ± 0.194 (0.500); Resting precision
0.993 ± 0.008 (0.980), recall 0.952 ± 0.072 (0.808), F1 0.971 ± 0.039 (0.894).
Pooled: balanced accuracy 0.952, macro-F1 0.905.

- **Reading:** Active precision is the weak point (false Active on cow2 and
  cow5 weigh heavily when a cow has 4–5 true Active windows).
- **Reproduce:**
  `venv/Scripts/python.exe -m ml.step2.run --name <new_name> --trees 100 --seeds 42 --compare-reference ml/models/loao_metrics.json`
- **Results folder:** `backend/ml/results/jb_loao_rf100_binmean_active_resting_repro/`.

---

## R2 — LOAO baseline with 200 trees

- **Run:** `jb_loao_rf200_binmean_active_resting_v1` · 2026-10-11 00:38 +0900 ·
  commit `66d6802` + uncommitted `backend/ml/step2/` · **experimental**.
- **Data / preprocessing / windowing / features / mapping:** as R1
  (Active 47, Resting 462).
- **Hyperparameters:** M0's with **200 trees in every fold**, the same forest
  size as the deployed model. **Validation:** LOAO; seeds 42 (headline), 43, 44, 45, 46.

| Cow | Balanced acc. | Macro-F1 | Active recall | Resting recall | Confusion (rows true, cols predicted) |
|---|---|---|---|---|---|
| cow1 | 0.995 | 0.952 | 1.000 | 0.990 | [[5, 0], [1, 95]] |
| cow2 | 0.878 | 0.737 | 0.800 | 0.955 | [[4, 1], [7, 150]] |
| cow3 | 0.938 | 0.964 | 0.875 | 1.000 | [[7, 1], [0, 82]] |
| cow4 | 0.990 | 0.981 | 1.000 | 0.981 | [[17, 0], [1, 51]] |
| cow5 | 0.904 | 0.755 | 1.000 | 0.808 | [[4, 0], [5, 21]] |
| cow6 | 0.938 | 0.962 | 0.875 | 1.000 | [[7, 1], [0, 49]] |

Across cows: balanced accuracy 0.940 ± 0.046 (0.878); macro-F1 0.892 ± 0.113
(0.737); Active precision 0.764 ± 0.287 (0.364), recall 0.925 ± 0.087 (0.800),
F1 0.810 ± 0.200 (0.500); Resting precision 0.994 ± 0.008 (0.980), recall
0.956 ± 0.074 (0.808), F1 0.973 ± 0.039 (0.894). Pooled: balanced accuracy
0.953, macro-F1 0.910, confusion [[44, 3], [14, 448]].

**Seed spread (5 seeds):** mean balanced accuracy across cows 0.940 ± 0.001
(0.939–0.941); mean macro-F1 0.894 ± 0.004 (0.889–0.900); pooled balanced
accuracy 0.953 ± 0.001 (0.952–0.954).

- **Compared with M0:** +0.002 mean balanced accuracy; only cow6 changes (one
  fewer false Active). The difference is smaller than the seed spread of
  macro-F1 and far smaller than the spread between cows (std 0.046): **200
  trees in LOAO changes nothing meaningful**; it removes the 100/200 mismatch,
  so R2 is the baseline for later runs with this mapping.
- **Reproduce:**
  `venv/Scripts/python.exe -m ml.step2.run --name <new_name> --trees 200 --seeds 42 43 44 45 46`
- **Results folder:** `backend/ml/results/jb_loao_rf200_binmean_active_resting_v1/`.

---

## Device-matched preprocessing (used by R4–R11)

`--preprocess device_lp_point` (`backend/ml/step2/preprocess.py`): an
approximation of what the M5 records since the 2026-10-05 firmware.

1. Per cow, split at raw gaps > 300 ms (M0's rule).
2. **Low-pass, causal**, Butterworth designed at 25 Hz with scipy (bilinear,
   pre-warped: −3 dB exactly at the cutoff), started in steady state at each
   block's first sample. **This is an approximation: the exact MPU6886 filter
   shape is not known.** It only matches the documented 3 dB bandwidth (5.1 Hz
   for `A_DLPF_CFG=6`, [to verify] against the datasheet). Main choice = **1st
   order**, because the documented noise bandwidth / 3 dB ratio (7.8 / 5.1 =
   1.53) is close to a 1st-order filter (π/2 = 1.57) and not to a 2nd-order
   Butterworth (1.11). The chip filters a ~1 kHz signal; content above 12.5 Hz
   is not in the dataset and cannot be reproduced.
3. **Point sampling**: one reading per 100 ms tick, the nearest raw sample
   (its value and native label), no averaging, because the device reads one
   value per tick.
4. A tick with no raw sample within 20 ms ends the block, because the firmware
   drops a window when a sample is > 20 ms late. The dataset has 588 raw gaps
   of ~73 ms (one missing sample); this rule splits blocks there, and window
   boundaries (aligned to block starts) move with them: these runs keep
   **487 windows instead of 509**.

**Not used:** any device data. The future own-device test must use only data
from one side of **2026-10-05 14:29:00 UTC = 23:29:00 JST** (unfiltered before,
filtered after), compared on each window's start (packet time = window end,
so start = end − 15 s). Evidence (owner's SQL on `livestock_dev`): last
unfiltered window ended 2026-10-04 22:07:52 JST (received 22:07:57); first
filtered window ended 2026-10-05 23:30:08 JST (received 23:30:16), so it
started about 23:29:53 JST; no device data in between (gap > 25 h). A boundary
at 23:30:00 JST would fall inside that first filtered window.

**Firmware clip to the training range (code change 2026-12-09).** From this
change on, `m5stack/b4_protocol.py` (`Window.add`) clips each accepted axis
value to [−2.048, 2.032] g (`CLIP_MIN_G`, `CLIP_MAX_G`) before the running
statistics, like the offline harmonisation of the training data
(`docs/ml/protocol_step3.md:29`); no rounding to 0.016 g. The ±4 g rejection is
unchanged. Per-axis mean, std, min, max and MSA are computed on the clipped
values. **Collar data recorded before this firmware is flashed are unclipped**
(this includes the endurance windows of 2026-10-06). The device boundary is the
first window after flashing; its time is not recorded yet [to verify at flash
time]. Device data from both sides must not be mixed without saying so.

---

## R3 — `active_inactive_v1`, M0 preprocessing (baseline for this mapping)

- **Run:** `jb_loao_rf200_binmean_active_inactive_v1` · 2026-10-11 00:45 +0900 ·
  commit `66d6802` + uncommitted `backend/ml/step2/` · **experimental**.
- **Preprocessing / windowing:** as R2 (same 509 windows). **Mapping:**
  `active_inactive_v1.json`: Active 116, Inactive 393.
- **Hyperparameters:** M0's, 200 trees. **Validation:** LOAO, seeds 42–46.

| Cow | Windows (Act/Inact) | Balanced acc. | Macro-F1 | Active recall | Inactive recall | Confusion (rows true, cols predicted) |
|---|---|---|---|---|---|---|
| cow1 | 26 / 75 | 0.782 | 0.820 | 0.577 | 0.987 | [[15, 11], [1, 74]] |
| cow2 | 5 / 157 | 0.968 | 0.734 | 1.000 | 0.936 | [[5, 0], [10, 147]] |
| cow3 | 35 / 55 | 0.643 | 0.630 | 0.286 | 1.000 | [[10, 25], [0, 55]] |
| cow4 | 20 / 49 | 0.980 | 0.966 | 1.000 | 0.959 | [[20, 0], [2, 47]] |
| cow5 | 8 / 22 | 0.824 | 0.775 | 0.875 | 0.773 | [[7, 1], [5, 17]] |
| cow6 | 22 / 35 | 0.949 | 0.945 | 0.955 | 0.943 | [[21, 1], [2, 33]] |

Across cows: balanced accuracy 0.857 ± 0.133 (0.643); macro-F1 0.811 ± 0.128
(0.630); Active precision 0.779 ± 0.263 (0.333), recall 0.782 ± 0.290 (0.286),
F1 0.707 ± 0.211 (0.444); Inactive precision 0.912 ± 0.120 (0.688), recall
0.933 ± 0.082 (0.773), F1 0.915 ± 0.068 (0.815). Pooled: balanced accuracy
0.811, macro-F1 0.828, confusion [[78, 38], [20, 373]]. Seed spread: mean
balanced accuracy 0.854 ± 0.004 (0.850–0.859), macro-F1 0.806 ± 0.007.

- **Reading:** lower than with `active_resting_v1` because the new Active class
  includes behaviours seen in one or two cows only: salt licking (SLT, cow3
  only) and feeding in the stancheon (FES, cow1 and cow5). In LOAO the held-out
  cow's SLT/FES windows were never seen in training and are predicted
  Inactive (cow3, cow1). Grazing, seen in 5 cows, is recognised well (see R5).
- **Reproduce:**
  `venv/Scripts/python.exe -m ml.step2.run --name <new_name> --label-map active_inactive_v1 --trees 200 --seeds 42 43 44 45 46`
- **Results folder:** `backend/ml/results/jb_loao_rf200_binmean_active_inactive_v1/`.

---

## R4 — device-matched preprocessing, `active_resting_v1`

- **Run:** `jb_loao_rf200_lp1c5p1_active_resting_v1` · 2026-10-11 00:48 +0900 ·
  commit `66d6802` + uncommitted `backend/ml/step2/` · **experimental**.
- **Preprocessing:** device-matched, 1st-order low-pass at 5.1 Hz, point
  sampling (section above). 487 windows. **Mapping:** `active_resting_v1`:
  Active 44, Resting 443.
- **Hyperparameters:** M0's, 200 trees. **Validation:** LOAO, seeds 42–46.

| Cow | Windows (Act/Rest) | Balanced acc. | Macro-F1 | Active recall | Resting recall | Confusion (rows true, cols predicted) |
|---|---|---|---|---|---|---|
| cow1 | 6 / 88 | 1.000 | 1.000 | 1.000 | 1.000 | [[6, 0], [0, 88]] |
| cow2 | 3 / 152 | 0.980 | 0.740 | 1.000 | 0.961 | [[3, 0], [6, 146]] |
| cow3 | 5 / 76 | 0.900 | 0.941 | 0.800 | 1.000 | [[4, 1], [0, 76]] |
| cow4 | 20 / 53 | 0.875 | 0.906 | 0.750 | 1.000 | [[15, 5], [0, 53]] |
| cow5 | 2 / 26 | 0.923 | 0.708 | 1.000 | 0.846 | [[2, 0], [4, 22]] |
| cow6 | 8 / 48 | 0.990 | 0.965 | 1.000 | 0.979 | [[8, 0], [1, 47]] |

Across cows: balanced accuracy 0.945 ± 0.052 (0.875); macro-F1 0.877 ± 0.123
(0.708); Active precision 0.759 ± 0.333 (0.333), recall 0.925 ± 0.117 (0.750),
F1 0.781 ± 0.223 (0.500); Resting precision 0.983 ± 0.035 (0.914), recall
0.964 ± 0.060 (0.846), F1 0.972 ± 0.032 (0.917). Pooled: balanced accuracy
0.919, macro-F1 0.899, confusion [[38, 6], [11, 432]]. Seed spread: mean
balanced accuracy 0.947 ± 0.002 (0.945–0.951), macro-F1 0.882 ± 0.003.

- **Compared with R2 (same mapping, M0 preprocessing):** mean balanced accuracy
  +0.005, macro-F1 −0.015, pooled balanced accuracy −0.034 (5 of cow4's 20
  Active windows missed). All differences are within the spread between cows
  (std ≈ 0.05), and the window sets differ (487 vs 509). **On this dataset,
  device-matched preprocessing neither clearly helps nor clearly hurts.** That
  is expected: LOAO on Ito data cannot measure its purpose, which is to make
  training features look like the device's. Only the own-device test (level 3)
  can measure that. Per-class explanation of the opposite moves of the mean
  and pooled values, and the matched-window check: sections at the end.
- **Reproduce:**
  `venv/Scripts/python.exe -m ml.step2.run --name <new_name> --preprocess device_lp_point --lp-order 1 --lp-cutoff-hz 5.1 --trees 200 --seeds 42 43 44 45 46`
- **Results folder:** `backend/ml/results/jb_loao_rf200_lp1c5p1_active_resting_v1/`.

---

## R5 — device-matched preprocessing, `active_inactive_v1`

- **Run:** `jb_loao_rf200_lp1c5p1_active_inactive_v1` · 2026-10-11 00:49 +0900 ·
  commit `66d6802` + uncommitted `backend/ml/step2/` · **experimental**.
- **Preprocessing:** as R4 (487 windows). **Mapping:** `active_inactive_v1`:
  Active 109, Inactive 378.
- **Hyperparameters:** M0's, 200 trees. **Validation:** LOAO, seeds 42–46.

| Cow | Windows (Act/Inact) | Balanced acc. | Macro-F1 | Active recall | Inactive recall | Confusion (rows true, cols predicted) |
|---|---|---|---|---|---|---|
| cow1 | 22 / 72 | 0.773 | 0.820 | 0.545 | 1.000 | [[12, 10], [0, 72]] |
| cow2 | 5 / 150 | 0.957 | 0.695 | 1.000 | 0.913 | [[5, 0], [13, 137]] |
| cow3 | 32 / 49 | 0.609 | 0.578 | 0.219 | 1.000 | [[7, 25], [0, 49]] |
| cow4 | 23 / 50 | 0.980 | 0.969 | 1.000 | 0.960 | [[23, 0], [2, 48]] |
| cow5 | 6 / 22 | 0.720 | 0.681 | 0.667 | 0.773 | [[4, 2], [5, 17]] |
| cow6 | 21 / 35 | 0.971 | 0.963 | 1.000 | 0.943 | [[21, 0], [2, 33]] |

Across cows: balanced accuracy 0.835 ± 0.157 (0.609); macro-F1 0.784 ± 0.160
(0.578); Active precision 0.759 ± 0.315 (0.278), recall 0.738 ± 0.322 (0.219),
F1 0.658 ± 0.259 (0.359); Inactive precision 0.906 ± 0.132 (0.662), recall
0.931 ± 0.085 (0.773), F1 0.911 ± 0.078 (0.797). Pooled: balanced accuracy
0.801, macro-F1 0.816, confusion [[72, 37], [22, 356]]. Seed spread: mean
balanced accuracy 0.834 ± 0.001 (0.833–0.835), macro-F1 0.784 ± 0.001.

**Correct / windows per native label, seed 42** (diagnosis run outside the
pipeline, same code and settings; not saved as a results folder):

| Class | Native | cow1 | cow2 | cow3 | cow4 | cow5 | cow6 |
|---|---|---|---|---|---|---|---|
| Active | MOV | 6/6 | 3/3 | 4/5 | 20/20 | 2/2 | 8/8 |
| Active | GRZ | 4/4 | 2/2 | — | 3/3 | 2/2 | 13/13 |
| Active | SLT | — | — | **0/24** | — | — | — |
| Active | FES | **1/10** | — | — | — | **0/2** | — |
| Active | DRN | 1/2 | — | 2/2 | — | — | — |
| Active | LCK | — | — | 1/1 | — | — | — |
| Inactive | RES | 70/70 | 78/91 | 32/32 | 26/26 | 17/22 | 33/35 |
| Inactive | RUS | 2/2 | 58/58 | 17/17 | 21/23 | — | — |
| Inactive | REL | — | 1/1 | — | 1/1 | — | — |

- **Reading:** grazing is recognised in every cow that grazes (24/24); the
  Active errors are salt licking and stancheon feeding, each present in one or
  two cows (and pen-specific, unlikely on pasture). Compared with R3: −0.022
  mean balanced accuracy, within the spread between cows (std ≈ 0.14).
- **Reproduce:**
  `venv/Scripts/python.exe -m ml.step2.run --name <new_name> --label-map active_inactive_v1 --preprocess device_lp_point --lp-order 1 --lp-cutoff-hz 5.1 --trees 200 --seeds 42 43 44 45 46`
- **Results folder:** `backend/ml/results/jb_loao_rf200_lp1c5p1_active_inactive_v1/`.

---

## R6–R11 — filter sensitivity (the filter shape is unknown)

Same as R4 (`active_resting_v1`) or R5 (`active_inactive_v1`) except the
filter; all 2026-10-11 00:50–00:54 +0900, commit `66d6802` + uncommitted
`backend/ml/step2/`, **experimental**, 487 windows, 200 trees, LOAO, seeds 42–46.
R4 and R5 are repeated in the table for comparison.

| ID | Run (results folder under `backend/ml/results/`) | Mapping | Filter | Balanced acc. across cows | Macro-F1 across cows | Active recall across cows | Pooled BA | Seed range of mean BA |
|---|---|---|---|---|---|---|---|---|
| R4 | `jb_loao_rf200_lp1c5p1_active_resting_v1` | active_resting_v1 | 1st order 5.1 Hz | 0.945 ± 0.052 (0.875) | 0.877 ± 0.123 (0.708) | 0.925 ± 0.117 (0.750) | 0.919 | 0.945–0.951 |
| R6 | `jb_loao_rf200_lp2c5p1_active_resting_v1` | active_resting_v1 | 2nd order 5.1 Hz | 0.942 ± 0.050 (0.875) | 0.868 ± 0.123 (0.708) | 0.925 ± 0.117 (0.750) | 0.917 | 0.942–0.958 |
| R7 | `jb_loao_rf200_lp1c4p0_active_resting_v1` | active_resting_v1 | 1st order 4.0 Hz | 0.951 ± 0.048 (0.900) | 0.886 ± 0.129 (0.708) | 0.933 ± 0.103 (0.800) | 0.932 | 0.938–0.951 |
| R8 | `jb_loao_rf200_lp1c6p0_active_resting_v1` | active_resting_v1 | 1st order 6.0 Hz | 0.946 ± 0.054 (0.875) | 0.883 ± 0.128 (0.708) | 0.925 ± 0.117 (0.750) | 0.921 | 0.946–0.946 |
| R5 | `jb_loao_rf200_lp1c5p1_active_inactive_v1` | active_inactive_v1 | 1st order 5.1 Hz | 0.835 ± 0.157 (0.609) | 0.784 ± 0.160 (0.578) | 0.738 ± 0.322 (0.219) | 0.801 | 0.833–0.835 |
| R9 | `jb_loao_rf200_lp2c5p1_active_inactive_v1` | active_inactive_v1 | 2nd order 5.1 Hz | 0.837 ± 0.159 (0.609) | 0.787 ± 0.165 (0.578) | 0.738 ± 0.322 (0.219) | 0.802 | 0.832–0.837 |
| R10 | `jb_loao_rf200_lp1c4p0_active_inactive_v1` | active_inactive_v1 | 1st order 4.0 Hz | 0.832 ± 0.153 (0.609) | 0.784 ± 0.155 (0.578) | 0.731 ± 0.315 (0.219) | 0.798 | 0.832–0.835 |
| R11 | `jb_loao_rf200_lp1c6p0_active_inactive_v1` | active_inactive_v1 | 1st order 6.0 Hz | 0.832 ± 0.161 (0.594) | 0.780 ± 0.167 (0.553) | 0.733 ± 0.332 (0.188) | 0.797 | 0.832–0.837 |

- **Reading:** within each mapping, mean balanced accuracy moves by at most
  0.009 across filter order (1 vs 2) and cutoff (4–6 Hz), about the size of the
  seed spread. **Results do not depend on the exact filter shape**, so the
  1st-order approximation is not a weak point of the method.
- **Reproduce** (one command each; replace order, cutoff and mapping):
  `venv/Scripts/python.exe -m ml.step2.run --name <new_name> --label-map <map> --preprocess device_lp_point --lp-order <1|2> --lp-cutoff-hz <4.0|5.1|6.0> --trees 200 --seeds 42 43 44 45 46`

---

## Validation schemes and datasets (Step C)

`--scheme` chooses what one fold holds out; `--datasets` chooses the data
(`backend/ml/step2/datasets.py`, `DATASETS`).

| Scheme | One fold holds out | Training | Status on Japanese Black |
|---|---|---|---|
| `loao` (default) | one animal (`dataset/animal_id`) | every other animal of the loaded datasets | used by R1–R11 |
| `loday` | one recording day of one dataset (`dataset/day`) | all other days; the same animals may appear in training (day-to-day drift, not new animals) | **not applicable**: one recording day; the runner refuses before writing anything |
| `lodo` | one whole dataset | the other datasets | needs a second real dataset (none added yet) |

- **Datasets:** `japanese_black` (real) and `synthetic_a` / `synthetic_b`
  (generated, 25 Hz, 3 animals × 2 days, labels WALK / GRAZE / REST /
  unlabelled; `synthetic_b` has x/y swapped to mimic another collar mounting).
  The synthetic datasets only check the pipeline (tests); **their numbers are
  never results** and have no card here.
- **Adding a real dataset** = a loader returning the canonical table
  (dataset, animal_id, day, t_ms, ax, ay, az, label_native), a `DatasetSpec`
  (native rate, time zone), a section in each label map that should cover it,
  then its own card here.
- **Own-device data** (later): `datasets.filter_regime()` refuses any set that
  spans 2026-10-05 14:29:00 UTC (23:29:00 JST), compared on window starts, and
  says which filter regime the data belongs to (tested with the real first
  filtered window, start ≈ 23:29:53 JST → filtered).
- **Example commands** (from `backend/`):
  `venv/Scripts/python.exe -m ml.step2.run --name <new_name> --datasets japanese_black <second_dataset> --scheme lodo --label-map <map>`
  · `--scheme loday` on Japanese Black stops with "leave-one-day-out not
  applicable: japanese_black has a single recording day".

---

## R12 — `active_inactive_v2`, M0 preprocessing (baseline for this mapping)

- **Run:** `jb_loao_rf200_binmean_active_inactive_v2` · 2026-10-11 01:28 +0900 ·
  commit `66d6802` + uncommitted `backend/ml/step2/` · **experimental**.
- **Preprocessing / windowing:** as R2 (509 windows with a mapped label under
  v1; 41 SLT/FES windows now excluded). **Mapping:** `active_inactive_v2`
  (SHA-256 `3f772bb3…`): Active 75 (MOV 47, GRZ 23, DRN 4, LCK 1), Inactive 393
  (RES 285, RUS 108).
- **Hyperparameters:** M0's, 200 trees. **Validation:** LOAO, seeds 42–46.

| Cow | Windows (Act/Inact) | Balanced acc. | Macro-F1 | Active recall | Inactive recall | Confusion (rows true, cols predicted) |
|---|---|---|---|---|---|---|
| cow1 | 11 / 75 | 0.955 | 0.973 | 0.909 | 1.000 | [[10, 1], [0, 75]] |
| cow2 | 5 / 157 | 0.975 | 0.765 | 1.000 | 0.949 | [[5, 0], [8, 149]] |
| cow3 | 11 / 55 | 0.864 | 0.908 | 0.727 | 1.000 | [[8, 3], [0, 55]] |
| cow4 | 20 / 49 | 0.990 | 0.983 | 1.000 | 0.980 | [[20, 0], [1, 48]] |
| cow5 | 6 / 22 | 0.886 | 0.789 | 1.000 | 0.773 | [[6, 0], [5, 17]] |
| cow6 | 22 / 35 | 1.000 | 1.000 | 1.000 | 1.000 | [[22, 0], [0, 35]] |

Across cows: balanced accuracy 0.945 ± 0.057 (0.864); macro-F1 0.903 ± 0.103
(0.765); Active precision 0.814 ± 0.275 (0.385), recall 0.939 ± 0.110 (0.727),
F1 0.839 ± 0.176 (0.556); Inactive precision 0.989 ± 0.021 (0.948), recall
0.950 ± 0.089 (0.773), F1 0.967 ± 0.048 (0.872). Pooled: balanced accuracy
0.956, macro-F1 0.932, confusion [[71, 4], [14, 379]]. Seed spread: mean
balanced accuracy 0.944 ± 0.001 (0.943–0.945), macro-F1 0.900 ± 0.002.

**Per native label (seed 42), correct / windows:**

| Class | Native | Total | cow1 | cow2 | cow3 | cow4 | cow5 | cow6 |
|---|---|---|---|---|---|---|---|---|
| Active | MOV | 46/47 | 5/5 | 5/5 | 7/8 | 17/17 | 4/4 | 8/8 |
| Active | GRZ | 23/23 | 4/4 | — | — | 3/3 | 2/2 | 14/14 |
| Active | DRN | **1/4** | 1/2 | — | 0/2 | — | — | — |
| Active | LCK | 1/1 | — | — | 1/1 | — | — | — |
| Inactive | RES | 272/285 | 73/73 | 88/96 | 34/34 | 25/25 | 17/22 | 35/35 |
| Inactive | RUS | 107/108 | 2/2 | 61/61 | 21/21 | 23/24 | — | — |

- **Reading:** with the pen-only behaviours removed, the Active class is
  recognised in every cow (moving 46/47, grazing 23/23). Remaining errors:
  drinking (1/4, only cow1 and cow3, 2 windows each) and false Active on
  standing rest of cow2 and cow5 (RES 88/96, 17/22). Not comparable with
  R2/M0 (different classes, 41 fewer windows).
- **Reproduce:**
  `venv/Scripts/python.exe -m ml.step2.run --name <new_name> --label-map active_inactive_v2 --trees 200 --seeds 42 43 44 45 46`
- **Results folder:** `backend/ml/results/jb_loao_rf200_binmean_active_inactive_v2/`.

---

## R13 — `active_inactive_v2`, device-matched preprocessing

- **Run:** `jb_loao_rf200_lp1c5p1_active_inactive_v2` · 2026-10-11 01:31 +0900 ·
  commit `66d6802` + uncommitted `backend/ml/step2/` · **experimental**.
- **Preprocessing:** device-matched, 1st order 5.1 Hz, point sampling (451
  windows). **Mapping:** `active_inactive_v2`: Active 73 (MOV 44, GRZ 24, DRN 4,
  LCK 1), Inactive 378 (RES 276, RUS 100, REL 2).
- **Hyperparameters:** M0's, 200 trees. **Validation:** LOAO, seeds 42–46.

| Cow | Windows (Act/Inact) | Balanced acc. | Macro-F1 | Active recall | Inactive recall | Confusion (rows true, cols predicted) |
|---|---|---|---|---|---|---|
| cow1 | 12 / 72 | 0.958 | 0.975 | 0.917 | 1.000 | [[11, 1], [0, 72]] |
| cow2 | 5 / 150 | 0.970 | 0.748 | 1.000 | 0.940 | [[5, 0], [9, 141]] |
| cow3 | 8 / 49 | 0.812 | 0.870 | 0.625 | 1.000 | [[5, 3], [0, 49]] |
| cow4 | 23 / 50 | 0.980 | 0.969 | 1.000 | 0.960 | [[23, 0], [2, 48]] |
| cow5 | 4 / 22 | 0.886 | 0.744 | 1.000 | 0.773 | [[4, 0], [5, 17]] |
| cow6 | 21 / 35 | 1.000 | 1.000 | 1.000 | 1.000 | [[21, 0], [0, 35]] |

Across cows: balanced accuracy 0.935 ± 0.071 (0.812); macro-F1 0.884 ± 0.116
(0.744); Active precision 0.787 ± 0.302 (0.357), recall 0.924 ± 0.150 (0.625),
F1 0.804 ± 0.200 (0.526); Inactive precision 0.988 ± 0.023 (0.942), recall
0.945 ± 0.088 (0.773), F1 0.964 ± 0.047 (0.872). Pooled: balanced accuracy
0.951, macro-F1 0.923, confusion [[69, 4], [16, 362]]. Seed spread: mean
balanced accuracy 0.934 ± 0.001 (0.932–0.935), macro-F1 0.883 ± 0.002.

**Per native label (seed 42), correct / windows:**

| Class | Native | Total | cow1 | cow2 | cow3 | cow4 | cow5 | cow6 |
|---|---|---|---|---|---|---|---|---|
| Active | MOV | 43/44 | 6/6 | 3/3 | 4/5 | 20/20 | 2/2 | 8/8 |
| Active | GRZ | 24/24 | 4/4 | 2/2 | — | 3/3 | 2/2 | 13/13 |
| Active | DRN | **1/4** | 1/2 | — | 0/2 | — | — | — |
| Active | LCK | 1/1 | — | — | 1/1 | — | — | — |
| Inactive | RES | 262/276 | 70/70 | 82/91 | 32/32 | 26/26 | 17/22 | 35/35 |
| Inactive | RUS | 98/100 | 2/2 | 58/58 | 17/17 | 21/23 | — | — |
| Inactive | REL | 2/2 | — | 1/1 | — | 1/1 | — | — |

- **Compared with R12:** −0.010 mean balanced accuracy, −0.005 pooled. The
  matched comparison C2 below shows this is **not** the preprocessing: on the
  same windows the two preprocessings differ by 0.0004 (mean over 5 seeds).
  The difference comes from the window sets, mainly cow3 (8 Active windows
  here vs 11 in R12, with the same 3 misses, so its Active recall falls
  0.727 → 0.625).
- **Reproduce:**
  `venv/Scripts/python.exe -m ml.step2.run --name <new_name> --label-map active_inactive_v2 --preprocess device_lp_point --lp-order 1 --lp-cutoff-hz 5.1 --trees 200 --seeds 42 43 44 45 46`
- **Results folder:** `backend/ml/results/jb_loao_rf200_lp1c5p1_active_inactive_v2/`.

---

## Matched-window comparison (R14, R15, R16, C1, C2)

**Why:** device-matched runs keep different windows from M0's (487 vs 509),
so R2 vs R4 mixed two effects. A matched comparison keeps **the same windows,
labels and folds** and changes only the preprocessing.

**How** (`--preprocess binmean_matched`, `backend/ml/step2/preprocess.py`):
- Windows = the device-matched plan (blocks, 100 ms ticks, point-sampled
  labels, purity). The plan does not depend on the filter.
- Arm "device" = the device-matched features (low-pass + point samples).
- Arm "bin mean" = M0's transform on the same windows: bin k = mean of the
  raw, unfiltered samples within ±50 ms of tick k. Bins are centred on the
  ticks so both arms describe the same instants (M0's own bins start on
  100 ms clock boundaries instead; a < 100 ms phase shift, irrelevant to 15 s
  statistics). The device plan guarantees a raw sample within 20 ms of every
  tick, so no bin is empty.
- `python -m ml.step2.compare --a <bin mean run> --b <device run>` refuses
  unless both runs have identical windows, labels, held-out cows, label map,
  scheme, seeds and data files. It reports, per cow and class, how many
  windows each arm gets right and how many only one arm gets right.
  Window-level counts are descriptive only (windows of one cow are not
  independent), so no p-value is given.

**Runs** (all 2026-10-11, commit `66d6802` + uncommitted `backend/ml/step2/`,
200 trees, LOAO, seeds 42–46, **experimental**):

| ID | Run (results folder under `backend/ml/results/`) | Mapping | Preprocessing |
|---|---|---|---|
| R14 | `jb_loao_rf200_binmatched_active_inactive_v2` | active_inactive_v2 | bin mean on R13's windows |
| R15 | `jb_loao_rf200_binmatched_active_resting_v1` | active_resting_v1 | bin mean on R4's windows |
| R16 | `jb_loao_rf200_lp1c5p1_active_resting_v1_pred` | active_resting_v1 | device-matched: R4 re-run with predictions (`per_fold.csv` byte-identical to R4) |
| C1 | `cmp_matched_active_resting_v1` | active_resting_v1 | compare a = R15, b = R16 |
| C2 | `cmp_matched_active_inactive_v2` | active_inactive_v2 | compare a = R14, b = R13 |

**Results, same windows (Δ = device − bin mean):**

| Comparison | Windows | Mean BA across cows (bin mean → device) | Δ per seed (42, 43, 44, 45, 46) | Pooled BA | Windows where the arms differ (seed 42) |
|---|---|---|---|---|---|
| C1 `active_resting_v1` | 487 | 0.933 → 0.945 | +0.0122, +0.0094, +0.0028, +0.0035, +0.0104 | 0.912 → 0.919 | cow6 Resting: 7 right only with device; cow4 Active: 1 each way |
| C2 `active_inactive_v2` | 451 | 0.933 → 0.935 | +0.0018, 0, 0, 0, 0 | 0.951 → 0.951 | cow6 Inactive: 1 right only with device; cow2 Inactive: 1 only with bin mean |

- **C1 detail:** the 7 cow6 windows are **grazing**, which `active_resting_v1`
  calls Resting: 5/13 correct with bin-mean features, 12/13 with device
  features. Every other native label has the same count in both arms (moving
  38/44, standing rest 267/276, rumination 100/100, salt licking 24/24, …).
- **C2:** with grazing in Active, the two preprocessings give the same
  predictions on all but 2 of 451 windows.
- **Conclusion:** on Japanese Black, **the preprocessing itself changes almost
  nothing**. Its only visible effect is on grazing windows under the old
  mapping, where grazing sits at the Active/Resting boundary. The earlier
  differences between bin-mean and device-matched runs (R2 vs R4, R12 vs R13)
  come mostly from the different window sets. As before, the real benefit of
  device-matched preprocessing (training features that look like the device's)
  can only be measured on device data.
- **Reproduce:**
  `venv/Scripts/python.exe -m ml.step2.run --name <new_name> --label-map <map> --preprocess binmean_matched --trees 200 --seeds 42 43 44 45 46`,
  the matching device run (`--preprocess device_lp_point --lp-order 1 --lp-cutoff-hz 5.1`), then
  `venv/Scripts/python.exe -m ml.step2.compare --name <new_name> --a <bin mean run> --b <device run>`.

---

## Why mean BA across cows rises while pooled BA falls (R2 → R4)

With two classes, balanced accuracy = (Active recall + Resting recall) / 2,
both for one cow and for the pooled predictions. So each view splits exactly
into its two class recalls:

| | Active recall | Resting recall | Balanced accuracy |
|---|---|---|---|
| R2, mean across cows | 0.925 | 0.956 | 0.940 |
| R4, mean across cows | 0.925 (=) | 0.964 (+0.008) | 0.945 (+0.005) |
| R2, pooled | 44/47 = 0.936 | 448/462 = 0.970 | 0.953 |
| R4, pooled | 38/44 = 0.864 (−0.072) | 432/443 = 0.975 (+0.005) | 0.919 (−0.034) |

- **Resting** improves slightly in both views (false Active 14 → 11; cow5
  0.808 → 0.846, cow4 0.981 → 1.000, cow1 0.990 → 1.000). That is the whole
  +0.005 of the mean across cows.
- **Active** decides the pooled drop. The two views weigh the misses
  differently:
  - R2 misses 3 Active windows, one each in cow2 (1/5), cow3 (1/8) and cow6
    (1/8). Each is a large drop for that cow's recall but only 3/47 pooled.
  - R4 misses 6, of which **5 in cow4** (15/20). Cow4 holds 20 of the 44
    Active windows (45 %), so pooled Active recall falls by 0.072, while in the
    mean across cows cow4 weighs 1/6 (−0.042) and is offset by cow2 and cow6
    reaching 1.000 (+0.033, +0.021) and cow3 falling (−0.013): net 0.
- **Cause of the cow4 misses:** not the filter. On the same windows (C1), cow4
  gets 15/20 with **both** preprocessings. They come from R4's window set
  (cow4 has 20 MOV windows there vs 17 in R2) combined with the `active_resting_v1`
  definition: under `active_inactive_v2` the same 20 cow4 MOV windows are all
  recognised (R13). A plausible reason, not tested: when grazing counts as
  Active, the Active class covers slower movements too.
- **Which number to report:** the mean across cows weighs every animal the
  same and is the LOAO headline; the pooled value weighs animals by their
  number of Active windows, here dominated by cow4. Report both, with the
  per-cow table.

---

## Step B — shared pipeline for the three datasets (2026-10-23)

**Commits:** `91fb8d8` (Versluijs and Morales-Vargas loaders, shared
windowing, harmonisation; 69 tests passed, 2026-10-23 01:40 +0900), `deb510f`
(Ito through the shared pipeline; test total not recorded), `eb590f4` (Ito
summary). Code: `backend/ml/step2/segments.py`, `harmonise.py`,
`external_datasets.py`, `ito_shared.py`, `summarise_external.py`,
`summarise_ito.py`. These rules apply to every dataset from Step 3 on; M0 and
R1–R16 are unchanged.

- **Ito only:** `preprocess.device_lp_point_10hz` (first-order low-pass at
  5.1 Hz, then 10 Hz point sampling). Versluijs and Morales-Vargas are already
  at 10 Hz.
- **Harmonisation** (`harmonise.py`): clip to [−2.048, 2.032] g, then round to
  the nearest multiple of 0.016 g (ties to even; the collar's own rounding is
  [to verify]). `quantise=False` only clips.
- **Windowing** (`segments.py`): a segment is a run of consecutive samples of
  one animal-day with the same base class; a change of class, an unused
  (unlabelled or excluded) sample or a time step > 1000 ms starts a new one.
  Fixed non-overlapping 15 s windows on a 100 ms grid (150 slots) from the
  segment start, fully inside it; **valid with ≥ 142 of 150 samples**;
  features = `windows.window_features` on the samples present. No purity
  rule: a window holds one base class by construction. Time is relative only
  (`t_rel_ms`, never epoch time).
- **Base classes and schemes:** moving, grazing, resting, drinking.
  2-class = active (moving + grazing + drinking) / resting; 3-class =
  moving / grazing / resting (drinking excluded).
- **Label mappings** (one table at the top of `external_datasets.py` and of
  `ito_shared.py`, copied into each summary's `config.json`; any label not in
  a table stops the load):

| Base class | Ito | Versluijs | Morales-Vargas |
|---|---|---|---|
| moving | MOV | Locomotion: Walking, Running, Trotting | Walking, Trotting |
| grazing | GRZ | Intake: Feeding/Grazing_Grazing head low | Grazing |
| resting | RES, RUS, REL | Intake: Ruminating; Posture alone (Laying or Standing) | Resting, Standing |
| drinking | DRN | Intake: Drinking | Drinking |
| excluded | SLT, FES, LCK, URI, ATT, ESC, BMN, ETC, empty (the ReadMe's BLN) | any Social, Excretion, Body care, Alert or Posture-transition value; Chewing head high; two base classes on one row (`conflict`); moving, grazing or drinking with Laying (`posture_conflict`); no label | Licking, LyingDown, Pitching, Rising, Scratching, Shaking; shared samples with two labels |

  Ito ReadMe vs data: URI for cow1 is 239 in the ReadMe, 238 in the data (the
  URI total, 621, matches) (`ito_shared_summary_v1/config.json`, `mapping`).

**Summary counts** (valid windows, quantisation on; `windows_per_class.csv` and
`windows_per_class_per_animal.csv` in `ito_shared_summary_v1/` and
`external_datasets_summary_v1/`):

| Dataset | Animals with windows | 2-class active / resting | Of which all 150 samples | 3-class moving / grazing / resting | Drinking |
|---|---|---|---|---|---|
| Ito (japanese_black) | 6 | 82 / 402 | 429 | 51 / 26 / 402 | 5 |
| Morales-Vargas | 10 | 602 / 985 | 1,587 | 98 / 502 / 985 | 2 |
| Versluijs | 37 | 1,564 / 2,591 | 643 | 499 / 1,036 / 2,591 | 29 |

Ito device blocks (`ito_shared_summary_v1/device_block_boundaries.csv`): 607
device block boundaries inside an animal-day; 555 missed ticks (the filter
keeps running; 127 inside a shared segment, in 54 valid windows) and 52
filter restarts (22 steps ≤ 1 s; 3 inside a shared segment, 1 valid window).

**Summary runs:** `python -m ml.step2.summarise_external`, 2026-10-23
01:49:35–01:50:39 +0900, commit `91fb8d8` with 1 uncommitted path;
`python -m ml.step2.summarise_ito`, 2026-10-23 11:01:29–11:01:54 +0900, commit
`deb510f` with 1 uncommitted path (both `config.json`).

---

## S3-v1 — cross-dataset evaluation (Step 3, pre-registered)

- **Status:** experimental (evaluation only, no model saved; M0 stays deployed).
- **Protocol:** `docs/ml/protocol_step3.md`, frozen at `7f082aa`
  (2026-10-23 11:20 +0900); Amendment 1 at `98a26ee` (2026-10-23 12:03 +0900).
  The run recorded version "Amendment 1" and the protocol's SHA-256
  `253987dc67545f7fd711b2e4963f019c4800a85e63194d6044e6c0bac6071b15`.
- **Code:** `backend/ml/step3/` at `481f09c` (122 tests passed, 2026-10-23
  12:40 +0900). The run recorded commit `f696f87` with 1 uncommitted path; the
  SHA-256 of the 17 code files in `config.json` equal the committed files at
  `481f09c` and `f696f87` (checked 2026-10-25). Results committed at `80894b1`.
- **Run:** 2026-10-24 08:48:30–09:19:45 +0900, 31 min (load 86 s, windowing
  64 s, training and metrics 1,726 s); `venv/Scripts/python.exe -m ml.step3.run`
  from `backend/`. Results: `backend/ml/results/step3_v1/`; per-window
  predictions in `backend/ml/results_private/step3_v1/` (git-ignored).
- **Configurations (10):** scheme {2-class, 3-class} × features {A = the 12
  device features, B = A + mean and std of MSA = \|‖a‖ − 1 g\|} × orientation
  {off, aligned (per animal-day mean gravity rotated onto +z, Rodrigues)},
  quantisation on; plus the reference (A, off) with quantisation off in both
  schemes (sensitivity). Reference = A, off, quantisation on.
- **Model:** M0's settings (above), 200 trees in every fold, seeds 42–46.
- **Tiers:** T1 = leave one animal out within each dataset; T2 = leave one
  dataset out (train on all windows of the two others, no weighting). Ito T1
  in the 3-class scheme is **exploratory** (26 grazing windows).
- **Metric:** pooled balanced accuracy (one confusion matrix per tier, dataset
  and seed), mean over seeds (min–max); 95 % intervals from a paired
  animal-level bootstrap (1000 resamples, seed 0). No resample was discarded
  and no interval is unreliable (`effects.csv`, `*/bootstrap_intervals.csv`).

**Reference configuration** (`2class_A_off_qon/` and `3class_A_off_qon/`,
`metrics_pooled.csv`; gap from `transfer_gap.csv`):

| Scheme | Dataset | Windows | T1 BA | T1 macro-F1 | T2 BA | T2 macro-F1 | Transfer gap |
|---|---|---|---|---|---|---|---|
| 2-class | Ito | 484 | 0.956 (0.955–0.962) | 0.929 | 0.820 (0.806–0.835) | 0.851 | 0.136 |
| 2-class | Morales-Vargas | 1,587 | 0.911 (0.909–0.916) | 0.913 | 0.893 (0.889–0.896) | 0.896 | 0.019 |
| 2-class | Versluijs | 4,155 | 0.921 (0.920–0.923) | 0.919 | 0.880 (0.875–0.884) | 0.867 | 0.041 |
| 3-class | Ito | 479 | 0.958 (0.955–0.969), exploratory | 0.933 | 0.431 (0.422–0.441) | 0.448 | 0.527 |
| 3-class | Morales-Vargas | 1,585 | 0.799 (0.795–0.803) | 0.775 | 0.497 (0.487–0.505) | 0.408 | 0.302 |
| 3-class | Versluijs | 4,126 | 0.803 (0.799–0.804) | 0.792 | 0.594 (0.588–0.597) | 0.499 | 0.208 |

**All configurations**, pooled BA T1 / T2, mean over seeds (`transfer_gap.csv`):

| Configuration | Role | Ito | Morales-Vargas | Versluijs |
|---|---|---|---|---|
| `2class_A_off_qon` | reference | 0.956 / 0.820 | 0.911 / 0.893 | 0.921 / 0.880 |
| `2class_B_off_qon` | comparison | 0.945 / 0.920 | 0.917 / 0.872 | 0.934 / 0.893 |
| `2class_A_aligned_qon` | comparison | 0.946 / 0.904 | 0.909 / 0.927 | 0.910 / 0.882 |
| `2class_B_aligned_qon` | descriptive | 0.949 / 0.931 | 0.923 / 0.908 | 0.931 / 0.897 |
| `2class_A_off_qoff` | sensitivity | 0.955 / 0.827 | 0.906 / 0.895 | 0.921 / 0.877 |
| `3class_A_off_qon` | reference | 0.958 / 0.431 | 0.799 / 0.497 | 0.803 / 0.594 |
| `3class_B_off_qon` | comparison | 0.940 / 0.504 | 0.817 / 0.528 | 0.818 / 0.574 |
| `3class_A_aligned_qon` | comparison | 0.955 / 0.607 | 0.787 / 0.603 | 0.739 / 0.629 |
| `3class_B_aligned_qon` | descriptive | 0.958 / 0.643 | 0.794 / 0.643 | 0.756 / 0.634 |
| `3class_A_off_qoff` | sensitivity | 0.958 / 0.427 | 0.802 / 0.506 | 0.803 / 0.591 |

Ito T1 values in the 3-class rows are exploratory.

**Decision rule** (protocol §8, Amendment 1 item 2; T2 difference in pooled BA,
point [95 % interval], from `effects.csv`; verdict from `decision_rule.csv`):

| Scheme | Comparison | Ito | Morales-Vargas | Versluijs | Verdict |
|---|---|---|---|---|---|
| 2-class | B − A | +0.100 [+0.038, +0.152] | −0.021 [−0.137, +0.040] | +0.013 [+0.005, +0.022] | no consistent effect |
| 2-class | aligned − off | +0.083 [+0.029, +0.118] | +0.034 [+0.006, +0.076] | +0.001 [−0.007, +0.011] | **improvement in transfer** |
| 3-class | B − A | +0.074 [+0.017, +0.179] | +0.030 [+0.006, +0.075] | −0.020 [−0.060, +0.003] | no consistent effect |
| 3-class | aligned − off | +0.176 [+0.063, +0.241] | +0.106 [+0.046, +0.199] | +0.034 [−0.037, +0.093] | **improvement in transfer** |

T1 differences (descriptive, not used by the rule; `effects.csv`): all within
±0.02 except alignment in the 3-class scheme on Versluijs, −0.063
[−0.104, −0.024] (alignment lowers within-dataset accuracy there).

- **H1** (cross-dataset < within-dataset): holds for every dataset in both
  schemes in the reference configuration (all transfer gaps > 0). With
  alignment, the 2-class gap of Morales-Vargas is −0.018.
- **2-class** transfers with a loss of 0.02–0.14: T2 BA 0.82–0.89 in the reference, 0.88–0.93
  with alignment. **3-class does not transfer:** T2 BA 0.43–0.59 in the
  reference, at most 0.64 in any configuration.
- **Sensitivity (quantisation off):** every pooled BA within 0.01 of the
  reference (T2: 0.827 / 0.895 / 0.877 vs 0.820 / 0.893 / 0.880 in 2-class;
  0.427 / 0.506 / 0.591 vs 0.431 / 0.497 / 0.594 in 3-class). Versluijs T1 is
  identical, as its values are already on the grid.
- **Not comparable with M0:** M0's LOAO (0.9519 pooled, 0.9386 mean) used
  100-tree folds, Step 2 windows (purity 0.80, gap 300 ms, 509 windows) and the
  `active_resting_v1` labels (grazing = Resting). Step 3 uses 200 trees, the
  shared windowing and the base-class schemes (protocol §5).
- **Limitations:** protocol §9 (no West African data; device low-pass not
  emulated on Versluijs and Morales-Vargas; tilt-only alignment; deploying
  alignment needs a firmware change; Versluijs dominates the pooled training
  sets).
- **Reproduce:** commit the code, then from `backend/`:
  `venv/Scripts/python.exe -m ml.step3.run --dry-run` and
  `venv/Scripts/python.exe -m ml.step3.run --name <new_name>`.

### Post hoc analysis (not pre-registered)

Read from `confusion_matrices.json`, T2, 3-class scheme, **seed 42** (rows =
true class; seeds 43–46 are similar, ranges below). Not part of the protocol;
no decision is based on it.

| Held-out dataset | True class | Reference `3class_A_off_qon` | Aligned `3class_A_aligned_qon` |
|---|---|---|---|
| Ito | grazing | 1/26 correct (12 → moving, 13 → resting) | 4/26 (5 → moving, 17 → resting) |
| Ito | moving | 13/51 (34 → grazing) | 34/51 (16 → grazing) |
| Ito | resting | 391/402 | 393/402 |
| Morales-Vargas | grazing | 22/502 (441 → moving) | 176/502 (289 → moving) |
| Morales-Vargas | moving | 47/98 | 47/98 |
| Morales-Vargas | resting | 955/985 | 970/985 |
| Versluijs | grazing | 142/1036 (853 → moving) | 629/1036 (375 → moving) |
| Versluijs | moving | 411/499 | 227/499 (232 → grazing) |
| Versluijs | resting | 2150/2591 | 2102/2591 |

- **Resting transfers:** T2 resting recall 0.83–0.98 in the reference
  (3-class 0.973 / 0.970 / 0.830; 2-class 392/402 = 0.975, 920/985 = 0.934,
  2188/2591 = 0.844; Ito / Morales-Vargas / Versluijs).
- **Grazing collapses in T2:** mostly predicted as moving for Morales-Vargas
  (441/502) and Versluijs (853/1036); for Ito the error goes the other way,
  moving predicted as grazing (34/51).
- **Gravity alignment partly recovers grazing:** Versluijs 142 → 629/1036
  (14 % → 61 %), Morales-Vargas 22 → 176/502 (4 % → 35 %), Ito 1 → 4/26. It
  costs Versluijs moving recall (411 → 227/499).
- **Seeds 42–46** (grazing recall, reference → aligned): Ito 0.038–0.077 →
  0.115–0.154; Morales-Vargas 0.044–0.092 → 0.345–0.367; Versluijs
  0.130–0.157 → 0.607–0.633; Versluijs moving with alignment 0.439–0.459.

## S4-v1 — normalisation and smoothing (Step 4, pre-registered)

Sources: `R` = `backend/ml/results/step4_v1/`; `P` = `docs/ml/protocol_step4.md`.
In every `bootstrap_intervals.csv`: line 2 = T1 Ito, 3 = T1 Versluijs,
4 = T2 → Ito (trained on Versluijs), 5 = T2 → Versluijs (trained on Ito).

- **Status:** M2 candidate chosen and saved (git-ignored); **M0 stays deployed**
  (P:83, decision of 2026-10-26).
- **Protocol:** `docs/ml/protocol_step4.md`, frozen at `3bf1c91`
  (2026-10-28 09:45 +0900); Amendment 1 at `6a8da11` (2026-11-29 22:33 +0900)
  (P:124–134). The run recorded version "Amendment 1", last commit `6a8da11`
  and SHA-256 `aaaf057c85a1170ee62c9b934a7bc5d76c41f9b4cf5efcc297cd1e4fa634bc08`
  (R/config.json:7–10).
- **Code:** `backend/ml/step4/` at `028861c` (2026-12-02 23:25 +0900); full
  suite 914 passed, 303 warnings (`scripts/run_isolated_tests.py`,
  2026-12-03). `backend/ml/` unchanged between `028861c` and `54528ae`. The
  run recorded commit `54528ae` with `dirty: true`, `n_changed_paths: 1`
  (R/config.json:13–15). The SHA-256 of the 25 code files in `config.json`
  equal the files at `54528ae` (checked 2026-12-09 with `sha256sum -c`). The
  changed path was most likely the run's own temporary output folder
  `backend/ml/results/.step4_v1.tmp-*`, which exists when `git_state()` is
  called (`step4/run.py:478`, `step2/run.py:197–198`) — inference, the path
  itself is not recorded. Results committed at `69509fd`.
- **Run:** 2026-12-08 17:01:15–17:17:17 +0900, 16 min (load 65 s, windowing
  15 s, main loop 747 s, quantisation-off sensitivity 133 s, M2 1 s)
  (R/config.json:2–3, 426–430); `python -m ml.step4.run` from `backend/`
  (R/config.json:4). Results: `backend/ml/results/step4_v1/`; per-window
  predictions and M2 in `backend/ml/results_private/step4_v1/` (git-ignored).
- **Data:** Ito and Versluijs only; Morales-Vargas not used (P:20–21).
  Device-grid windows (P:23–35): 2-class scored windows Ito 485 (85 active,
  400 resting), Versluijs 4,175 (1,578 active, 2,597 resting)
  (R/window_counts.csv:2–3).
- **Configurations:** normalisation {off, per recording day} × smoothing
  {off, HMM (Viterbi)} × scheme {2-class, 3-class}, feature set A, no
  alignment, quantisation on (P:39–45). Reference = normalisation off,
  smoothing off (P:72). Sensitivities: quantisation off (2-class, reference =
  M2, one configuration) and forward–backward instead of Viterbi (both 2-class
  HMM configurations) (P:89–90, Amendment 1 items 3–4, P:130–131).
- **Model:** 200 trees, seeds 42–46, `class_weight="balanced"` (P:45); one
  forest per (scheme, normalisation, quantisation), fold and seed
  (Amendment 1 item 7, P:134).
- **Tiers and metric:** T1 = leave one animal out; T2 = leave one dataset out,
  two directions (P:59–60). Pooled balanced accuracy, mean over seeds; 95 %
  intervals from a paired animal-level bootstrap, 1000 resamples, seed 0
  (P:66). No resample discarded and no interval unreliable in any file
  (R/*/bootstrap_intervals.csv, R/effects.csv: `n_discarded` = 0,
  `unreliable` = False everywhere).

**Decision: M2 = `2class_normoff_smoothoff_qon` (the reference).** Neither
normalisation nor smoothing was adopted (R/m2_choice.json:11, 21, 28, 49–50);
M2 trained once on 4,660 windows (seed 42), SHA-256
`de462c184f8f9471661fe309baba2bc0d19c2878090511872d560535eedea7d9`
(R/m2_choice.json:54–56; P:83). M0 stays deployed.

**2-class, pooled BA [95 % interval]** (`R/<config>/bootstrap_intervals.csv:2–5`):

| Configuration | Role | T1 Ito | T1 Versluijs | T2 → Ito | T2 → Versluijs |
|---|---|---|---|---|---|
| `2class_normoff_smoothoff_qon` | reference = M2 | 0.949 [0.907, 0.976] | 0.914 [0.881, 0.937] | 0.639 [0.589, 0.704] | 0.837 [0.797, 0.874] |
| `2class_normday_smoothoff_qon` | normalisation | 0.906 [0.803, 0.960] | 0.839 [0.790, 0.881] | 0.838 [0.779, 0.900] | 0.721 [0.658, 0.774] |
| `2class_normoff_hmm_qon` | smoothing | 0.893 [0.852, 0.923] | 0.935 [0.905, 0.958] | 0.553 [0.520, 0.582] | 0.848 [0.784, 0.903] |
| `2class_normday_hmm_qon` | combination (descriptive) | 0.864 [0.735, 0.938] | 0.877 [0.830, 0.922] | 0.826 [0.714, 0.896] | 0.762 [0.686, 0.820] |
| `2class_normoff_smoothoff_qoff` | sensitivity 1 | 0.948 [0.906, 0.976] | 0.914 [0.881, 0.937] | 0.637 [0.588, 0.693] | 0.829 [0.784, 0.870] |
| `2class_normoff_hmmfb_qon` | sensitivity 2 | 0.892 [0.851, 0.923] | 0.934 [0.902, 0.956] | 0.571 [0.520, 0.625] | 0.851 [0.792, 0.903] |
| `2class_normday_hmmfb_qon` | sensitivity 2 | 0.858 [0.734, 0.927] | 0.878 [0.831, 0.923] | 0.840 [0.779, 0.883] | 0.762 [0.687, 0.816] |

**Decision rule** (P:74–82; difference vs reference, point [95 % interval],
from `R/effects.csv`; verdict from `R/decision_rule.csv`):

| Comparison | Tier | → Ito | → Versluijs | Verdict |
|---|---|---|---|---|
| Normalisation | T2 | **+0.199** [+0.085, +0.301] (l.4) | **−0.116** [−0.159, −0.077] (l.5) | no consistent effect (l.2) |
| Smoothing (HMM) | T2 | **−0.086** [−0.146, −0.043] (l.8) | +0.011 [−0.022, +0.044] (l.9) | no consistent effect (l.3) |
| Smoothing (HMM) | T1 | **−0.056** [−0.090, −0.024] (l.6) | **+0.021** [+0.011, +0.030] (l.7) | no consistent effect (l.4) |
| Combination (descriptive) | T2 | **+0.187** [+0.087, +0.240] (l.12) | **−0.075** [−0.129, −0.033] (l.13) | no consistent effect (l.5) |
| Normalisation (not used by the rule) | T1 | −0.043 [−0.131, +0.015] (l.2) | **−0.076** [−0.122, −0.039] (l.3) | — |

Bold: interval excludes 0. "→ Ito" = trained on Versluijs, tested on Ito.

- **Normalisation per recording day has a real but opposite effect:** it
  improves transfer to Ito (+0.199) and degrades transfer to Versluijs
  (−0.116), both intervals excluding 0 (R/effects.csv:4–5). The rule needs a
  positive difference in both directions (P:74), so it is not adopted (P:80).
- **HMM smoothing is not adopted:** in T2 it degrades Ito (−0.086) with no
  clear gain on Versluijs (+0.011, interval includes 0); in T1 it degrades
  Ito (−0.056) and improves Versluijs (+0.021) (R/effects.csv:6–9). The T1
  route also fails the floor: smallest T2 point −0.086 < −0.02
  (R/m2_choice.json:30–31; P:81). Step 4 of the choice did not apply
  (P:82).
- **Sensitivity analyses change no verdict.** Quantisation off: every pooled BA
  within 0.01 of the reference (`R/2class_normoff_smoothoff_qoff/bootstrap_intervals.csv:2–5`).
  Forward–backward (post hoc application of the rule; differences computed
  from seed-averaged BA, **no intervals for these differences in the results**):
  smoothing −0.069 (T2 → Ito), +0.014 (T2 → Versluijs), −0.057 (T1 Ito),
  +0.020 (T1 Versluijs); combination +0.201 / −0.075 (T2). A negative
  difference in one direction already fails the rule (P:74, P:81), so the
  missing intervals do not affect the verdict.
- **3-class stays internal** (P:85): the 3-class version of M2,
  `3class_normoff_smoothoff_qon`, reaches T2 BA 0.553 [0.473, 0.613] → Ito and
  0.600 [0.557, 0.656] → Versluijs, below the 0.75 / 0.70 thresholds
  (R/m2_choice.json:61–86). No 3-class correction is consistent in both
  directions (R/decision_rule.csv:6–9); HMM lowers Ito T1 by −0.266
  [−0.358, −0.078], exploratory (R/effects.csv:18).
- **Limitations:**
  - **T2 → Ito is much lower than in Step 3** (0.639 vs 0.820, card S3-v1);
    the loss is in the active class: recall 0.282 (0.259–0.318 over seeds)
    vs 0.663 in Step 3 (R/2class_normoff_smoothoff_qon/per_class.csv:6;
    `backend/ml/results/step3_v1/2class_A_off_qon/per_class.csv:8`). Two
    changes coincide: the training set (Step 3: Versluijs + Morales-Vargas,
    2,166 active / 3,576 resting windows,
    `backend/ml/results/step3_v1/window_counts.csv:8–9`; Step 4: Versluijs
    only, 1,578 / 2,597, R/eligibility.csv:4; P:21) and the device-grid
    windows, which keep transition windows (P:25, P:33). Their effects
    cannot be separated with these results; no post hoc run was made. Step 4
    numbers are not directly comparable with Step 3 (P:35).
  - Ito 3-class is exploratory: 23 scored grazing windows
    (R/window_counts.csv:2; P:61, P:85).
  - Versluijs sequences are short: median 3 windows, 1,040 single-window
    sequences out of 3,487 (R/window_counts.csv:3; P:100), which limits what
    smoothing can change.
  - Protocol §9 (P:96–102): two datasets only; partial recording days;
    uncalibrated forest probabilities; few behaviour changes; no West
    African data.
- **Reproduce:** check out `54528ae`, then from `backend/`:
  `venv/Scripts/python.exe -m ml.step4.run --dry-run` and
  `venv/Scripts/python.exe -m ml.step4.run --name <new_name>`.
