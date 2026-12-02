"""Step 4: normalisation per recording day, daily time budget and EM on hand-made numbers."""

import numpy as np
import pandas as pd
import pytest

from ml.step4 import normalise, secondary

FEATURES = ["f1", "f2"]


def _valid():
    return pd.DataFrame({
        "dataset": "versluijs", "animal_id": ["a", "a", "a", "a", "b", "b"],
        "day": ["d1", "d1", "d1", "d2", "d1", "d1"],
        "f1": [1.0, 2.0, 3.0, 5.0, 10.0, 14.0],
        "f2": [7.0, 7.0, 7.0, 1.0, 0.0, 2.0],
        "class_2": ["active", "", "resting", "resting", "", "active"],
    })


# ── Normalisation ─────────────────────────────────────────────────────────────

def test_z_score_per_animal_day_with_ddof_0():
    z, zero = normalise.per_animal_day(_valid(), FEATURES)
    sd = np.std([1.0, 2.0, 3.0])  # ddof = 0
    assert np.allclose(z[:3, 0], np.array([-1.0, 0.0, 1.0]) / sd)
    assert np.allclose(z[4:, 0], [-1.0, 1.0])
    assert np.allclose(z[4:, 1], [-1.0, 1.0])


def test_std_below_1e9_sets_the_feature_to_0_and_is_counted():
    z, zero = normalise.per_animal_day(_valid(), FEATURES)
    assert np.all(z[:3, 1] == 0.0)  # f2 constant over (a, d1)
    assert np.all(z[3, :] == 0.0)   # single window: std 0 for both features
    cases = set(map(tuple, zero[["animal_id", "day", "feature"]].to_numpy()))
    assert cases == {("a", "d1", "f2"), ("a", "d2", "f1"), ("a", "d2", "f2")}


def test_normalisation_never_reads_labels():
    v = _valid()
    z1, _ = normalise.per_animal_day(v, FEATURES)
    z2, _ = normalise.per_animal_day(v.assign(class_2=["resting"] * 6, class_3="grazing"), FEATURES)
    z3, _ = normalise.per_animal_day(v.drop(columns="class_2"), FEATURES)
    assert np.array_equal(z1, z2) and np.array_equal(z1, z3)


def test_unscored_windows_enter_the_statistics():
    v = _valid()
    z_all, _ = normalise.per_animal_day(v, FEATURES)
    z_scored, _ = normalise.per_animal_day(v[v["class_2"] != ""].reset_index(drop=True), FEATURES)
    assert not np.isclose(z_all[0, 0], z_scored[0, 0])


# ── Time budget ───────────────────────────────────────────────────────────────

def _day_rows(animal, day, true_active, n, predicted_active_by_seed):
    rows = []
    for seed, k in predicted_active_by_seed.items():
        y_true = ["active"] * true_active + ["resting"] * (n - true_active)
        y_pred = ["active"] * k + ["resting"] * (n - k)
        rows += [{"tier": "T2", "dataset": "versluijs", "animal_id": animal, "day": day, "seed": seed,
                  "y_true": t, "y_pred": p} for t, p in zip(y_true, y_pred)]
    return rows


def test_time_budget_per_seed_then_mean_per_animal_day():
    pred = pd.DataFrame(
        _day_rows("a", "d1", 20, 50, {42: 25, 43: 20})     # 40 %: errors +10, 0 -> +5 pp
        + _day_rows("b", "d1", 20, 40, {42: 18, 43: 18})   # 50 %: errors -5, -5 -> -5 pp
        + _day_rows("c", "d1", 10, 39, {42: 39, 43: 39}))  # 39 scored windows: not eligible
    day, summary = secondary.time_budget(pred)
    assert day.set_index("animal_id")["error_pp"].to_dict() == pytest.approx({"a": 5.0, "b": -5.0, "c": 74.358974})
    assert day.set_index("animal_id")["eligible"].to_dict() == {"a": True, "b": True, "c": False}
    s = summary.iloc[0]
    assert s["n_animal_days"] == 2
    assert s["mae_pp"] == pytest.approx(5.0)
    assert s["bias_pp"] == pytest.approx(0.0)
    assert s["sd_pp"] == pytest.approx(np.sqrt(50.0))  # ddof = 1
    assert s["loa_low_pp"] == pytest.approx(-1.96 * np.sqrt(50.0))
    assert s["loa_high_pp"] == pytest.approx(1.96 * np.sqrt(50.0))


def test_single_animal_day_has_no_limits():
    out = secondary.agreement(np.array([3.0]))
    assert out["n_animal_days"] == 1 and out["sd_pp"] is None and out["loa_low_pp"] is None


# ── EM (RQ6) ──────────────────────────────────────────────────────────────────

def test_em_recovers_a_known_prior():
    # p(x | y) for three feature values, true prior (0.3, 0.7); window counts exactly N * prior * p(x | y).
    px_y = np.array([[0.6, 0.3, 0.1], [0.1, 0.3, 0.6]])
    prior = np.array([0.3, 0.7])
    counts = np.rint(1000 * prior[:, None] * px_y).astype(int)  # [class, x]
    post = (px_y / px_y.sum(axis=0)).T                          # posterior under a uniform training prior, [x, class]
    proba = np.repeat(post, counts.sum(axis=0), axis=0)
    est, iterations, converged = secondary.em_prior(proba)
    assert converged and iterations < 1000
    assert np.allclose(est, prior, atol=1e-4)


def test_em_stops_at_once_when_the_prior_is_already_uniform():
    est, iterations, converged = secondary.em_prior(np.array([[0.8, 0.2], [0.2, 0.8]]))
    assert converged and iterations == 1 and np.allclose(est, [0.5, 0.5])


def test_em_reports_non_convergence_at_the_iteration_limit():
    proba = np.repeat(np.array([[0.9, 0.1], [0.4, 0.6]]), [300, 700], axis=0)
    _, iterations, converged = secondary.em_prior(proba, max_iter=2)
    assert iterations == 2 and not converged
