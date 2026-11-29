# Step 4 protocol — per-animal normalisation and temporal smoothing (pre-registered)

Status: **frozen at the commit that adds this file**, before any step-4 run.
Drafted 2026-10-26, revised 2026-10-27 and 2026-10-28 after two read-only feasibility reviews (descriptive counts only, no model, no metric; recount at commit c53ff9c, 2026-10-28 09:35–09:37 JST). Later changes are dated amendments at the end of this file; every run records the protocol version it used.

Step 4 builds on Step 3 (`docs/ml/protocol_step3.md` with Amendment 1, results `ml/results/step3_v1/`). Step 3 found that the 2-class output transfers across datasets with a loss of 0.02–0.14 in balanced accuracy, that the 3-class output does not transfer (0.43–0.59), and, post hoc, that grazing and moving are confused across collars. Step 4 tests two corrections that run on the server, from the features the device already sends, with no firmware change.

## 1. Questions and hypotheses

- **RQ4 (normalisation).** Does z-scoring each animal's features over its own recording day reduce the loss from one dataset to another?
- **RQ5 (smoothing).** Does a hidden Markov model over consecutive windows improve window-level predictions and daily time budgets?
- **RQ6 (secondary, descriptive).** Does an EM correction of class proportions [1], [2] bring the estimated share of active time closer to the true share on a dataset never seen in training?

No direction is assumed:
- Per-user normalisation helped in human activity recognition [3], but a cow that rests more than another has different feature means, so normalisation can also remove real signal.
- A hidden Markov model improved cattle behaviour classification from GPS-derived segments in [4]. Over 15 animal accelerometer datasets, sequence post-processing helped on average, but gains were larger when the training data contained more natural transitions, and HMM and Bayesian smoothing lowered the recall of minority classes [5]. Both datasets here contain few transitions (§9), and "active" is a minority class in Ito.

## 2. Data

- **Ito (Japanese Black)** and **Versluijs**, prepared as in Step 3 §2 and §3 items 1–2 (same loaders, hash checks, label mappings, Ito device preprocessing, harmonisation with quantisation on). Step 3 §3 items 3–4 (gravity alignment, `segments.make_windows`) do not apply; §3 and §4 below replace them.
- **Morales-Vargas is not used in Step 4.** Its recordings are separate annotated events, not continuous days, so neither a daily normalisation nor a sequence model can be applied to it as on a device. Its licence is also still pending.

## 3. Windows: the device grid (change from Step 3)

Step 3 built windows inside segments of a single behaviour, which removes the windows that straddle a change of behaviour. That is acceptable for classification but biased for smoothing, because a model is then never evaluated on the transition-inclusive data a device produces [5], [6]. Step 4 uses **device-grid windows**, as the collar produces them.

- **Stretches.** For each animal-day, samples are split into stretches at gaps over 1000 ms (as in Step 3).
- **Slots.** Each sample gets slot = floor((t − start of its stretch) / 100 ms + 0.5), i.e. rounding to the nearest slot with halves rounded up. If two samples still fall in one slot, the window containing them is invalid and counted. This rule was chosen before any model was run, because it gives no such collision on either dataset, whereas the Step 3 rounding (ties to even) gives 22 on Ito (feasibility recount).
- **Windows.** Fixed non-overlapping 15 s windows of 150 slots, starting at the first slot of each stretch, each lying fully inside its stretch, whatever the behaviour.
- **Valid.** At least 142 of 150 samples present. Every valid window gets the 12 features (`windows.window_features`, unchanged), scored or not.
- **Scored.** A valid window is scored if one class **of the scheme** covers at least 80 % of its samples present (unused samples count in the denominator). Its label is that class. In 2-class, "active" pools moving, grazing and drinking samples, so a window of grazing and moving is scored as active. Each scheme therefore has its own scored set. This is a new rule; it is **not** the step-2 rule (which uses native labels and a fixed denominator of 150).
- **Sequences.** Consecutive valid windows of one stretch form a sequence. A sequence ends at the end of a stretch, at the end of an animal-day, and at any invalid or missing window.
- Unscored valid windows stay in the sequences and in the normalisation statistics, but are never scored.

All configurations of §4 use these windows, so every Step 4 comparison is made on the same windows. Step 4 numbers are not directly comparable to Step 3 numbers; this is stated wherever both appear.

## 4. Factors

| Factor | Levels |
| --- | --- |
| Normalisation | **off** · **per recording day** |
| Smoothing | **off** · **HMM** |
| Label scheme | **2-class** (primary) · **3-class** (secondary) |

Feature set A (the 12 device features), no gravity alignment, Random Forest as in Step 3 §5: 200 trees in every fold, seeds 42–46, `class_weight="balanced"`.

**Normalisation, exact definition.** For each animal and each recording day (the dataset's day: Asia/Tokyo local date for Ito, the date column for Versluijs), each of the 12 features is replaced by (value − mean) / std, with mean and std (ddof = 0) over **all valid windows of that animal-day**, scored or not. Labels are never used. If a std is below 1e-9, the feature is set to 0 for that animal-day; the count is reported (it was 0 in the feasibility review). Recording days here are partial (Ito about 1.5–3.4 h of valid windows per animal-day), so this tests normalisation over the available recording, not over a full 24 h day.

**Smoothing, exact definition.**
- Hidden states = the classes of the scheme. Unscored windows are decoded too (in 3-class, drinking windows are decoded as moving, grazing or resting); only scored windows are evaluated.
- **Transition matrix, one parameter.** From the training data of each fold, count pairs of **adjacent scored windows** within the same sequence: n_stay (same class) and n_switch (different class). Stay probability p = (n_stay + 1) / (n_stay + n_switch + 2). Every switch has probability (1 − p) / (K − 1), with K classes. The full class-by-class pair counts are reported, but not used, because some pairs are rare or absent.
- **Initial probabilities:** uniform.
- **Emissions:** the Random Forest class probabilities used directly as scaled likelihoods. With balanced class weights, these probabilities approximately correspond to equal class priors, so no further division by class shares is applied [to verify, stated as an approximation]. Every probability is first floored at 1e-6, the vector is renormalised, and decoding is done in log space.
- **Decoding:** Viterbi, per sequence.
- No calibration of the Random Forest probabilities in the primary analysis (limitation, §9).

## 5. Evaluation tiers

- **T1 (LOAO)** within Ito and within Versluijs, as in Step 3.
- **T2 (leave-one-dataset-out)**, two directions: train on Versluijs, test on Ito; train on Ito, test on Versluijs.
- Ito T1 in the 3-class scheme is exploratory, as in Step 3.
- Step 3 Amendment 1 applies: a training fold missing a class of the scheme stops the run (item 4); a bootstrap resample missing a class is discarded and counted, and more than 5 % discarded flags the interval as unreliable (item 1).

## 6. Metrics

- **Primary:** balanced accuracy on one pooled confusion matrix of scored windows per tier and dataset, mean over seeds with the range; 95 % interval from an animal-level bootstrap (1000 resamples, seed 0, paired across configurations).
- **Secondary, daily time budget (2-class, descriptive).** For each animal-day with at least 40 scored windows: predicted active share minus true active share, among scored windows. Computed per seed, then averaged over seeds for each animal-day. Reported for T1 and T2 and all four configurations: mean absolute error (percentage points), mean bias, Bland–Altman 95 % limits of agreement, and the number of animal-days (Ito: 5, so its limits are indicative only).
- **Secondary, RQ6 (2-class, T2, reference configuration, descriptive).** On the scored windows of the held-out dataset, averaged over seeds: (a) the true active share; (b) the share of windows predicted active; (c) the active share estimated by EM [1] on the predicted probabilities of the scored windows. The training prior in the reweighting ratio and the starting prior are both uniform (the approximate effective prior of the balanced forest). EM stops when the largest change in the estimated prior is below 1e-6, or after 1000 iterations; the number of iterations is reported.

## 7. Comparisons and decision rules (fixed before any result is seen)

- **Reference:** normalisation off, smoothing off.
- **Effect of normalisation:** (on, off) − (off, off). **Effect of smoothing:** (off, HMM) − (off, off). The combination (on, HMM) is reported descriptively against the reference.
- With two T2 directions, an option is an **improvement in transfer** only if its T2 difference in balanced accuracy is positive in **both** directions **and** its interval excludes 0 in **both**. Otherwise: "no consistent effect".
- The same rule is applied to smoothing in T1 (within dataset), separately.
- "Positive" and every threshold below use the seed-averaged point estimate.

**Choice of the candidate model M2 (2-class).**
1. Start from the reference: 2-class, feature set A, no alignment.
2. Normalisation is adopted only if it is an "improvement in transfer" in 2-class.
3. Smoothing is adopted only if it is an "improvement in transfer" in 2-class, or an improvement in T1 in both datasets with no T2 point difference below −0.02.
4. If both are adopted, the combination (on, HMM) is kept only if it passes the same rule against the reference: T2 difference positive in both directions and interval excluding 0 in both. Otherwise only the option with the larger mean T2 gain (mean of the two directions) is kept.
5. M2 is trained once on all scored windows of Ito and Versluijs (seed 42) and registered as a candidate. M0 stays deployed (decision of 2026-10-26).

**Displaying 3 classes to users.** Only one 3-class configuration is tested for this: the 3-class version of the configuration chosen for M2. The 3-class output may become a user-facing option only if it reaches a T2 pooled balanced accuracy of at least 0.75 in both directions, with both interval lower bounds at least 0.70. Otherwise it stays internal, and this is reported. In the Ito → Versluijs direction the model trains on 23 Ito grazing windows, so passing is unlikely; this is stated in advance.

## 8. Sensitivity and robustness (reported whatever the result)

1. Reference and the configuration chosen for M2, rerun with quantisation off.
2. Smoothing with the forward–backward posterior (most probable state per window) instead of Viterbi, 2-class only.

Any analysis not listed here is labelled **post hoc**.

## 9. Known limitations

- Two datasets only, so T2 has two directions; the Ito → Versluijs direction trains on 6 cows.
- Recording days are partial; daily normalisation fits end-of-day reports, not real-time alerts.
- Random Forest probabilities are not calibrated; this can weaken both the HMM and the EM correction [2]. The equal-prior reading of a balanced forest is an approximation.
- Few behaviour changes are observed: in 2-class, 3 of 305 adjacent scored pairs switch class in Ito and 32 of 3,149 in Versluijs (feasibility recount), which limits what smoothing can learn [5].
- Versluijs sequences are short (median 3 windows; 29.8 % are a single window), which limits what smoothing can change. Ito sequences are longer (median 87 windows).
- Unused samples (unlabelled, excluded or conflicting): 87.9 % of Versluijs samples and 80.3 % of Ito samples (feasibility review).
- No West African data; Morales-Vargas not used.

## 10. Run rules

As in Step 3 §10: new results folder `ml/results/step4_v1/`, never overwritten; per-window predictions only in `ml/results_private/step4_v1/`; the run checks that this file matches its committed version; a bug found after runs start is fixed, documented as an amendment, and all affected runs are repeated; every number carries its commit, command and date.

## References

[1] M. Saerens, P. Latinne, and C. Decaestecker, "Adjusting the outputs of a classifier to new a priori probabilities: A simple procedure," *Neural Comput.*, vol. 14, no. 1, pp. 21–41, 2002.

[2] A. Alexandari, A. Kundaje, and A. Shrikumar, "Maximum likelihood with bias-corrected calibration is hard-to-beat at label shift adaptation," arXiv:1901.06852, 2020.

[3] A. Mazankiewicz, K. Böhm, and M. Berges, "Incremental real-time personalization in human activity recognition using domain adaptive batch normalization," *Proc. ACM Interact. Mob. Wearable Ubiquitous Technol.*, vol. 4, no. 4, 2020, doi: 10.1145/3432230.

[4] M. L. Williams, W. P. James, and M. T. Rose, "Fixed-time data segmentation and behavior classification of pasture-based cattle: Enhancing performance using a hidden Markov model," *Comput. Electron. Agric.*, vol. 142, pp. 585–596, 2017, doi: 10.1016/j.compag.2017.11.010.

[5] O. Wilson, H. Yu, D. Schoeman, G. Sparkes, and C. Clemente, "Refining accelerometer-based animal behaviour classifications with sequence-informed post-processing," *Ecol. Evol.*, vol. 16, no. 8, Art. no. e74053, 2026, doi: 10.1002/ece3.74053.

[6] Y. S. Resheff *et al.*, "How to treat mixed behavior segments in supervised machine learning of behavioural modes from inertial measurement data," *Mov. Ecol.*, vol. 12, no. 1, 2024, doi: 10.1186/s40462-024-00485-7.

[7] Protocol and results of Step 3: `docs/ml/protocol_step3.md`, `ml/results/step3_v1/`, `docs/ml/model_registry.md` (card S3-v1).

## Amendment 1 — clarifications before any run (2026-11-29)

Written before any step-4 run, after the protocol was frozen at commit `3bf1c91`. It settles points the protocol left open; it changes no factor, metric, comparison or decision rule. Every step-4 run records the protocol version it used ("Amendment 1" from here on).

1. **Adjacent scored pairs (§4).** A pair is two windows at consecutive positions of one sequence, both scored. An unscored valid window between two scored windows ends the pair: in A B U C (U unscored), (A, B) is a pair and (B, C) is not. This is the reading of the feasibility recount (`step4_recount.py`), which gave 3 of 305 (Ito) and 32 of 3,149 (Versluijs) switching pairs in 2-class.
2. **Tie in the choice of M2 (§7 step 4).** If both options are adopted, the combination fails the rule, and the two options have exactly the same mean T2 gain, the rule is undefined: this is reported as "tie: rule undefined" and no M2 is trained or saved.
3. **Sensitivity analysis 1 (§8)** (quantisation off) is run in the 2-class scheme only: the reference and the configuration chosen for M2 (one configuration if they are the same).
4. **Sensitivity analysis 2 (§8)** (forward–backward instead of Viterbi) is run for both 2-class HMM configurations: (normalisation off, HMM) and (normalisation on, HMM).
5. **Bland–Altman limits (§6):** mean bias ± 1.96 × the standard deviation of the per-animal-day differences, with ddof = 1.
6. **Daily time budget (§6)** is reported for the four main 2-class configurations (quantisation on) only, not for the configurations of §8.
7. **One forest per (scheme, normalisation, quantisation).** Smoothing does not change the training data, so for each fold and seed one Random Forest is trained per (scheme, normalisation, quantisation), and its class probabilities are used for smoothing off (argmax), Viterbi and forward–backward. A forest with the same seed on the same training data is the same forest, so this is equivalent to training one per configuration.
