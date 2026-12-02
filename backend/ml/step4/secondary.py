"""Secondary, descriptive outcomes (protocol_step4.md §6; Amendment 1 items 5-6).

Daily time budget (2-class): for each animal-day with >= 40 scored windows,
predicted active share minus true active share among its scored windows,
computed per seed, then averaged over seeds for that animal-day. Summary per
tier and dataset: mean absolute error and mean bias (percentage points),
Bland-Altman 95 % limits = bias +/- 1.96 x SD (ddof = 1), number of animal-days.

RQ6: EM re-estimation of class proportions (Saerens et al. 2002) on the
predicted probabilities of the held-out scored windows. Training prior (in the
reweighting ratio) and starting prior are both uniform. Stops when the largest
change of the estimated prior is below 1e-6, or after 1000 iterations.
"""

import numpy as np
import pandas as pd

MIN_SCORED_WINDOWS = 40
LOA_Z = 1.96
EM_TOL = 1e-6
EM_MAX_ITER = 1000
DAY_KEY = ["tier", "dataset", "animal_id", "day"]


def time_budget(pred: pd.DataFrame, positive: str = "active", min_windows: int = MIN_SCORED_WINDOWS):
    """(per animal-day table, summary per tier and dataset) from scored-window predictions
    with columns tier, dataset, animal_id, day, seed, y_true, y_pred. Shares in percentage points."""
    p = pred.assign(true=(pred["y_true"] == positive).astype(float),
                    predicted=(pred["y_pred"] == positive).astype(float))
    by_seed = p.groupby(DAY_KEY + ["seed"], sort=True).agg(
        n=("true", "size"), true=("true", "mean"), predicted=("predicted", "mean")).reset_index()
    by_seed["error"] = by_seed["predicted"] - by_seed["true"]
    if (by_seed.groupby(DAY_KEY)["n"].nunique() != 1).any():
        raise ValueError("An animal-day has a different number of scored windows across seeds")
    day = by_seed.groupby(DAY_KEY, sort=True).agg(
        n_scored=("n", "first"), n_seeds=("seed", "size"), true_share_pp=("true", "mean"),
        predicted_share_pp=("predicted", "mean"), error_pp=("error", "mean")).reset_index()
    for c in ("true_share_pp", "predicted_share_pp", "error_pp"):
        day[c] = 100.0 * day[c]
    day["eligible"] = day["n_scored"] >= min_windows

    rows = []
    for (tier, dataset), g in day[day["eligible"]].groupby(["tier", "dataset"], sort=True):
        rows.append({"tier": tier, "dataset": dataset, **agreement(g["error_pp"].to_numpy())})
    summary = pd.DataFrame(rows, columns=["tier", "dataset", "n_animal_days", "mae_pp", "bias_pp", "sd_pp",
                                          "loa_low_pp", "loa_high_pp"])
    return day, summary


def agreement(errors: np.ndarray) -> dict:
    e = np.asarray(errors, dtype=np.float64)
    n = len(e)
    bias = float(e.mean()) if n else None
    sd = float(e.std(ddof=1)) if n > 1 else None
    return {"n_animal_days": int(n), "mae_pp": float(np.abs(e).mean()) if n else None, "bias_pp": bias,
            "sd_pp": sd, "loa_low_pp": bias - LOA_Z * sd if sd is not None else None,
            "loa_high_pp": bias + LOA_Z * sd if sd is not None else None}


def em_prior(proba: np.ndarray, train_prior=None, start_prior=None, tol: float = EM_TOL,
             max_iter: int = EM_MAX_ITER):
    """(estimated prior, iterations, converged). One iteration = one E step and one M step."""
    proba = np.asarray(proba, dtype=np.float64)
    k = proba.shape[1]
    train = np.full(k, 1.0 / k) if train_prior is None else np.asarray(train_prior, dtype=np.float64)
    prior = np.full(k, 1.0 / k) if start_prior is None else np.asarray(start_prior, dtype=np.float64)
    for it in range(1, max_iter + 1):
        w = proba * (prior / train)
        total = w.sum(axis=1, keepdims=True)
        if (total <= 0).any():
            raise ValueError("A window has zero probability under the current prior")
        new = (w / total).mean(axis=0)
        change = float(np.abs(new - prior).max())
        prior = new
        if change < tol:
            return prior, it, True
    return prior, max_iter, False


def describe() -> dict:
    return {"time_budget": {"min_scored_windows": MIN_SCORED_WINDOWS, "unit": "percentage points",
                            "order": "per seed, then mean over seeds per animal-day",
                            "limits_of_agreement": f"bias +/- {LOA_Z} x SD, SD with ddof = 1 (Amendment 1 item 5)",
                            "configurations": "the four main 2-class configurations (Amendment 1 item 6)"},
            "rq6_em": {"training_prior": "uniform", "starting_prior": "uniform", "tolerance": EM_TOL,
                       "max_iterations": EM_MAX_ITER, "input": "raw Random Forest probabilities of the held-out "
                       "scored windows, per seed; shares then averaged over seeds"}}
