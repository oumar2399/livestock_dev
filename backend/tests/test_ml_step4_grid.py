"""Step 4: device-grid windows (protocol_step4.md §3) on small hand-made sample tables."""

import numpy as np
import pandas as pd

from ml.step4 import grid


def _samples(times, bases, animal="a1", day="2026-01-01", dataset="versluijs", seed=0):
    times = np.asarray(times, dtype=np.int64)
    bases = [bases] * len(times) if isinstance(bases, str) else list(bases)
    rng = np.random.default_rng(seed)
    return pd.DataFrame({
        "dataset": dataset, "animal_id": animal, "day": day, "t_rel_ms": times,
        "ax": rng.normal(0, 0.1, len(times)), "ay": rng.normal(0, 0.1, len(times)),
        "az": rng.normal(-1, 0.1, len(times)),
        "base_class": bases, "label_native": [b.upper() for b in bases], "posture": "",
    })


def _regular(n, start=0):
    return start + 100 * np.arange(n)


# ── Slots ─────────────────────────────────────────────────────────────────────

def test_slot_rounds_to_nearest_with_halves_up():
    t = np.array([0, 49, 50, 149, 150, 250, 251])
    assert grid.slots(t, 0).tolist() == [0, 0, 1, 1, 2, 3, 3]
    # The step-3 rounding (ties to even) differs on the halves.
    assert np.rint(t / 100).astype(int).tolist() == [0, 0, 0, 1, 2, 2, 3]


def test_collision_under_halves_up_invalidates_and_is_counted():
    t = _regular(300).tolist()
    t[2] = 250  # halves up: slot 3, the slot of t = 300 (ties to even would give slot 2)
    g = grid.make_grid(_samples(t, "resting"))
    assert g["status"].tolist() == [grid.COLLISION, grid.VALID]
    assert g.loc[0, "class_2"] == "" and np.isnan(g.loc[0, "accel_x_mean"])
    assert grid.count_positions(g).loc[0, "windows_collision"] == 1


def test_half_slot_without_collision_stays_valid():
    t = _regular(150).tolist()
    t[3] = 250  # slot 3 (halves up); slot 2 keeps t = 200
    g = grid.make_grid(_samples(t, "resting"))
    assert g["status"].tolist() == [grid.VALID]
    assert g.loc[0, "n_samples"] == 150


def test_two_samples_rounding_into_one_slot_collide():
    t = _regular(150).tolist()
    t[10] = 960
    t.insert(11, 1040)  # 960 and 1040 both round to slot 10
    g = grid.make_grid(_samples(t, "resting"))
    assert g["status"].tolist() == [grid.COLLISION]


# ── Windows inside stretches ──────────────────────────────────────────────────

def test_windows_lie_fully_inside_their_stretch():
    assert len(grid.make_grid(_samples(_regular(299), "resting"))) == 1   # last slot 298 < 299
    assert len(grid.make_grid(_samples(_regular(300), "resting"))) == 2   # last slot 299


def test_gap_over_1000_ms_starts_a_new_stretch_at_slot_0():
    a = _regular(200)                      # 1 window, 50 slots left over
    b = _regular(150, start=a[-1] + 1100)  # gap 1100 ms: new stretch, its own slot 0
    g = grid.make_grid(_samples(np.r_[a, b], "resting"))
    assert g["stretch_id"].tolist() == [0, 1]
    assert g["window_index"].tolist() == [0, 0]
    assert g["t_rel_start_ms"].tolist() == [0, int(b[0])]
    assert (g["status"] == grid.VALID).all()


def test_gap_of_exactly_1000_ms_does_not_split():
    a = _regular(140)
    b = _regular(160, start=a[-1] + 1000)
    g = grid.make_grid(_samples(np.r_[a, b], "resting"))
    assert g["stretch_id"].nunique() == 1


def test_142_samples_valid_141_too_few():
    keep_142 = np.delete(_regular(150), np.arange(10, 18))  # 8 missing, 900 ms step
    keep_141 = np.delete(_regular(150), np.arange(10, 19))  # 9 missing, 1000 ms step (no split)
    g142 = grid.make_grid(_samples(keep_142, "resting"))
    g141 = grid.make_grid(_samples(keep_141, "resting"))
    assert g142["status"].tolist() == [grid.VALID] and g142.loc[0, "n_samples"] == 142
    assert g141["status"].tolist() == [grid.TOO_FEW] and g141.loc[0, "n_samples"] == 141


def test_features_are_window_features_on_all_samples_present():
    s = _samples(_regular(150), ["resting"] * 100 + [""] * 50)
    g = grid.make_grid(s)
    assert np.isclose(g.loc[0, "accel_x_mean"], s["ax"].mean())
    assert np.isclose(g.loc[0, "accel_z_std"], s["az"].std(ddof=0))
    assert np.isclose(g.loc[0, "accel_y_max"], s["ay"].max())


# ── Scoring per scheme ────────────────────────────────────────────────────────

def _one_window(bases):
    return grid.make_grid(_samples(_regular(len(bases)), bases)).iloc[0]


def test_grazing_and_moving_window_is_active_in_2class_unscored_in_3class():
    w = _one_window(["grazing"] * 75 + ["moving"] * 75)
    assert w["status"] == grid.VALID
    assert w["class_2"] == "active" and w["class_2_share"] == 1.0
    assert w["class_3"] == ""


def test_unused_samples_count_in_the_denominator():
    assert _one_window(["resting"] * 120 + [""] * 30)["class_2"] == "resting"   # exactly 0.80
    assert _one_window(["resting"] * 119 + [""] * 31)["class_2"] == ""          # 0.793
    w = _one_window([""] * 150)
    assert w["status"] == grid.VALID and w["class_2"] == "" and w["class_3"] == ""


def test_drinking_counts_in_3class_denominator_but_is_not_a_class():
    w = _one_window(["drinking"] * 150)
    assert w["class_2"] == "active" and w["class_3"] == ""
    w = _one_window(["resting"] * 119 + ["drinking"] * 31)
    assert w["class_3"] == "" and w["class_2"] == ""
    w = _one_window(["resting"] * 121 + ["drinking"] * 29)
    assert w["class_3"] == "resting"


def test_purity_uses_samples_present_not_150():
    t = np.delete(_regular(150), np.arange(10, 18))      # 142 samples
    bases = ["resting"] * 114 + [""] * 28                # 114 / 142 = 0.803 (114 / 150 = 0.76)
    g = grid.make_grid(_samples(t, bases))
    assert g.loc[0, "class_2"] == "resting"


# ── Sequences ─────────────────────────────────────────────────────────────────

def test_sequences_break_at_invalid_window_stretch_end_and_day_end():
    t = _regular(600)                                     # 4 windows
    t = np.delete(t, np.arange(310, 319))                 # window 2: 141 samples
    stretch_2 = _regular(300, start=t[-1] + 2000)         # new stretch: 2 windows
    day_1 = _samples(np.r_[t, stretch_2], "resting")
    day_2 = _samples(_regular(300), "resting", day="2026-01-02")
    g = grid.make_grid(pd.concat([day_1, day_2], ignore_index=True))
    assert g["status"].tolist() == [grid.VALID, grid.VALID, grid.TOO_FEW, grid.VALID,
                                    grid.VALID, grid.VALID, grid.VALID, grid.VALID]
    assert g["sequence_id"].tolist() == [0, 0, -1, 1, 2, 2, 3, 3]


def test_valid_windows_keep_time_order():
    t = np.delete(_regular(450), np.arange(160, 169))  # window 1: 141 samples, 1000 ms step (no split)
    v = grid.valid_windows(grid.make_grid(_samples(t, "resting")))
    assert v["window_index"].tolist() == [0, 2]
    assert v["sequence_id"].tolist() == [0, 1]
