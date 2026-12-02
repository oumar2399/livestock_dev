"""Decision rules of protocol_step4.md §7 (Amendment 1 item 2), exactly as written.

- Effects against the reference (normalisation off, smoothing off):
  normalisation = (on, off) - ref, smoothing = (off, HMM) - ref,
  combination = (on, HMM) - ref.
- Two-direction rule: "improvement in transfer" only if the point difference
  is positive in both directions and its interval excludes 0 in both; otherwise
  "no consistent effect". Applied to T2 (two held-out datasets) and, for
  smoothing only, separately to T1 (two datasets).
- "Positive" and every threshold use the seed-averaged point estimate. An
  interval flagged unreliable is reported; the rule itself is unchanged.
- M2 (2-class), steps 1-5; the 3-class display check on the 3-class version of
  the configuration chosen for M2.
"""

import numpy as np

from ml.step3.metrics import excludes_zero

IMPROVEMENT = "improvement in transfer"
NO_EFFECT = "no consistent effect"
TIE = "tie: rule undefined"
SMOOTHING_T2_FLOOR = -0.02
DISPLAY_MIN_BA = 0.75
DISPLAY_MIN_LOW = 0.70
REFERENCE = {"normalisation": "off", "smoothing": "off"}


def two_way_rule(directions: list) -> dict:
    """directions: two dicts with point, ci_low, ci_high (and optionally unreliable)."""
    if len(directions) != 2:
        raise ValueError(f"The rule needs two directions, got {len(directions)}")
    n_positive = sum(d["point"] > 0 for d in directions)
    n_excluding = sum(excludes_zero(d["ci_low"], d["ci_high"]) for d in directions)
    verdict = IMPROVEMENT if n_positive == 2 and n_excluding == 2 else NO_EFFECT
    return {"n_directions": 2, "n_positive": int(n_positive), "n_interval_excludes_0": int(n_excluding),
            "any_interval_unreliable": any(bool(d.get("unreliable", False)) for d in directions),
            "verdict": verdict}


def mean_gain(directions: list) -> float:
    return float(np.mean([d["point"] for d in directions]))


def choose_m2(effects: dict) -> dict:
    """effects[(comparison, tier)] = the two direction dicts, 2-class.

    Returns the verdicts of each step, the chosen configuration
    ({"normalisation", "smoothing"}) or None on a tie, and the status.
    """
    norm_t2 = two_way_rule(effects[("normalisation", "T2")])
    smooth_t2 = two_way_rule(effects[("smoothing", "T2")])
    smooth_t1 = two_way_rule(effects[("smoothing", "T1")])
    comb_t2 = two_way_rule(effects[("combination", "T2")])
    smooth_t2_min = min(d["point"] for d in effects[("smoothing", "T2")])

    norm_adopted = norm_t2["verdict"] == IMPROVEMENT
    smooth_by_t1 = smooth_t1["verdict"] == IMPROVEMENT and smooth_t2_min >= SMOOTHING_T2_FLOOR
    smooth_adopted = smooth_t2["verdict"] == IMPROVEMENT or smooth_by_t1
    steps = {
        "step_1": "start from the reference: 2-class, feature set A, no alignment",
        "step_2": {"normalisation_T2": norm_t2, "adopted": norm_adopted},
        "step_3": {"smoothing_T2": smooth_t2, "smoothing_T1": smooth_t1,
                   "smoothing_T2_min_point": smooth_t2_min, "T2_floor": SMOOTHING_T2_FLOOR,
                   "adopted_by_T1_rule": smooth_by_t1, "adopted": smooth_adopted},
    }
    status = "chosen"
    if norm_adopted and smooth_adopted:
        gains = {"normalisation": mean_gain(effects[("normalisation", "T2")]),
                 "smoothing": mean_gain(effects[("smoothing", "T2")])}
        if comb_t2["verdict"] == IMPROVEMENT:
            chosen, outcome = {"normalisation": "day", "smoothing": "viterbi"}, "combination kept"
        elif gains["normalisation"] > gains["smoothing"]:
            chosen, outcome = {"normalisation": "day", "smoothing": "off"}, "normalisation only (larger mean T2 gain)"
        elif gains["smoothing"] > gains["normalisation"]:
            chosen, outcome = {"normalisation": "off", "smoothing": "viterbi"}, "smoothing only (larger mean T2 gain)"
        else:
            chosen, outcome, status = None, TIE, TIE
        steps["step_4"] = {"applies": True, "combination_T2": comb_t2, "mean_T2_gain": gains, "outcome": outcome}
    else:
        steps["step_4"] = {"applies": False, "combination_T2": comb_t2,
                           "outcome": "not applicable: at most one option adopted"}
        chosen = {"normalisation": "day" if norm_adopted else "off",
                  "smoothing": "viterbi" if smooth_adopted else "off"}
    steps["step_5"] = ("M2 trained once on all scored windows of Ito and Versluijs (seed 42), registered as a "
                       "candidate; M0 stays deployed" if chosen else "no M2: rule undefined (Amendment 1 item 2)")
    return {"scheme": "class_2", "steps": steps, "chosen": chosen, "status": status}


def display_check(t2_directions: list) -> dict:
    """3-class display: T2 pooled BA >= 0.75 in both directions and both lower bounds >= 0.70."""
    if len(t2_directions) != 2:
        raise ValueError(f"The display check needs two T2 directions, got {len(t2_directions)}")
    ok = all(d["balanced_accuracy"] >= DISPLAY_MIN_BA and d["ci_low"] >= DISPLAY_MIN_LOW for d in t2_directions)
    return {"min_balanced_accuracy": DISPLAY_MIN_BA, "min_ci_low": DISPLAY_MIN_LOW,
            "any_interval_unreliable": any(bool(d.get("unreliable", False)) for d in t2_directions),
            "passes": bool(ok),
            "verdict": "may become a user-facing option" if ok else "stays internal"}
