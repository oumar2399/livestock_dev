# T3 protocol — device check on a hand-carried collar (pre-registered)

Status: **frozen at the commit that adds this file**, before any T3 recording.
Drafted 2026-12-09, decisions on placement, guard band and period order taken 2026-12-11. Later changes are dated amendments at the end of this file; every run records the protocol version it used.

T3 was defined in `docs/ml/protocol_step3.md:60` as a descriptive "device replay", never used to choose a model. This file fixes how T3 is done. It does not amend Step 3 or Step 4: no Step 3 or Step 4 result depends on T3. **M0 stays deployed whatever the result** (`docs/ml/protocol_step4.md:83`).

## 1. Question

- **RQ-T3 (descriptive).** On windows produced by the real collar, firmware and backend decoding, how do M0 and M2 classify periods that are known to be still or moving? Do the device features fall inside the range of each model's training data?

No hypothesis, no pass/fail threshold, no model choice.

## 2. Data not used: endurance windows of 2026-10-06

The step-3 plan named these windows (`protocol_step3.md:60`). They are **not used**, for three reasons:
- No record exists of when the collar moved.
- `docs/validation_endurance_2026-10-06.md:22` describes the setup as "stationary", but the collar was in fact moved by hand at times on a long USB cable (owner's statement, 2026-12-09). That file is not edited; this paragraph records the discrepancy.
- They were recorded before the firmware clip (`docs/ml/model_registry.md:385–394`).

## 3. Recording procedure (fixed before recording)

- **Device.** One M5Stack collar. Its device ID is written in the operator log. It runs on battery, with no USB cable attached during the session.
- **Firmware.**
  - The committed `m5stack/` sources that include the training-range clip (`b4_protocol.py:10–12, 48`).
  - The board must report the same sizes and SHA-256 for the four sources (`main.py`, `b4_runtime.py`, `b4_protocol.py`, `untimed_store.py`) as `backend/scripts/firmware_manifest.py`, using the procedure in `m5stack/README.md` ("Transfert sur la carte").
  - The four hashes and the firmware commit are written in the log before the session.
  - Accelerometer at ±4 g (`b4_runtime.py:302–306`) with the low-pass filter `A_DLPF_CFG=6` (`b4_runtime.py:307`).
- **Place.** Outdoors under open sky, within Wi-Fi range of the backend. Each window must carry GPS UTC to be dated (§4), so the GPS must keep a time fix during the whole session [inference: indoors the collar would lose its time fix].
- **Sequence.** Six periods of 5 min in a fixed order: still, moving, still, moving, still, moving (about 30 min).
  - **Still:** the collar rests on a table in one fixed orientation, the same for all three still periods. Nobody touches the table.
  - **Moving:** the operator walks at a normal pace on flat ground. The collar hangs from a strap around the operator's neck, positioned at the back or side of the neck (closer to a cow collar), with the same position for all three moving periods.
  - The placement is photographed once per state. The photos are stored with the log.
- **Operator log.**
  - Written during the session. Each period gets its start and end time to the second, read from a phone set to automatic network time; the time zone is written in the log header.
  - Any incident gets a start and end time: collar touched during a still period, a stop during a moving period, an app or Wi-Fi problem.
  - The operator is identified by role or initials only.
  - The log is typed afterwards as CSV, with columns `period, state, start_local, end_local, note`, plus a header with the date, time zone, device ID, firmware hashes, phone time source and placement.
- **Storage (git-ignored).**
  - The log, the photos and the window export go in `backend/ml/data/t3/` (`.gitignore:55`, `backend/ml/data/*`).
  - The owner exports the session's windows from the backend that received them. The analysis reads only this export and the log; it never connects to a database.
  - Per-window predictions go in `backend/ml/results_private/t3_v1/` (`.gitignore:58`). Aggregated results go in `backend/ml/results/t3_v1/`.

## 4. Windows and labels

- **Window time.**
  - A dated window carries the GPS UTC at the end of its 150 samples, truncated to the second (`b4_runtime.py:557, 612–615, 637`). It is stored as the telemetry `time` (`backend/app/models/telemetry.py:13`; packet time = window end, `model_registry.md:379`).
  - The samples cover about 15 s before that end (150 ticks of 100 ms, jitter ≤ 20 ms, `b4_runtime.py:522–541`).
  - For labelling, each window is taken to cover **[time − 16 s, time + 1 s]**. This is a conservative interval covering the 15 s of sampling, the 1 s truncation and the jitter.
- **Untimed windows** (v3, no reliable UTC, `b4_runtime.py:617–636`) are **excluded and counted**. No time is reconstructed for them.
- **Clock offset.**
  - The log uses phone network time; the collar uses GPS UTC.
  - The offset is not estimated from the accelerometer data, because that would use the outcome to set the labels.
  - It is covered by a fixed guard band G = 10 s on each side of every logged boundary. This assumes an offset below 2 s and a logging delay below 8 s [inference, not measured].
- **Label.**
  - A window is "still" or "moving" when its whole interval lies inside [period start + G, period end − G] of one period, and it overlaps no logged incident.
  - Every other window is excluded and counted by reason: overlaps a change of period, inside the guard band, overlaps an incident, outside every period, or untimed.
- **Expected count.** About 13 usable windows per period, so about 40 per state [inference: one cycle = 15 s of sampling plus sending, parsing and a 1 s post-send delay].

## 5. Models

| | M0 (deployed) | M2 (candidate) |
|---|---|---|
| File | `backend/ml/models/behavior_classifier_v3_staged.pkl` | `backend/ml/results_private/step4_v1/m2/m2_model.pkl` (git-ignored) |
| How production loads it | default `MODEL_15S_PATH` (`backend/app/core/config.py:49`); `ml_inference._load_artifact` (`backend/app/services/ml_inference.py:42–67`) checks profile (10 Hz, 150), feature order = `FEATURE_NAMES`, classes {Active, Resting}, 12 features | not loaded by the backend |
| SHA-256 | **not recorded in the repository**. The backend computes it at load (`ml_inference.py:62–63`). T3 computes it, writes it in its `config.json`, and checks it against the hash the running backend logged during the session [to verify that this log line is kept] | `de462c184f8f9471661fe309baba2bc0d19c2878090511872d560535eedea7d9` (`model_registry.md:1014–1015`); the run stops on a mismatch |
| Training | Japanese Black only; 100 ms bin mean of 25 Hz data; no clip (only a ±6 g validity bound, `backend/ml/train_v2.py:255–257`) (`model_registry.md:228–260`) | Ito + Versluijs, device-grid windows, low-pass emulation and point sampling, clip and 0.016 g quantisation (`protocol_step4.md:18–31`; `backend/ml/step2/harmonise.py:17–19, 33`) |
| Decision | argmax of `predict_proba` (`ml_inference.py:163–165`) | argmax of `predict_proba` (normalisation off, smoothing off, `model_registry.md:1012`) |

- **Inputs.** Both models get the 12 decoded features of each window, as the backend stores them, with no harmonisation or quantisation at inference.
- **Offline replay.** M0 is also applied offline to the export through the same validation as production (`ml_inference.py:108–135`). The offline label is compared with the stored `predicted_behavior` (`telemetry.py:33`). Any difference is reported as an implementation discrepancy.
- **M2 pickle.** Its internal format (class names, encoder) is checked by the run before use [to verify: not inspected].

## 6. Feature check

The packet carries 14 measurement values (`b4_protocol.py:6`, `<…12h2H>`; `backend/app/core/binary_protocol.py:12`). Both models use the first 12.

| Packet value | Firmware | Backend decoding | Training (M0 / M2) | Used by the models |
|---|---|---|---|---|
| 1–4: x mean, std, min, max | `b4_protocol.py:20–37, 45–51, 78` | `binary_telemetry.py:83`, `binary_protocol.py:30–34` | `train_v2.py:184–188, 589–592` / `step2/windows.py:16, 21–30` | yes |
| 5–8: y mean, std, min, max | same | same | same | yes |
| 9–12: z mean, std, min, max | same | same | same | yes |
| 13: MSA mean | `b4_protocol.py:51, 79–80` | `binary_telemetry.py:92` (`activity`) | not a model feature (set B, Step 3 only) | no |
| 14: MSA std | same | same (`activity_std`) | not a model feature | no |

**Same in firmware, backend and training:**
- order (x, y, z; mean, std, min, max);
- unit g;
- std with ddof = 0 (`b4_protocol.py:37`; `binary_protocol.py:28`; `train_v2.py:590`; `windows.py:27`).

The firmware divides the driver's output by `imu._accel_sf` (`b4_runtime.py:308, 538`). That this equals 9.80665 m/s² per g is [to verify] (`protocol_step3.md:43`; a comment in `m5stack/tests/bench_sensor_range.py:15`).

**Known differences** (reported, not corrected):
1. **Rounding.** The device sends milli-g, rounded half away from zero (`b4_protocol.py:15–17, 78`); the backend divides by 1000 (`binary_protocol.py:23`). M2 was trained on samples quantised to 0.016 g; the device does not quantise. M0 had no quantisation.
2. **Sampling and filtering.**
   - The device takes one sample per 100 ms tick after a hardware low-pass filter.
   - M0 was trained on 100 ms bin means with no other filter (`model_registry.md:239–241`).
   - M2 was trained on an approximate emulation of the device filter (`protocol_step4.md:20`; Step 3 §3 item 1).
3. **Window content.** M0's training windows lie inside one behaviour segment. Device windows, like M2's, can contain anything; T3's guard band removes windows that straddle a change of period.
4. **Orientation.** The 12 features depend on how the collar is oriented. A table and a person's neck are not a cow's neck (§9).

**Training range (clip).**
- The device accepts samples within ±4 g (`b4_protocol.py:46–47`).
- Since the clip firmware, each axis is clipped to [−2.048, 2.032] g before the statistics (`b4_protocol.py:48`). A min or max equal to a bound therefore means at least one sample was at or beyond it.
- Reported:
  - the share of windows with any axis min ≤ −2.048 g or max ≥ 2.032 g, overall and per state;
  - for each of the 12 features, the min and max of each model's training windows (M0: `train_v2` windows; M2: the 4,660 step-4 training windows), and the share of T3 windows outside them, per state.

## 7. Class mapping

- "Moving" maps to **Active** and "still" to **Resting**, for both models.
- The two models treat grazing differently: M0 maps it to Resting (`model_registry.md:245–247`), M2 to Active (`model_registry.md:90`).
- This does not matter here, because the session contains no grazing. Walking is in Active for both models (M0: MOV, `model_registry.md:245–247`), and nothing in the session belongs to the classes where the mappings differ.

## 8. Outputs (descriptive only)

1. Window counts: received, dated, untimed, and excluded by reason (§4), per period and per state.
2. Per model, a 2 × 2 confusion matrix against the log (rows = log), recall for still, recall for moving, and balanced accuracy. Also given per period (6 periods).
   - No interval: windows from one session are not independent.
3. M0 against M2: a 2 × 2 cross-table of predictions and the share of agreement, per state.
4. Feature check (§6): share of windows at the clip bounds, and features outside each model's training range.
5. M0 implementation check: offline labels against the stored `predicted_behavior`.

These outputs carry:
- **No pass/fail threshold and no model choice.** M0 stays deployed.
- **No comparison with Step 3 or Step 4 numbers** (different data, windows and labels). This is stated wherever both appear.

Any analysis not listed here is labelled **post hoc**.

## 9. Known limitations

- A person walking is not cattle behaviour, and a table is not a lying cow. T3 checks the device-to-model chain; it says nothing about accuracy on animals.
- One device, one session, one operator, about 30 min.
- Collar placement differs from a cow's neck, and orientation affects all 12 features.
- No grazing and no lying posture, so the M0/M2 difference on grazing is not tested.
- Clock offset is not measured; the guard band assumes it is small.
- Weak GPS can make windows untimed, which lowers the count.

## 10. Run rules

- New results folder `backend/ml/results/t3_v1/`, never overwritten.
- Per-window predictions only in `backend/ml/results_private/t3_v1/`.
- The run checks that this file matches its committed version, and checks the SHA-256 of both models, the log and the export, and stops on any mismatch.
- A bug found after the run is fixed and documented as an amendment, and the run is repeated.
- Every number carries its commit, command and date.
