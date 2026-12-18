# Feature equivalence protocol — firmware vs training features (pre-registered verification)

Status: **frozen at the commit that adds this file**, before any run. Drafted 2026-12-18.
Later changes are dated amendments at the end of this file; the run records the protocol version it used.

This is a **verification of code, not a model evaluation**: no model is trained, loaded or scored.

## 1. Question

Does the collar firmware (`m5stack/b4_protocol.py`, `Window`) compute the same 12 features as the
training pipeline (`backend/ml/step2/windows.py`, `window_features`) on real cattle signals, both
before and after the int16 milli-g encoding of packet v2?

## 2. Data

- **Ito (Japanese Black)** and **Versluijs**, loaded, hash-checked and prepared exactly as in Step 4
  (`docs/ml/protocol_step4.md` §2–3): `ml.step4.pipeline.load_all` (Ito device preprocessing:
  low-pass emulation and point sampling), then `harmonise` with quantisation on (clip to
  [−2.048, 2.032] g, 0.016 g steps), then the device grid (`ml.step4.grid.make_grid`).
- **All valid windows** of both datasets (142–150 samples present), scored or not. No subset, no seed.
- Morales-Vargas is not used (as in Step 4).

## 3. Method

For each valid window, the harmonised samples of the window, in time order:

1. **Training features:** `window_features` (unchanged). They must equal the features stored by
   `make_grid` for that window, bit for bit; otherwise the run stops (the two sides did not read the
   same samples).
2. **Firmware features before encoding:** a new `Window()`, one `Window.add((x, y, z))` per sample,
   then `values()` of each axis (mean, std, min, max). The firmware file is imported unchanged from
   `m5stack/`; the run stops if it differs from its committed version.
3. **Firmware features after encoding** (divided by 1000):
   - windows with 150 samples: the real `Window.encode` (fixed dummy identity, timestamp, no GPS,
     battery unknown), unpacked with `PACKET_FORMAT`;
   - windows with 142–149 samples: `encode` refuses them (the device always sends 150 samples), so
     they go through `Window._wire_values`, the same rounding without the 150-sample check.
     They are reported separately.
4. Features are matched by name; the firmware order is mean, std, min, max for x, y, then z.

## 4. Outputs

- Per dataset and feature: number of windows, maximum absolute difference (g) before encoding and
  after encoding, by encoding path.
- Per dataset: valid windows; windows with 150 and with 142–149 samples; windows rejected by
  `Window.add`; windows rejected by `encode`.

## 5. Pass criteria

- Before encoding vs training: maximum absolute difference **< 1e-9 g** for every feature and dataset.
- After encoding vs training: maximum absolute difference **≤ 0.0005 g + 1e-12** for every feature,
  dataset and encoding path.
- **0** windows rejected by `Window.add` or by `encode`.

The verification passes only if all three hold. A failure is reported as such; the criteria are not
changed after the run.

## 6. Limitations

- **Float precision.** On the PC, Python uses 64-bit floats; MicroPython on the ESP32 uses 32-bit
  floats, so on-device rounding may differ slightly (near a rounding boundary, by 1 milli-g after
  encoding). This check covers the algorithm, not the float precision of the board.
- **Clip not exercised.** Harmonised samples are already inside [−2.048, 2.032] g, so the firmware
  clip in `Window.add` never changes a value here. The clip is covered by
  `backend/tests/test_b4_protocol_clip.py`.
- **Not the device pipeline.** Sampling, the sensor's low-pass filter and the IMU scale factor are not
  tested: the input is the Step 4 emulation of the device, not raw device data (see
  `docs/ml/protocol_t3.md` for the device check).
- The two magnitude values of packet v2 (MSA mean and std) are not training features and are not compared.

## 7. Run rules

- Command (from `backend/`): `venv/Scripts/python.exe -m ml.checks.feature_equivalence`
  (`--dry-run`: load, grid and counts only; nothing written).
- The run stops unless this file and `m5stack/b4_protocol.py` are identical to their committed versions.
- Results: `backend/ml/results/feature_equivalence_v1/` (`summary.csv`, `window_counts.csv`,
  `config.json`, `run.log`); per-window values: `backend/ml/results_private/feature_equivalence_v1/`
  (never committed). Existing folders are never overwritten.
- `config.json` records the commit, the list of changed paths (`git status --porcelain`, taken before
  the results folders are created), the command, dates, the data manifests, code hashes, versions and
  the limitations above.
