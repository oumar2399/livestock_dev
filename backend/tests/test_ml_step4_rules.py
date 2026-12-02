"""Step 4: two-direction rule, choice of M2 (steps 1-5) and the 3-class display check on hand-made numbers."""

import math

import pytest

from ml.step4 import rules

GOOD = [(0.03, 0.01, 0.05), (0.02, 0.005, 0.04)]     # positive, interval excludes 0, both directions
NONE = [(0.01, -0.01, 0.03), (0.02, 0.01, 0.03)]     # one interval includes 0
WORSE = [(-0.01, -0.02, -0.005), (-0.01, -0.03, -0.001)]


def _dirs(values):
    return [{"dataset": d, "point": p, "ci_low": lo, "ci_high": hi}
            for d, (p, lo, hi) in zip(("japanese_black", "versluijs"), values)]


def _effects(norm_t2=NONE, smooth_t2=NONE, smooth_t1=NONE, comb_t2=NONE):
    return {("normalisation", "T2"): _dirs(norm_t2), ("smoothing", "T2"): _dirs(smooth_t2),
            ("smoothing", "T1"): _dirs(smooth_t1), ("combination", "T2"): _dirs(comb_t2)}


# ── Two-direction rule ────────────────────────────────────────────────────────

def test_improvement_needs_both_directions_positive_and_excluding_0():
    assert rules.two_way_rule(_dirs(GOOD))["verdict"] == rules.IMPROVEMENT
    out = rules.two_way_rule(_dirs(NONE))
    assert out["verdict"] == rules.NO_EFFECT and out["n_positive"] == 2 and out["n_interval_excludes_0"] == 1
    assert rules.two_way_rule(_dirs([(0.03, 0.01, 0.05), (-0.02, -0.03, -0.01)]))["verdict"] == rules.NO_EFFECT


def test_negative_effect_excluding_0_is_not_an_improvement():
    out = rules.two_way_rule(_dirs(WORSE))
    assert out["n_interval_excludes_0"] == 2 and out["verdict"] == rules.NO_EFFECT


def test_undefined_interval_does_not_exclude_0():
    assert rules.two_way_rule(_dirs([(0.03, math.nan, math.nan), GOOD[1]]))["verdict"] == rules.NO_EFFECT


def test_rule_needs_exactly_two_directions():
    with pytest.raises(ValueError):
        rules.two_way_rule(_dirs(GOOD)[:1])


def test_unreliable_flag_is_reported_not_used():
    dirs = _dirs(GOOD)
    dirs[0]["unreliable"] = True
    out = rules.two_way_rule(dirs)
    assert out["any_interval_unreliable"] and out["verdict"] == rules.IMPROVEMENT


# ── Choice of M2 ──────────────────────────────────────────────────────────────

def test_nothing_adopted_keeps_the_reference():
    m2 = rules.choose_m2(_effects())
    assert m2["chosen"] == {"normalisation": "off", "smoothing": "off"} and m2["status"] == "chosen"
    assert m2["steps"]["step_4"]["applies"] is False


def test_normalisation_only():
    m2 = rules.choose_m2(_effects(norm_t2=GOOD))
    assert m2["chosen"] == {"normalisation": "day", "smoothing": "off"}


def test_smoothing_by_t2_rule():
    m2 = rules.choose_m2(_effects(smooth_t2=GOOD))
    assert m2["chosen"] == {"normalisation": "off", "smoothing": "viterbi"}
    assert m2["steps"]["step_3"]["adopted_by_T1_rule"] is False


def test_smoothing_by_t1_rule_with_no_t2_point_below_minus_0_02():
    ok = rules.choose_m2(_effects(smooth_t1=GOOD, smooth_t2=[(-0.019, -0.05, 0.01), (0.0, -0.01, 0.01)]))
    assert ok["chosen"] == {"normalisation": "off", "smoothing": "viterbi"}
    assert ok["steps"]["step_3"]["adopted_by_T1_rule"]
    edge = rules.choose_m2(_effects(smooth_t1=GOOD, smooth_t2=[(-0.02, -0.05, 0.01), (0.0, -0.01, 0.01)]))
    assert edge["chosen"]["smoothing"] == "viterbi"  # -0.02 is not below -0.02
    no = rules.choose_m2(_effects(smooth_t1=GOOD, smooth_t2=[(-0.021, -0.05, 0.01), (0.05, 0.01, 0.09)]))
    assert no["chosen"] == {"normalisation": "off", "smoothing": "off"}


def test_both_adopted_and_combination_passes():
    m2 = rules.choose_m2(_effects(norm_t2=GOOD, smooth_t2=GOOD, comb_t2=GOOD))
    assert m2["chosen"] == {"normalisation": "day", "smoothing": "viterbi"}
    assert m2["steps"]["step_4"]["outcome"] == "combination kept"


def test_both_adopted_combination_fails_larger_mean_t2_gain_kept():
    larger_norm = [(0.05, 0.01, 0.09), (0.04, 0.01, 0.07)]
    m2 = rules.choose_m2(_effects(norm_t2=larger_norm, smooth_t2=GOOD, comb_t2=NONE))
    assert m2["chosen"] == {"normalisation": "day", "smoothing": "off"}
    assert m2["steps"]["step_4"]["mean_T2_gain"] == pytest.approx({"normalisation": 0.045, "smoothing": 0.025})
    m2 = rules.choose_m2(_effects(norm_t2=GOOD, smooth_t2=larger_norm, comb_t2=NONE))
    assert m2["chosen"] == {"normalisation": "off", "smoothing": "viterbi"}


def test_smoothing_adopted_by_t1_enters_the_combination_step():
    m2 = rules.choose_m2(_effects(norm_t2=GOOD, smooth_t1=GOOD, smooth_t2=[(0.01, -0.01, 0.02), (0.0, -0.01, 0.01)],
                                  comb_t2=NONE))
    assert m2["steps"]["step_4"]["applies"] is True
    assert m2["chosen"] == {"normalisation": "day", "smoothing": "off"}  # gains 0.025 vs 0.005


def test_tie_leaves_the_rule_undefined_and_no_m2():
    m2 = rules.choose_m2(_effects(norm_t2=GOOD, smooth_t2=GOOD, comb_t2=NONE))
    assert m2["chosen"] is None and m2["status"] == rules.TIE
    assert m2["steps"]["step_4"]["outcome"] == rules.TIE
    assert m2["steps"]["step_5"].startswith("no M2")


# ── 3-class display ───────────────────────────────────────────────────────────

def _t2(values):
    return [{"dataset": d, "balanced_accuracy": ba, "ci_low": lo}
            for d, (ba, lo) in zip(("japanese_black", "versluijs"), values)]


def test_display_check_thresholds():
    assert rules.display_check(_t2([(0.75, 0.70), (0.80, 0.72)]))["passes"]
    assert not rules.display_check(_t2([(0.76, 0.69), (0.80, 0.72)]))["passes"]
    assert not rules.display_check(_t2([(0.749, 0.71), (0.80, 0.72)]))["passes"]
    assert not rules.display_check(_t2([(0.80, math.nan), (0.80, 0.72)]))["passes"]
    assert rules.display_check(_t2([(0.60, 0.50), (0.90, 0.85)]))["verdict"] == "stays internal"
