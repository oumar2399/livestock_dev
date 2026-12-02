"""Device-grid windows (protocol_step4.md §3).

Input: the shared sample table (segments.SAMPLE_COLUMNS), every sample of an
animal-day, labelled or not.

- Stretch: the samples of one animal-day split at time steps > 1000 ms.
- Slot: floor((t_rel_ms - start of the stretch) / 100 + 0.5), i.e. the nearest
  100 ms slot with halves rounded up (integer arithmetic, no float rounding).
- Window k of a stretch: slots [150 k, 150 k + 149], starting at the first slot
  of the stretch, listed only if it lies fully inside the stretch (its last slot
  <= the slot of the stretch's last sample), whatever the behaviour.
- Status of each window: "collision" (two samples in one slot: invalid,
  counted), "too_few" (< 142 samples present) or "valid".
- Features: windows.window_features (unchanged) on all samples present, for
  every valid window, scored or not.
- Scored, per scheme: one class of the scheme covers >= 80 % of the samples
  present (unused samples, and drinking samples in 3-class, count in the
  denominator). The label column of the scheme holds that class, "" otherwise.
- Sequence: a run of consecutive valid windows of one stretch. The end of a
  stretch (hence of an animal-day) and any invalid window end it.
"""

import numpy as np
import pandas as pd

from ml.step2 import segments, windows

PERIOD_MS = 100
WINDOW_SLOTS = 150
MIN_SAMPLES = 142
MAX_GAP_MS = 1000
PURITY = (4, 5)  # 0.80 as a fraction: share >= 4/5 <=> 5 * count >= 4 * n (exact)
SCHEMES = segments.SCHEMES
GROUP_COLUMNS = segments.GROUP_COLUMNS  # dataset, animal_id, day
VALID, TOO_FEW, COLLISION = "valid", "too_few", "collision"
STATUSES = (VALID, TOO_FEW, COLLISION)
FEATURE_COLUMNS = list(windows.FEATURE_COLUMNS)
KEY = ["dataset", "animal_id", "day", "stretch_id", "window_index"]
COLUMNS = (KEY + ["t_rel_start_ms", "n_samples", "status", "sequence_id", *SCHEMES,
                  *[f"{s}_share" for s in SCHEMES]] + FEATURE_COLUMNS)


def scheme_classes(scheme: str) -> list:
    return sorted({c for c in SCHEMES[scheme].values() if c})


def slots(t_rel_ms, t_start) -> np.ndarray:
    """floor((t - t0) / 100 + 0.5) == (t - t0 + 50) // 100 for integer milliseconds."""
    d = np.asarray(t_rel_ms, dtype=np.int64) - np.asarray(t_start, dtype=np.int64)
    return (d + PERIOD_MS // 2) // PERIOD_MS


def make_grid(samples: pd.DataFrame) -> pd.DataFrame:
    """Every window position of every stretch (COLUMNS), in time order.

    stretch_id and sequence_id are numbered from 0 within this call; features
    and shares are NaN, and scheme labels "", for windows that are not valid.
    """
    segments.validate_samples(samples)
    if samples.empty:
        return pd.DataFrame(columns=COLUMNS)
    s = samples.sort_values(GROUP_COLUMNS + ["t_rel_ms"], kind="stable").reset_index(drop=True)
    group = s.groupby(GROUP_COLUMNS, sort=False).ngroup().to_numpy()
    t = s["t_rel_ms"].to_numpy(dtype=np.int64)
    start = np.r_[True, (group[1:] != group[:-1]) | (np.diff(t) > MAX_GAP_MS)]
    stretch = np.cumsum(start) - 1
    first = np.flatnonzero(start)
    slot = slots(t, t[first][stretch])

    # Window positions: stretch j holds n_pos[j] windows, numbered from offset[j].
    last_slot = slot[np.r_[first[1:], len(s)] - 1]
    n_pos = (last_slot + 1) // WINDOW_SLOTS
    offset = np.r_[0, np.cumsum(n_pos)[:-1]]
    n_total = int(n_pos.sum())
    if n_total == 0:
        return pd.DataFrame(columns=COLUMNS)
    w = slot // WINDOW_SLOTS
    inside = w < n_pos[stretch]
    pos = np.where(inside, offset[stretch] + w, -1)

    n_samples = np.bincount(pos[inside], minlength=n_total)
    # Samples are in time order, so two samples in one slot are neighbours.
    same_slot = np.r_[False, (stretch[1:] == stretch[:-1]) & (slot[1:] == slot[:-1])]
    collision = np.zeros(n_total, dtype=bool)
    collision[pos[same_slot & inside]] = True
    status = np.where(collision, COLLISION, np.where(n_samples < MIN_SAMPLES, TOO_FEW, VALID)).astype(object)
    valid = status == VALID

    pos_stretch = np.repeat(np.arange(len(first)), n_pos)
    window_index = np.arange(n_total) - offset[pos_stretch]
    head = first[pos_stretch]
    out = {
        "dataset": s["dataset"].to_numpy(dtype=object)[head],
        "animal_id": s["animal_id"].to_numpy(dtype=object)[head],
        "day": s["day"].to_numpy(dtype=object)[head],
        "stretch_id": pos_stretch.astype(np.int64),
        "window_index": window_index.astype(np.int64),
        "t_rel_start_ms": (t[head] + window_index * WINDOW_SLOTS * PERIOD_MS).astype(np.int64),
        "n_samples": n_samples.astype(np.int64),
        "status": status,
    }

    new_sequence = valid & np.r_[True, ~valid[:-1] | (pos_stretch[1:] != pos_stretch[:-1])]
    out["sequence_id"] = np.where(valid, np.cumsum(new_sequence) - 1, -1).astype(np.int64)

    base = s["base_class"]
    num, den = PURITY
    shares = {}
    for scheme, mapping in SCHEMES.items():
        classes = scheme_classes(scheme)
        code = {b: classes.index(c) for b, c in mapping.items() if c}  # unused and unmapped -> -1
        cls = base.map(code).fillna(-1).to_numpy(dtype=np.int64)
        sel = inside & (cls >= 0)
        counts = np.zeros((n_total, len(classes)), dtype=np.int64)
        np.add.at(counts, (pos[sel], cls[sel]), 1)
        top = counts.max(axis=1)
        scored = valid & (den * top >= num * n_samples)
        out[scheme] = np.where(scored, np.array(classes, dtype=object)[counts.argmax(axis=1)], "").astype(object)
        with np.errstate(divide="ignore", invalid="ignore"):
            shares[f"{scheme}_share"] = np.where(valid, top / n_samples, np.nan)
    out.update(shares)

    feats = np.full((n_total, len(FEATURE_COLUMNS)), np.nan)
    idx = np.flatnonzero(inside)
    p = pos[idx]
    runs = np.flatnonzero(np.r_[True, p[1:] != p[:-1]])
    stops = np.r_[runs[1:], len(p)]
    acc = s[["ax", "ay", "az"]].to_numpy(dtype=np.float64)[idx]
    for a, b in zip(runs, stops):
        if valid[p[a]]:
            f = windows.window_features({"x": acc[a:b, 0], "y": acc[a:b, 1], "z": acc[a:b, 2]})
            feats[p[a]] = [f[c] for c in FEATURE_COLUMNS]
    out.update({c: feats[:, i] for i, c in enumerate(FEATURE_COLUMNS)})
    return pd.DataFrame(out, columns=COLUMNS)


def valid_windows(grid: pd.DataFrame) -> pd.DataFrame:
    """Valid windows only, in grid (time) order: consecutive rows of one
    sequence are consecutive windows."""
    return grid[grid["status"] == VALID].reset_index(drop=True)


def count_positions(grid: pd.DataFrame) -> pd.DataFrame:
    """Per dataset: window positions by status, scored windows per scheme and class."""
    rows = []
    for dataset, g in grid.groupby("dataset", sort=True):
        valid = g["status"] == VALID
        row = {"dataset": dataset, "animals": int(g["animal_id"].nunique()),
               "animal_days": int(g[["animal_id", "day"]].drop_duplicates().shape[0]),
               "stretches": int(g["stretch_id"].nunique()), "window_positions": int(len(g)),
               **{f"windows_{st}": int((g["status"] == st).sum()) for st in STATUSES}}
        seq = g.loc[valid, "sequence_id"].value_counts()
        row.update({"sequences": int(len(seq)), "sequence_length_median": float(seq.median()) if len(seq) else None,
                    "single_window_sequences": int((seq == 1).sum())})
        for scheme in SCHEMES:
            labels = g.loc[valid, scheme]
            row[f"{scheme}_unscored_valid"] = int((labels == "").sum())
            for cls in scheme_classes(scheme):
                row[f"{scheme}_scored_{cls}"] = int((labels == cls).sum())
        rows.append(row)
    return pd.DataFrame(rows)


def describe() -> dict:
    return {
        "stretch": f"samples of one animal-day (labelled or not), split at time steps > {MAX_GAP_MS} ms",
        "slot": "floor((t_rel_ms - stretch start) / 100 + 0.5): nearest 100 ms slot, halves rounded up",
        "window_slots": WINDOW_SLOTS,
        "window": "fixed, non-overlapping, from the first slot of the stretch, fully inside the stretch, "
                  "whatever the behaviour",
        "invalid": f"two samples in one slot (collision, counted) or fewer than {MIN_SAMPLES} samples",
        "min_samples": MIN_SAMPLES,
        "features": "windows.window_features on all samples present, every valid window",
        "scored": f"one class of the scheme covers >= {PURITY[0]}/{PURITY[1]} of the samples present "
                  "(unused samples count in the denominator); not the step-2 rule",
        "sequence": "consecutive valid windows of one stretch; ends at stretch end, animal-day end, "
                    "and any invalid or missing window",
        "schemes": SCHEMES,
    }
