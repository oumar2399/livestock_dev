"""Step 4: per-animal normalisation and temporal smoothing (docs/ml/protocol_step4.md, Amendment 1).

Usage (from backend/):
    venv/Scripts/python.exe -m ml.step4.run --dry-run   # load, grid, print counts; no training, no files
    venv/Scripts/python.exe -m ml.step4.run             # full run -> ml/results/step4_v1/

At start, docs/ml/protocol_step4.md must be identical to its committed version
and its last "## Amendment" heading must be the one this code implements
(Amendment 1); otherwise the run stops. Trees, seeds and bootstrap settings are
fixed by the protocol and have no command-line option.

Outputs: ml/results/<name>/ (aggregated results, one subfolder per
configuration) and ml/results_private/<name>/ (per-window predictions and
probabilities, the candidate model M2 and its card; git-ignored, never
published: Ito is CC BY-NC-ND 4.0). Both are refused if they exist; both are
built under a temporary name and renamed only when the run succeeds.
"""

import argparse
import logging
import pickle
import platform
import re
import subprocess
import sys
import time
from dataclasses import asdict
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd
import scipy
import sklearn

from ml.step2 import evaluate, harmonise
from ml.step2 import run as step2_run
from ml.step2.datasets import ML_DIR, sha256_file
from ml.step3 import metrics
from ml.step3 import run as step3_run
from ml.step4 import grid, hmm, normalise, pipeline, rules, secondary
from ml.step4.pipeline import DATASETS, SCHEMES, TIERS, Configuration

REPO = ML_DIR.parents[1]
PROTOCOL_REL = "docs/ml/protocol_step4.md"
PROTOCOL_AMENDMENT = 1
PROTOCOL_VERSION = f"Amendment {PROTOCOL_AMENDMENT}"
AMENDMENT_HEADING = re.compile(r"^## Amendment\b(.*)$", re.MULTILINE)
RESULTS_DIR = ML_DIR / "results"
PRIVATE_DIR = ML_DIR / "results_private"
DEFAULT_NAME = "step4_v1"
SEEDS = (42, 43, 44, 45, 46)
TREES = 200
M2_SEED = 42
COMPARISONS = {  # §7: each against the reference (normalisation off, smoothing off)
    "normalisation": ("day", "off"),
    "smoothing": ("off", "viterbi"),
    "combination": ("day", "viterbi"),
}
RULES = (("normalisation", "T2"), ("smoothing", "T2"), ("smoothing", "T1"), ("combination", "T2"))
CODE_FILES = (["step4/__init__.py", "step4/grid.py", "step4/normalise.py", "step4/hmm.py", "step4/secondary.py",
               "step4/rules.py", "step4/pipeline.py", "step4/run.py"] + list(step3_run.CODE_FILES))
NOTES = [
    "Morales-Vargas is not used in step 4 (protocol section 2).",
    "Device-grid windows (protocol section 3): step-4 numbers are not directly comparable to step-3 numbers.",
    "Ito (japanese_black) T1 in the 3-class scheme is exploratory (protocol section 5); every output row "
    "carries an `exploratory` flag.",
    "One Random Forest per (scheme, normalisation, quantisation), fold and seed; its probabilities are used "
    "for smoothing off (argmax = predict), Viterbi and forward-backward (Amendment 1 item 7).",
    "The two-direction rule is reported for both schemes; only the 2-class verdicts enter the choice of M2 "
    "(protocol section 7). An `unreliable` interval is reported as such; the rule itself is unchanged.",
    "Daily time budget: four main 2-class configurations only (Amendment 1 item 6); Ito has few animal-days, "
    "so its limits of agreement are indicative only.",
    "Random Forest probabilities are not calibrated; their use as equal-prior scaled likelihoods (HMM) and "
    "as a uniform training prior (EM) is an approximation [to verify] (protocol sections 4, 6, 9).",
    "Recording days are partial: normalisation uses the available recording of each animal-day.",
]
logger = logging.getLogger("ml.step4.run")


# ── Protocol check ────────────────────────────────────────────────────────────

def verify_protocol(text: str, committed_blob: str, working_blob: str, status: str) -> None:
    """Stop unless the protocol file is the committed one and its last amendment
    heading is the amendment implemented here."""
    if committed_blob != working_blob or status.strip():
        raise SystemExit(f"{PROTOCOL_REL} differs from its committed version: commit it (or restore it) first")
    headings = AMENDMENT_HEADING.findall(text)
    if not headings:
        raise SystemExit(f"{PROTOCOL_REL} has no amendment heading; this code implements {PROTOCOL_VERSION}")
    last = re.match(r"\s+(\d+)\b", headings[-1])
    if last is None or int(last.group(1)) != PROTOCOL_AMENDMENT:
        raise SystemExit(f"{PROTOCOL_REL}: last amendment heading is '## Amendment{headings[-1]}', "
                         f"this code implements {PROTOCOL_VERSION}")


def protocol_state() -> dict:
    def git(*args):
        return subprocess.run(["git", *args], cwd=REPO, capture_output=True, text=True, check=True).stdout.strip()
    try:
        committed = git("rev-parse", f"HEAD:{PROTOCOL_REL}")
        working = git("hash-object", PROTOCOL_REL)
        status = git("status", "--porcelain", "--", PROTOCOL_REL)
        commit = git("log", "-1", "--format=%H", "--", PROTOCOL_REL)
    except (OSError, subprocess.CalledProcessError) as e:
        raise SystemExit(f"Cannot check {PROTOCOL_REL} against git: {e}")
    path = REPO / PROTOCOL_REL
    verify_protocol(path.read_text(encoding="utf-8"), committed, working, status)
    return {"path": PROTOCOL_REL, "version": PROTOCOL_VERSION, "last_commit": commit,
            "git_blob": committed, "sha256": sha256_file(path)}


# ── Counts (also the dry run) ─────────────────────────────────────────────────

def eligibility(valid: pd.DataFrame, folds: dict, classes: dict) -> pd.DataFrame:
    """Held-out units, held-out scored windows per class and T2 training windows, per scheme, tier and dataset."""
    rows = []
    ds = valid["dataset"].to_numpy(dtype=object)
    for scheme in SCHEMES:
        y = valid[scheme].to_numpy(dtype=object)
        per_day = (valid[valid["class_2"] != ""].groupby(["dataset", "animal_id", "day"]).size()
                   if scheme == "class_2" else None)
        for tier in TIERS:
            for dataset in DATASETS:
                fs = [f for f in folds[scheme] if f.tier == tier and f.dataset == dataset]
                in_ds = ds == dataset
                row = {"scheme": scheme, "tier": tier, "dataset": dataset, "folds": len(fs),
                       "animals_evaluated": int(valid.loc[in_ds & (y != ""), "animal_id"].nunique()),
                       "exploratory": pipeline.exploratory(scheme, tier, dataset)}
                for cls in classes[scheme]:
                    row[f"held_out_{cls}"] = int((in_ds & (y == cls)).sum())
                    row[f"t2_training_{cls}"] = int((~in_ds & (y == cls)).sum()) if tier == "T2" else None
                if per_day is not None:
                    row["animal_days_ge_40_scored"] = int((per_day.loc[dataset] >= secondary.MIN_SCORED_WINDOWS).sum()
                                                         if dataset in per_day.index.get_level_values(0) else 0)
                rows.append(row)
    return pd.DataFrame(rows)


def transition_table(valid: pd.DataFrame, classes: dict, estimates: dict) -> pd.DataFrame:
    rows = []
    for scheme in SCHEMES:
        rows += pipeline.transition_rows(scheme, classes[scheme], estimates[scheme], "fold training data")
        rows += pipeline.transition_rows(scheme, classes[scheme],
                                         pipeline.dataset_transitions(valid, scheme, classes[scheme]),
                                         "whole dataset (descriptive)")
    return pd.DataFrame(rows)


def zero_std_summary(valid: pd.DataFrame, zero: pd.DataFrame, quantise: bool) -> pd.DataFrame:
    days = valid[["dataset", "animal_id", "day"]].drop_duplicates()
    return pd.DataFrame([{"quantise": quantise, "dataset": d,
                          "animal_days": int((days["dataset"] == d).sum()),
                          "features_set_to_0": int((zero["dataset"] == d).sum()),
                          "animal_days_affected": int(zero.loc[zero["dataset"] == d, ["animal_id", "day"]]
                                                      .drop_duplicates().shape[0])} for d in DATASETS])


def print_dry_run(tables: dict) -> None:
    with pd.option_context("display.max_rows", None, "display.max_columns", None, "display.width", 220):
        print("Window positions per dataset (device grid, quantisation on)")
        print(tables["windows"].set_index("dataset").T.to_string())
        print("\nEligible animals and scored windows per tier (T1: animals one at a time; T2: the whole dataset)")
        print(tables["eligibility"].to_string(index=False))
        tr = tables["transitions"]
        print("\nAdjacent scored pairs, whole dataset (descriptive)")
        print(tr[tr["tier"] == "all"].drop(columns=["tier", "held_out", "used_by_hmm"]).to_string(index=False))
        print("\nStay probability per fold (training data of the fold)")
        print(tr[tr["tier"] != "all"].groupby(["scheme", "tier", "dataset"])["p_stay"]
              .agg(["count", "min", "max"]).to_string())
        print("\nNormalisation: features with std < 1e-9 (set to 0)")
        print(tables["zero_std"].to_string(index=False))


# ── One configuration ─────────────────────────────────────────────────────────

def write_configuration(folder: Path, cfg, pred: pd.DataFrame, classes, counts_cache: dict, n_boot: int) -> dict:
    """Aggregated outputs of one configuration; returns its bootstrap inputs per (tier, dataset)."""
    folder.mkdir()
    pooled = metrics.pooled_by_seed(pred, classes)
    base = {"config": cfg.name, "config_role": cfg.role}
    rows, class_rows, matrices, boot_rows, boot = [], [], {}, [], {}
    for (tier, dataset), by_seed in sorted(pooled.items()):
        flag = pipeline.exploratory(cfg.scheme, tier, dataset)
        n_test = next(iter(by_seed.values()))["n_test"]
        for seed, m in sorted(by_seed.items()):
            rows.append({**base, "tier": tier, "dataset": dataset, "seed": str(seed), "n_test": m["n_test"],
                         "balanced_accuracy": m["balanced_accuracy"], "macro_f1": m["macro_f1"], "exploratory": flag})
        for stat in ("mean", "min", "max"):
            rows.append({**base, "tier": tier, "dataset": dataset, "seed": stat, "n_test": n_test,
                         "balanced_accuracy": metrics.seed_summary([v["balanced_accuracy"] for v in by_seed.values()])[stat],
                         "macro_f1": metrics.seed_summary([v["macro_f1"] for v in by_seed.values()])[stat],
                         "exploratory": flag})
        for cls in classes:
            row = {**base, "tier": tier, "dataset": dataset, "class": cls,
                   "support": next(iter(by_seed.values()))["per_class"][cls]["support"], "exploratory": flag}
            for metric in ("recall", "precision"):
                for stat, v in metrics.seed_summary([s["per_class"][cls][metric] for s in by_seed.values()]).items():
                    row[f"{metric}_{stat}"] = v
            class_rows.append(row)
        matrices.setdefault(tier, {})[dataset] = {str(s): m["confusion_matrix"] for s, m in sorted(by_seed.items())}

        animals, seeds, cms = metrics.animal_confusions(pred, tier, dataset, classes)
        key = (cfg.scheme, tier, dataset)
        if key not in counts_cache:
            counts_cache[key] = (animals, metrics.resample_counts(len(animals), n_boot))
        elif counts_cache[key][0] != animals:
            raise ValueError(f"{cfg.name} {tier} {dataset}: held-out animals differ between configurations")
        point = metrics.seed_summary([v["balanced_accuracy"] for v in by_seed.values()])["mean"]
        ci = metrics.interval(metrics.bootstrap_ba(cms, counts_cache[key][1]))
        boot[(tier, dataset)] = {"cms": cms, "seeds": seeds, "point": point, "interval": ci}
        boot_rows.append({**base, "tier": tier, "dataset": dataset, "n_animals": len(animals),
                          "balanced_accuracy": point, **ci, "exploratory": flag})

    pd.DataFrame(rows).to_csv(folder / "metrics_pooled.csv", index=False)
    pd.DataFrame(class_rows).to_csv(folder / "per_class.csv", index=False)
    pd.DataFrame(boot_rows).to_csv(folder / "bootstrap_intervals.csv", index=False)
    step2_run.to_json(folder / "confusion_matrices.json", {
        "config": cfg.name, "classes": list(classes), "rows": "true class", "columns": "predicted class",
        "exploratory": "japanese_black T1" if cfg.scheme == "class_3" else None, "matrices": matrices})
    return boot


def run_configuration(cfg, records, valid, estimates, classes, work_dir, private_dir, counts_cache, n_boot, budgets):
    decoded = pipeline.decode(records, valid, cfg.smoothing, estimates, classes)
    pred = pipeline.prediction_table(records, decoded, valid, cfg.scheme, scored_only=True)
    full = pipeline.prediction_table(records, decoded, valid, cfg.scheme, scored_only=False)
    keys = valid[["stretch_id", "window_index"]].to_numpy()[full["row"].to_numpy()]
    (private_dir / cfg.name).mkdir()
    full.drop(columns="row").assign(stretch_id=keys[:, 0], window_index=keys[:, 1]).to_csv(
        private_dir / cfg.name / "predictions.csv.gz", index=False)
    boot = write_configuration(work_dir / cfg.name, cfg, pred, classes, counts_cache, n_boot)
    if cfg in pipeline.TIME_BUDGET_CONFIGS:
        day, summary = secondary.time_budget(pred, pipeline.POSITIVE)
        day.insert(0, "config", cfg.name)
        day.to_csv(work_dir / cfg.name / "time_budget.csv", index=False)
        summary.insert(0, "config", cfg.name)
        summary.insert(1, "config_role", cfg.role)
        budgets.append(summary)
    logger.info("%s: evaluated", cfg.name)
    return boot


def save_probabilities(path: Path, records: list, valid: pd.DataFrame, scheme: str, classes) -> None:
    cols = ["animal_id", "day", "stretch_id", "window_index", scheme]
    parts = []
    for r in records:
        part = valid.loc[r["rows"], cols].rename(columns={scheme: "y_true"}).reset_index(drop=True)
        part.insert(0, "seed", r["seed"])
        part.insert(0, "held_out", r["held_out"])
        part.insert(0, "dataset", r["dataset"])
        part.insert(0, "tier", r["tier"])
        for i, c in enumerate(classes):
            part[f"p_{c}"] = r["proba"][:, i]
        parts.append(part)
    pd.concat(parts, ignore_index=True).to_csv(path, index=False)


# ── Comparisons, rules, secondary outcomes ────────────────────────────────────

def comparisons(boot: dict, counts_cache: dict):
    effects, decisions = [], []
    for scheme in SCHEMES:
        ref = Configuration(scheme, "off", "off").name
        rows = []
        for comparison, (norm, smooth) in COMPARISONS.items():
            new = Configuration(scheme, norm, smooth).name
            for tier in TIERS:
                for dataset in DATASETS:
                    a, b = boot[new][(tier, dataset)], boot[ref][(tier, dataset)]
                    if a["seeds"] != b["seeds"]:
                        raise ValueError("Paired configurations used different seeds")
                    diff = metrics.paired_difference(a["cms"], b["cms"], counts_cache[(scheme, tier, dataset)][1])
                    rows.append({"scheme": scheme, "comparison": comparison, "new": new, "reference": ref,
                                 "tier": tier, "dataset": dataset, "point": a["point"] - b["point"],
                                 **metrics.interval(diff),
                                 "used_by_rule": (comparison, tier) in RULES,
                                 "exploratory": pipeline.exploratory(scheme, tier, dataset)})
        effects += rows
        for comparison, tier in RULES:
            dirs = [r for r in rows if r["comparison"] == comparison and r["tier"] == tier]
            decisions.append({"scheme": scheme, "comparison": comparison, "tier": tier,
                              "new": dirs[0]["new"], "reference": ref,
                              "directions": ",".join(d["dataset"] for d in dirs),
                              **{f"point_{d['dataset']}": d["point"] for d in dirs},
                              **rules.two_way_rule(dirs),
                              "used_for_m2": scheme == "class_2",
                              "role": ("combination vs reference: used only in M2 step 4" if comparison == "combination"
                                       else "effect vs reference"),
                              "exploratory": any(d["exploratory"] for d in dirs)})
    return pd.DataFrame(effects), pd.DataFrame(decisions)


def m2_inputs(effects: pd.DataFrame) -> dict:
    e = effects[effects["scheme"] == "class_2"]
    out = {}
    for comparison, tier in RULES:
        part = e[(e["comparison"] == comparison) & (e["tier"] == tier)]
        out[(comparison, tier)] = [part[part["dataset"] == d].iloc[0].to_dict() for d in DATASETS]
    return out


def display_check(chosen, boot: dict) -> dict:
    if chosen is None:
        return {"evaluated": False, "reason": "no configuration chosen for M2 (tie: rule undefined)"}
    cfg = Configuration("class_3", chosen["normalisation"], chosen["smoothing"])
    dirs = [{"dataset": d, "balanced_accuracy": boot[cfg.name][("T2", d)]["point"],
             **boot[cfg.name][("T2", d)]["interval"]} for d in DATASETS]
    return {"evaluated": True, "config": cfg.name, "directions": dirs, **rules.display_check(dirs)}


def rq6_table(records: list, valid: pd.DataFrame, classes) -> pd.DataFrame:
    """2-class, T2, reference configuration: true, predicted and EM-estimated active share."""
    y = valid["class_2"].to_numpy(dtype=object)
    a = list(classes).index(pipeline.POSITIVE)
    rows = []
    for r in records:
        if r["tier"] != "T2":
            continue
        scored = y[r["rows"]] != ""
        proba = r["proba"][scored]
        prior, iterations, converged = secondary.em_prior(proba)
        rows.append({"dataset": r["dataset"], "trained_on": "+".join(d for d in DATASETS if d != r["dataset"]),
                     "seed": str(r["seed"]), "n_scored": int(scored.sum()),
                     "true_share": float(np.mean(y[r["rows"]][scored] == pipeline.POSITIVE)),
                     "predicted_share": float(np.mean(proba.argmax(axis=1) == a)),
                     "em_share": float(prior[a]), "em_iterations": int(iterations), "em_converged": bool(converged)})
    seeds = pd.DataFrame(rows)
    means = []
    for dataset, g in seeds.groupby("dataset", sort=True):
        means.append({"dataset": dataset, "trained_on": g["trained_on"].iat[0], "seed": "mean",
                      "n_scored": int(g["n_scored"].iat[0]), "true_share": g["true_share"].mean(),
                      "predicted_share": g["predicted_share"].mean(), "em_share": g["em_share"].mean(),
                      "em_iterations": int(g["em_iterations"].max()), "em_converged": bool(g["em_converged"].all())})
    out = pd.concat([seeds, pd.DataFrame(means)], ignore_index=True)
    out["predicted_minus_true"] = out["predicted_share"] - out["true_share"]
    out["em_minus_true"] = out["em_share"] - out["true_share"]
    out.insert(0, "config", Configuration("class_2", "off", "off").name)
    return out


# ── M2 ────────────────────────────────────────────────────────────────────────

def train_m2(chosen: dict, valid: pd.DataFrame, X: np.ndarray, forest, folder: Path, provenance: dict) -> dict:
    """Train M2 once on all scored 2-class windows of both datasets (seed 42); save model and card."""
    cfg = Configuration("class_2", chosen["normalisation"], chosen["smoothing"])
    classes = grid.scheme_classes("class_2")
    y = valid["class_2"].to_numpy(dtype=object)
    scored = y != ""
    model = forest.build(M2_SEED).fit(X[scored], y[scored])
    if list(model.classes_) != classes:
        raise ValueError(f"M2 classes {list(model.classes_)}, expected {classes}")
    transition = None
    if cfg.smoothing != "off":
        counts = hmm.pair_counts(y, valid["sequence_id"].to_numpy(), classes)
        transition = {**hmm.stay_probability(counts), "counts": counts.tolist(), "classes": classes}
    folder.mkdir()
    model_path = folder / "m2_model.pkl"
    with open(model_path, "wb") as f:
        pickle.dump({"model": model, "feature_columns": pipeline.FEATURES, "classes": classes,
                     "configuration": cfg.as_dict(), "transition": transition}, f, protocol=pickle.HIGHEST_PROTOCOL)
    per = valid[scored].groupby(["dataset", "class_2"]).size()
    card = {
        "name": "M2 candidate (step 4)", "status": "candidate; M0 stays deployed (decision of 2026-10-26)",
        "configuration": cfg.as_dict(), "features": pipeline.FEATURES, "feature_set": "A (12 device features)",
        "classes": classes,
        "normalisation": normalise.describe() if cfg.normalisation == "day" else "off",
        "smoothing": {**hmm.describe(), "transition": transition} if transition else "off",
        "training": {"windows": "all scored 2-class device-grid windows of Ito and Versluijs, quantisation on",
                     "n_windows": int(scored.sum()),
                     "per_dataset_class": {f"{d}/{c}": int(n) for (d, c), n in per.items()},
                     "seed": M2_SEED, "forest": {**asdict(forest), "random_state": M2_SEED, "n_jobs": -1}},
        "model_file": model_path.name, "model_sha256": sha256_file(model_path),
        "licence": "Ito is CC BY-NC-ND 4.0: the model is not published; kept in the git-ignored results_private",
        **provenance,
    }
    step2_run.to_json(folder / "m2_card.json", card)
    logger.info("M2 (%s) trained on %d windows", cfg.name, int(scored.sum()))
    return {"config": cfg.name, "n_windows": int(scored.sum()), "model_sha256": card["model_sha256"],
            "transition": transition}


# ── Run ───────────────────────────────────────────────────────────────────────

def execute(work_dir, private_dir, protocol: dict, argv, loaders=None, seeds=SEEDS, forest=None,
            n_boot=metrics.N_BOOT, dry_run=False):
    started = datetime.now().astimezone()
    timings = {}
    t = time.time()
    loaded = pipeline.load_all(loaders)
    timings["load_s"] = round(time.time() - t)
    t = time.time()
    grid_on = pipeline.build_grid(loaded, quantise=True)
    valid = grid.valid_windows(grid_on)
    classes = {s: grid.scheme_classes(s) for s in SCHEMES}
    for s in SCHEMES:
        present = sorted(set(valid[s]) - {""})
        if present != classes[s]:
            raise ValueError(f"{s}: scored classes {present}, expected {classes[s]}")
    folds = {s: pipeline.make_folds(valid, s, classes[s]) for s in SCHEMES}
    estimates = {s: pipeline.transitions(valid, s, classes[s], folds[s]) for s in SCHEMES}
    features = {"off": pipeline.feature_matrix(valid, "off")[0]}
    features["day"], zero_on = pipeline.feature_matrix(valid, "day")
    timings["windows_s"] = round(time.time() - t)
    tables = {"windows": grid.count_positions(grid_on), "eligibility": eligibility(valid, folds, classes),
              "transitions": transition_table(valid, classes, estimates),
              "zero_std": zero_std_summary(valid, zero_on, True)}
    if dry_run:
        print_dry_run(tables)
        print(f"\nLoad {timings['load_s']} s, windowing {timings['windows_s']} s; nothing trained, nothing written.")
        return tables

    forest = forest or evaluate.ForestConfig(n_estimators=TREES)
    tables["windows"].to_csv(work_dir / "window_counts.csv", index=False)
    tables["eligibility"].to_csv(work_dir / "eligibility.csv", index=False)
    tables["transitions"].to_csv(work_dir / "transition_counts.csv", index=False)
    (private_dir / "probabilities").mkdir()
    boot, counts_cache, budgets, rq6 = {}, {}, [], None

    t = time.time()
    for scheme in SCHEMES:
        for norm in pipeline.NORMALISATIONS:
            started_key = time.time()
            records = pipeline.predict_probabilities(features[norm], valid, scheme, classes[scheme],
                                                     folds[scheme], seeds, forest)
            logger.info("%s norm=%s: %d folds x %d seeds trained in %.0f s", scheme, norm, len(folds[scheme]),
                        len(seeds), time.time() - started_key)
            save_probabilities(private_dir / "probabilities" / f"{pipeline.SCHEME_LABELS[scheme]}_norm{norm}_qon.csv.gz",
                               records, valid, scheme, classes[scheme])
            for cfg in pipeline.MAIN_CONFIGS + pipeline.FORWARD_BACKWARD_CONFIGS:
                if cfg.forest_key == (scheme, norm, True):
                    boot[cfg.name] = run_configuration(cfg, records, valid, estimates[scheme], classes[scheme],
                                                       work_dir, private_dir, counts_cache, n_boot, budgets)
            if (scheme, norm) == ("class_2", "off"):
                rq6 = rq6_table(records, valid, classes["class_2"])
    timings["main_s"] = round(time.time() - t)

    effects, decisions = comparisons(boot, counts_cache)
    m2 = rules.choose_m2(m2_inputs(effects))
    display = display_check(m2["chosen"], boot)

    # Sensitivity 1: quantisation off, 2-class (Amendment 1 item 3); same windows, other features.
    t = time.time()
    grid_off = pipeline.build_grid(loaded, quantise=False)
    pipeline.check_same_windows(grid_on, grid_off)
    valid_off = grid.valid_windows(grid_off)
    zero_off = None
    sensitivity = pipeline.quantisation_off_configs(m2["chosen"])
    for norm in sorted({c.normalisation for c in sensitivity}):
        X_off, zero = pipeline.feature_matrix(valid_off, norm)
        if zero is not None:
            zero_off = zero
        records = pipeline.predict_probabilities(X_off, valid_off, "class_2", classes["class_2"],
                                                 folds["class_2"], seeds, forest)
        save_probabilities(private_dir / "probabilities" / f"2class_norm{norm}_qoff.csv.gz",
                           records, valid_off, "class_2", classes["class_2"])
        for cfg in sensitivity:
            if cfg.normalisation == norm:
                boot[cfg.name] = run_configuration(cfg, records, valid_off, estimates["class_2"], classes["class_2"],
                                                   work_dir, private_dir, counts_cache, n_boot, budgets)
    timings["sensitivity_quantisation_off_s"] = round(time.time() - t)

    zero_std = tables["zero_std"]
    if zero_off is not None:
        zero_std = pd.concat([zero_std, zero_std_summary(valid_off, zero_off, False)], ignore_index=True)
    zero_std.to_csv(work_dir / "normalisation_zero_std.csv", index=False)
    effects.to_csv(work_dir / "effects.csv", index=False)
    decisions.to_csv(work_dir / "decision_rule.csv", index=False)
    pd.concat(budgets, ignore_index=True).to_csv(work_dir / "time_budget_summary.csv", index=False)
    rq6.to_csv(work_dir / "rq6_em.csv", index=False)
    pd.DataFrame([{k: v for k, v in display.items() if k != "directions"}]).to_csv(
        work_dir / "display_3class.csv", index=False)

    data = {name: {"files": len(obj.manifest), "sha256": obj.manifest,
                   **({"hash_check": obj.hash_check} if hasattr(obj, "hash_check") else {}),
                   **({"preprocess": obj.preprocess} if hasattr(obj, "preprocess") else {})}
            for name, obj in loaded.items()}
    git = step2_run.git_state()
    m2_model = None
    if m2["chosen"] is not None:
        t = time.time()
        m2_model = train_m2(m2["chosen"], valid, features[m2["chosen"]["normalisation"]], forest,
                            private_dir / "m2", {"protocol": protocol, "git": git, "data": data,
                                                 "code_sha256": {rel: sha256_file(ML_DIR / rel) for rel in CODE_FILES}})
        timings["m2_s"] = round(time.time() - t)
    step2_run.to_json(work_dir / "m2_choice.json", {
        **m2, "m2": ({"config": m2_model["config"], "n_windows": m2_model["n_windows"],
                      "model_sha256": m2_model["model_sha256"],
                      "stored": "ml/results_private/<name>/m2/ (git-ignored, not published)"}
                     if m2_model else None),
        "display_3class": display})

    step2_run.to_json(work_dir / "config.json", {
        "started": started.isoformat(timespec="seconds"),
        "finished": datetime.now().astimezone().isoformat(timespec="seconds"),
        "command": " ".join(["python -m ml.step4.run", *argv]),
        "protocol": protocol,
        "git": git,
        "code_sha256": {rel: sha256_file(ML_DIR / rel) for rel in CODE_FILES},
        "data": data,
        "settings": {
            "configurations": [c.as_dict() for c in
                               pipeline.MAIN_CONFIGS + pipeline.FORWARD_BACKWARD_CONFIGS + sensitivity],
            "comparisons": {k: {"new": {"normalisation": v[0], "smoothing": v[1]}, "reference": rules.REFERENCE}
                            for k, v in COMPARISONS.items()},
            "features": pipeline.FEATURES,
            "forest": {**asdict(forest), "random_state": list(seeds), "n_jobs": -1},
            "forest_reuse": "one forest per (scheme, normalisation, quantisation), fold and seed (Amendment 1 item 7)",
            "seeds": list(seeds),
            "tiers": {"T1": "leave one animal out within each dataset (animals with a scored window)",
                      "T2": "leave one dataset out: train on the other dataset"},
            "bootstrap": {"n_resamples": n_boot, "rng": f"numpy default_rng({metrics.BOOT_SEED}) per (scheme, tier, dataset)",
                          "unit": "held-out animal", "percentiles": list(metrics.PERCENTILES), "paired": True,
                          "discard": "resample without a window of some class (step-3 Amendment 1 item 1)",
                          "unreliable_if_discarded_share_above": metrics.UNRELIABLE_SHARE},
            "harmonise": {"quantise_on": harmonise.settings(True), "quantise_off": harmonise.settings(False)},
            "windows": grid.describe(),
            "normalisation": normalise.describe(),
            "smoothing": hmm.describe(),
            "secondary": secondary.describe(),
            "decision_rule": {
                "two_directions": "improvement in transfer only if the difference is positive in both directions "
                                  "and its interval excludes 0 in both (protocol section 7)",
                "applied_to": [f"{c} {t}" for c, t in RULES],
                "m2_smoothing_t2_floor": rules.SMOOTHING_T2_FLOOR,
                "display_3class": {"min_balanced_accuracy": rules.DISPLAY_MIN_BA, "min_ci_low": rules.DISPLAY_MIN_LOW},
                "tie": "rule undefined, no M2 (Amendment 1 item 2)"},
        },
        "notes": NOTES,
        "timings": timings,
        "versions": {"python": platform.python_version(), "numpy": np.__version__, "pandas": pd.__version__,
                     "scipy": scipy.__version__, "scikit-learn": sklearn.__version__},
        "outputs": "aggregated results only; per-window predictions, probabilities and M2 in "
                   "ml/results_private/<name>/ (git-ignored)",
    })
    return tables


def parse_args(argv):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--name", default=DEFAULT_NAME, help="results folder name: lowercase letters, digits, _")
    p.add_argument("--dry-run", action="store_true", help="load and window everything, print counts; no training")
    return p.parse_args(argv)


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    args = parse_args(argv)
    protocol = protocol_state()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s: %(message)s")  # console progress
    if args.dry_run:
        execute(None, None, protocol, argv, dry_run=True)
        return 0
    step3_run.run_with_folders(args.name, RESULTS_DIR, PRIVATE_DIR,
                               lambda work_dir, private_dir: execute(work_dir, private_dir, protocol, argv))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
