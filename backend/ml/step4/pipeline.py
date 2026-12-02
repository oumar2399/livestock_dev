"""Data path, configurations, folds and predictions of protocol_step4.md §2-5, §8 (Amendment 1).

loader (hash-checked) -> [Ito: device_lp_point, inside ito_shared.load_ito]
-> harmonise(quantise) -> grid.make_grid -> [normalise per animal-day]
-> Random Forest probabilities per fold and seed -> argmax / Viterbi / forward-backward.

Windows depend only on time and labels, so quantisation on and off give the
same windows (checked). One forest per (scheme, normalisation, quantisation),
fold and seed is reused for every smoothing level (Amendment 1 item 7).
"""

import logging
import time
from dataclasses import dataclass

import numpy as np
import pandas as pd

from ml.step2 import external_datasets as ext
from ml.step2 import harmonise, ito_shared
from ml.step3 import tiers
from ml.step4 import grid, hmm, normalise

logger = logging.getLogger("ml.step4.pipeline")

ITO = "japanese_black"
VERSLUIJS = "versluijs"
DATASETS = (ITO, VERSLUIJS)  # Morales-Vargas is not used in step 4 (protocol §2)
DEFAULT_LOADERS = {ITO: ito_shared.load_ito, VERSLUIJS: ext.load_versluijs}
SCHEMES = ("class_2", "class_3")
SCHEME_LABELS = {"class_2": "2class", "class_3": "3class"}
POSITIVE = "active"  # 2-class
FEATURES = list(grid.FEATURE_COLUMNS)  # feature set A
NORMALISATIONS = ("off", "day")
SMOOTHINGS = ("off", "viterbi", "forward_backward")
SMOOTHING_LABELS = {"off": "smoothoff", "viterbi": "hmm", "forward_backward": "hmmfb"}
TIERS = ("T1", "T2")


@dataclass(frozen=True)
class Configuration:
    scheme: str          # "class_2" / "class_3"
    normalisation: str   # "off" / "day" (per recording day)
    smoothing: str       # "off" / "viterbi" / "forward_backward"
    quantise: bool = True

    @property
    def name(self) -> str:
        return (f"{SCHEME_LABELS[self.scheme]}_norm{self.normalisation}_{SMOOTHING_LABELS[self.smoothing]}"
                f"_q{'on' if self.quantise else 'off'}")

    @property
    def forest_key(self) -> tuple:
        return (self.scheme, self.normalisation, self.quantise)

    @property
    def role(self) -> str:
        if not self.quantise:
            return "sensitivity_1_quantisation_off"
        if self.smoothing == "forward_backward":
            return "sensitivity_2_forward_backward"
        return {("off", "off"): "reference", ("day", "off"): "comparison", ("off", "viterbi"): "comparison",
                ("day", "viterbi"): "descriptive_combination"}[(self.normalisation, self.smoothing)]

    def as_dict(self) -> dict:
        return {"name": self.name, "scheme": self.scheme, "normalisation": self.normalisation,
                "smoothing": self.smoothing, "quantise": self.quantise, "role": self.role}


MAIN_CONFIGS = [Configuration(s, n, m) for s in SCHEMES for n in NORMALISATIONS for m in ("off", "viterbi")]
FORWARD_BACKWARD_CONFIGS = [Configuration("class_2", n, "forward_backward") for n in NORMALISATIONS]
TIME_BUDGET_CONFIGS = [c for c in MAIN_CONFIGS if c.scheme == "class_2"]  # Amendment 1 item 6


def quantisation_off_configs(chosen) -> list:
    """Sensitivity 1, 2-class only (Amendment 1 item 3): the reference and the M2 configuration."""
    configs = [Configuration("class_2", "off", "off", False)]
    if chosen is not None:
        m2 = Configuration("class_2", chosen["normalisation"], chosen["smoothing"], False)
        if m2 != configs[0]:
            configs.append(m2)
    return configs


def exploratory(scheme: str, tier: str, dataset: str) -> bool:
    """Ito T1 in the 3-class scheme is exploratory (protocol §5)."""
    return scheme == "class_3" and tier == "T1" and dataset == ITO


# ── Data ──────────────────────────────────────────────────────────────────────

def load_all(loaders=None) -> dict:
    """{dataset: loaded object with .samples and .manifest}; each loader checks its hashes."""
    loaders = DEFAULT_LOADERS if loaders is None else loaders
    if set(loaders) != set(DATASETS):
        raise ValueError(f"Expected loaders for {DATASETS}, got {sorted(loaders)}")
    loaded = {}
    for name in DATASETS:
        started = time.time()
        obj = loaders[name]()
        names = set(obj.samples["dataset"].unique())
        if names != {name}:
            raise ValueError(f"Loader for {name} returned datasets {sorted(names)}")
        loaded[name] = obj
        logger.info("%s: %d samples loaded in %.0f s", name, len(obj.samples), time.time() - started)
    return loaded


def build_grid(loaded: dict, quantise: bool) -> pd.DataFrame:
    """All window positions of both datasets; stretch_id and sequence_id unique across datasets."""
    parts, n_stretch, n_seq = [], 0, 0
    for name in DATASETS:
        started = time.time()
        samples, _ = harmonise.harmonise(loaded[name].samples, quantise=quantise)
        g = grid.make_grid(samples)
        g["stretch_id"] += n_stretch
        g.loc[g["sequence_id"] >= 0, "sequence_id"] += n_seq
        n_stretch = int(g["stretch_id"].max()) + 1 if len(g) else n_stretch
        n_seq = int(g["sequence_id"].max()) + 1 if (g["sequence_id"] >= 0).any() else n_seq
        parts.append(g)
        logger.info("%s (quantise=%s): %d window positions in %.0f s", name, quantise, len(g), time.time() - started)
    return pd.concat(parts, ignore_index=True)


def check_same_windows(a: pd.DataFrame, b: pd.DataFrame) -> None:
    cols = grid.KEY + ["t_rel_start_ms", "n_samples", "status", "sequence_id", *SCHEMES]
    if not a[cols].reset_index(drop=True).equals(b[cols].reset_index(drop=True)):
        raise ValueError("Quantisation on and off give different windows")


def feature_matrix(valid: pd.DataFrame, normalisation: str):
    """(X [valid window, feature], table of std < 1e-9 cases or None)."""
    if normalisation == "off":
        return valid[FEATURES].to_numpy(dtype=np.float64), None
    if normalisation == "day":
        return normalise.per_animal_day(valid, FEATURES)
    raise ValueError(f"Unknown normalisation {normalisation!r}")


# ── Folds ─────────────────────────────────────────────────────────────────────

@dataclass(frozen=True)
class Fold:
    tier: str
    dataset: str       # dataset of the held-out windows
    held_out: str      # T1: animal_id; T2: dataset
    train: np.ndarray  # boolean masks over the valid-window table: every valid window
    test: np.ndarray   # of the training animals / datasets, of the held-out animal / dataset

    @property
    def key(self) -> tuple:
        return (self.tier, self.dataset, self.held_out)


def scored_table(valid: pd.DataFrame, scheme: str) -> pd.DataFrame:
    scored = valid[scheme].to_numpy(dtype=object) != ""
    lab = valid.loc[scored, ["dataset", "animal_id"]].reset_index(drop=True)
    lab["label"] = valid.loc[scored, scheme].to_numpy(dtype=object)
    return lab


def make_folds(valid: pd.DataFrame, scheme: str, classes) -> list:
    """T1 (LOAO within each dataset) and T2 (leave one dataset out), from step3.tiers on
    the scored windows (animals with no scored window are not held out), checked with
    step3.tiers.check_fold (held-out data never in training; a missing class stops the
    run: step-3 Amendment 1 item 4), then extended to all valid windows."""
    scored = valid[scheme].to_numpy(dtype=object) != ""
    lab = scored_table(valid, scheme)
    ds = valid["dataset"].to_numpy(dtype=object)
    animal = valid["animal_id"].to_numpy(dtype=object)
    folds = []
    for f in tiers.t1_folds(lab) + tiers.t2_folds(lab):
        tiers.check_fold(lab, f, classes)
        if f.tier == "T1":
            test = (ds == f.dataset) & (animal == f.held_out)
            train = (ds == f.dataset) & ~test
        else:
            test = ds == f.dataset
            train = ~test
        if not (np.array_equal(train[scored], f.train) and np.array_equal(test[scored], f.test)):
            raise ValueError(f"{f.tier} {f.held_out}: valid-window masks disagree with the scored folds")
        if (train & test).any() or set(zip(ds[train], animal[train])) & set(zip(ds[test], animal[test])):
            raise ValueError(f"{f.tier} {f.held_out}: held-out windows in training")
        if f.tier == "T2" and f.dataset in set(ds[train]):
            raise ValueError(f"T2 {f.dataset}: held-out dataset in training")
        folds.append(Fold(f.tier, f.dataset, f.held_out, train, test))
    return folds


def transitions(valid: pd.DataFrame, scheme: str, classes, folds) -> dict:
    """{fold key: {"counts", "n_stay", "n_switch", "p"}} from the training windows of each fold."""
    labels = valid[scheme].to_numpy(dtype=object)
    seq = valid["sequence_id"].to_numpy(dtype=np.int64)
    out = {}
    for f in folds:
        counts = hmm.pair_counts(labels[f.train], seq[f.train], classes)
        out[f.key] = {"counts": counts, **hmm.stay_probability(counts)}
    return out


def transition_rows(scheme: str, classes, estimates: dict, scope: str) -> list:
    rows = []
    for (tier, dataset, held_out), e in sorted(estimates.items()):
        row = {"scheme": scheme, "scope": scope, "tier": tier, "dataset": dataset, "held_out": held_out,
               "n_stay": e["n_stay"], "n_switch": e["n_switch"], "p_stay": e["p"],
               "used_by_hmm": scope == "fold training data"}
        for i, a in enumerate(classes):
            for j, b in enumerate(classes):
                row[f"n_{a}_to_{b}"] = int(e["counts"][i, j])
        rows.append(row)
    return rows


def dataset_transitions(valid: pd.DataFrame, scheme: str, classes) -> dict:
    """Descriptive pair counts over all windows of each dataset (not used by any model)."""
    labels = valid[scheme].to_numpy(dtype=object)
    seq = valid["sequence_id"].to_numpy(dtype=np.int64)
    ds = valid["dataset"].to_numpy(dtype=object)
    out = {}
    for d in DATASETS:
        m = ds == d
        counts = hmm.pair_counts(labels[m], seq[m], classes)
        out[("all", d, d)] = {"counts": counts, **hmm.stay_probability(counts)}
    return out


# ── Predictions ───────────────────────────────────────────────────────────────

def predict_probabilities(X: np.ndarray, valid: pd.DataFrame, scheme: str, classes, folds, seeds, forest) -> list:
    """One record per seed and fold: class probabilities for every valid window of the
    held-out part (rows index `valid`). Training uses the scored windows of `fold.train` only."""
    y = valid[scheme].to_numpy(dtype=object)
    scored = y != ""
    records = []
    for seed in seeds:
        for f in folds:
            train = f.train & scored
            if (train & f.test).any():
                raise ValueError(f"{f.tier} {f.held_out}: held-out windows in training")
            model = forest.build(seed).fit(X[train], y[train])
            if list(model.classes_) != list(classes):
                raise ValueError(f"{f.tier} {f.held_out}: model classes {list(model.classes_)}, expected {classes}")
            rows = np.flatnonzero(f.test)
            records.append({"tier": f.tier, "dataset": f.dataset, "held_out": f.held_out, "seed": int(seed),
                            "rows": rows, "proba": np.asarray(model.predict_proba(X[rows]), dtype=np.float64)})
    return records


def decode(records: list, valid: pd.DataFrame, smoothing: str, estimates: dict, classes) -> list:
    """Predicted class per held-out valid window, one array per record."""
    seq = valid["sequence_id"].to_numpy(dtype=np.int64)
    names = np.array(classes, dtype=object)
    out = []
    for r in records:
        if smoothing == "off":
            idx = r["proba"].argmax(axis=1)  # = RandomForestClassifier.predict
        else:
            p = estimates[(r["tier"], r["dataset"], r["held_out"])]["p"]
            idx = hmm.decode(r["proba"], seq[r["rows"]], p, smoothing)
        out.append(names[idx])
    return out


def prediction_table(records: list, decoded: list, valid: pd.DataFrame, scheme: str, scored_only: bool) -> pd.DataFrame:
    """Per-window predictions: `row` indexes `valid`; y_true is "" for unscored windows."""
    y = valid[scheme].to_numpy(dtype=object)
    animal = valid["animal_id"].to_numpy(dtype=object)
    day = valid["day"].to_numpy(dtype=object)
    parts = []
    for r, pred in zip(records, decoded):
        rows = r["rows"]
        keep = y[rows] != "" if scored_only else np.ones(len(rows), dtype=bool)
        rows = rows[keep]
        parts.append(pd.DataFrame({
            "tier": r["tier"], "dataset": r["dataset"], "held_out": r["held_out"], "seed": r["seed"],
            "row": rows, "animal_id": animal[rows], "day": day[rows], "y_true": y[rows],
            "y_pred": pred[keep]}))
    return pd.concat(parts, ignore_index=True)
