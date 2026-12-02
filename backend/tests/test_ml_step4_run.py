"""Step 4: protocol check, folds, folders, outputs and dry run, on two small synthetic datasets.

Trees, seeds and resamples are reduced through execute()'s arguments (the
command line has no option for them); the real datasets are never read.
"""

import json
from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest

from ml.step2 import evaluate
from ml.step3 import run as step3_run
from ml.step4 import grid, pipeline, run

PROTOCOL = {"path": run.PROTOCOL_REL, "version": run.PROTOCOL_VERSION, "last_commit": "test",
            "git_blob": "test", "sha256": "test"}
BOUTS = {"moving": (0.30, 1.0), "grazing": (0.08, 0.5), "resting": (0.01, 0.1), "drinking": (0.05, 0.3), "": (0.15, 2.0)}
PER_WINDOW_COLUMNS = {"row", "y_true", "y_pred", "stretch_id", "window_index", "sequence_id", "t_rel_ms",
                      "t_rel_start_ms", "ax", "ay", "az", "p_active", "p_resting", *grid.FEATURE_COLUMNS}


def _dataset(name, tilt, seed, animals=3):
    """Per animal, one day: a stretch of 4 rounds of 45 s bouts of every base class (unlabelled
    included), then a 2 s gap and a second stretch of one round."""
    rng = np.random.default_rng(seed)
    parts = []
    for a in range(animals):
        t0 = 0
        for rounds in (4, 1):
            for _ in range(rounds):
                for base, (amp, hz) in BOUTS.items():
                    n = 450
                    t = np.arange(n) / 10
                    wave = amp * np.sin(2 * np.pi * hz * t + rng.uniform(0, 6.28))
                    parts.append(pd.DataFrame({
                        "dataset": name, "animal_id": f"{name[:2]}{a}", "day": "2026-01-01",
                        "t_rel_ms": (t0 + np.arange(n) * 100).astype(np.int64),
                        "ax": tilt[0] + wave + rng.normal(0, 0.02, n),
                        "ay": tilt[1] + 0.5 * wave + rng.normal(0, 0.02, n),
                        "az": tilt[2] + rng.normal(0, 0.02, n),
                        "base_class": base, "label_native": base.upper(), "posture": "",
                        "exclusion_reason": "" if base else "unlabeled",
                    }))
                    t0 += n * 100
            t0 += 2000
    samples = pd.concat(parts, ignore_index=True)
    return SimpleNamespace(samples=samples, manifest=[{"dataset": name, "file": "(generated)", "sha256": f"seed={seed}"}])


LOADERS = {
    "japanese_black": lambda: _dataset("japanese_black", (0.0, 0.0, -1.0), 1),
    "versluijs": lambda: _dataset("versluijs", (0.1, 0.4, 0.9), 3),
}


def _execute(work_dir, private_dir):
    return run.execute(work_dir, private_dir, PROTOCOL, ["--test"], loaders=LOADERS, seeds=(42, 43),
                       forest=evaluate.ForestConfig(n_estimators=5), n_boot=50)


@pytest.fixture(scope="module")
def finished(tmp_path_factory):
    root = tmp_path_factory.mktemp("step4")
    step3_run.run_with_folders("syn_step4", root / "results", root / "private", _execute)
    return root


@pytest.fixture(scope="module")
def valid():
    loaded = pipeline.load_all(LOADERS)
    return grid.valid_windows(pipeline.build_grid(loaded, quantise=True))


# ── Protocol check ────────────────────────────────────────────────────────────

TEXT = "# Protocol\n\n## 1. Questions\n\n## Amendment 1 — clarifications before any run (2026-11-29)\n"


def test_protocol_accepted_when_committed_with_amendment_1_last():
    run.verify_protocol(TEXT, "abc", "abc", "")


@pytest.mark.parametrize("text", [
    "# Protocol\n\n## 1. Questions\n",                                   # no amendment
    TEXT + "\n## Amendment 2 — later change\n",                           # a later amendment
    TEXT + "\n## Amendment — unnumbered\n",                               # unnumbered heading last
])
def test_protocol_refused_unless_last_amendment_is_1(text):
    with pytest.raises(SystemExit):
        run.verify_protocol(text, "abc", "abc", "")


def test_protocol_refused_when_it_differs_from_the_commit():
    with pytest.raises(SystemExit, match="committed version"):
        run.verify_protocol(TEXT, "abc", "def", "")
    with pytest.raises(SystemExit, match="committed version"):
        run.verify_protocol(TEXT, "abc", "abc", " M docs/ml/protocol_step4.md")


# ── Folds never train on held-out data ────────────────────────────────────────

class SpyForest:
    """Records the training rows (by the row-id feature) of every fit."""

    def __init__(self):
        self.fits = []

    def build(self, seed):
        spy = self

        class Model:
            def fit(self, X, y):
                spy.fits.append(X[:, 0].astype(int))
                self.classes_ = np.array(sorted(set(y)), dtype=object)
                return self

            def predict_proba(self, X):
                return np.full((len(X), len(self.classes_)), 1.0 / len(self.classes_))

        return Model()


@pytest.mark.parametrize("scheme", pipeline.SCHEMES)
def test_loao_and_t2_never_train_on_held_out_windows(valid, scheme):
    classes = grid.scheme_classes(scheme)
    folds = pipeline.make_folds(valid, scheme, classes)
    ds, animal = valid["dataset"].to_numpy(), valid["animal_id"].to_numpy()
    assert sum(f.tier == "T1" for f in folds) == 6 and sum(f.tier == "T2" for f in folds) == 2
    for f in folds:
        assert not (f.train & f.test).any()
        if f.tier == "T1":
            assert set(animal[f.test]) == {f.held_out} and set(ds[f.train]) == {f.dataset}
            assert f.held_out not in set(animal[f.train])
        else:
            assert set(ds[f.test]) == {f.dataset} and f.dataset not in set(ds[f.train])

    X = np.arange(len(valid), dtype=float)[:, None]
    spy = SpyForest()
    records = pipeline.predict_probabilities(X, valid, scheme, classes, folds, (42,), spy)
    for f, rows, r in zip(folds, spy.fits, records):
        assert not set(rows) & set(np.flatnonzero(f.test))
        assert set(rows) == set(np.flatnonzero(f.train & (valid[scheme] != "").to_numpy()))
        assert np.array_equal(r["rows"], np.flatnonzero(f.test))


def test_transition_estimates_use_training_windows_only(valid):
    classes = grid.scheme_classes("class_2")
    folds = pipeline.make_folds(valid, "class_2", classes)
    v = valid.copy()
    held = folds[0]
    labels = v["class_2"].to_numpy(dtype=object).copy()
    test_rows = np.flatnonzero(held.test & (labels != ""))
    labels[test_rows] = np.where(np.arange(len(test_rows)) % 2 == 0, "active", "resting")  # many switches
    v["class_2"] = labels
    before = pipeline.transitions(valid, "class_2", classes, [held])[held.key]
    after = pipeline.transitions(v, "class_2", classes, [held])[held.key]
    assert np.array_equal(before["counts"], after["counts"])


def test_training_fold_missing_a_class_stops_the_run(valid):
    v = valid.copy()
    only = (v["dataset"] == "versluijs") & (v["animal_id"] != "ve0") & (v["class_2"] == "resting")
    v.loc[only, "class_2"] = ""  # versluijs: resting only in ve0, so the fold holding out ve0 lacks it
    with pytest.raises(ValueError, match="absent"):
        pipeline.make_folds(v, "class_2", grid.scheme_classes("class_2"))


def test_quantisation_does_not_change_windows():
    loaded = pipeline.load_all(LOADERS)
    pipeline.check_same_windows(pipeline.build_grid(loaded, True), pipeline.build_grid(loaded, False))


# ── Folders ───────────────────────────────────────────────────────────────────

def test_existing_results_folder_is_refused(tmp_path):
    (tmp_path / "results" / "step4_v1").mkdir(parents=True)
    with pytest.raises(SystemExit, match="already exists"):
        step3_run.run_with_folders("step4_v1", tmp_path / "results", tmp_path / "private", lambda w, p: None)
    assert not (tmp_path / "private" / "step4_v1").exists()


def test_failed_run_leaves_nothing(tmp_path):
    def boom(work_dir, private_dir):
        raise RuntimeError("boom")
    with pytest.raises(RuntimeError):
        step3_run.run_with_folders("syn_fail", tmp_path / "results", tmp_path / "private", boom)
    assert list((tmp_path / "results").iterdir()) == [] and list((tmp_path / "private").iterdir()) == []


def test_dry_run_trains_and_writes_nothing(monkeypatch, capsys):
    def refuse(*args, **kwargs):
        raise AssertionError("the dry run must not write or train")
    monkeypatch.setattr(pd.DataFrame, "to_csv", refuse)
    monkeypatch.setattr(run.step2_run, "to_json", refuse)
    monkeypatch.setattr(pipeline, "predict_probabilities", refuse)
    tables = run.execute(None, None, PROTOCOL, ["--dry-run"], loaders=LOADERS, dry_run=True)
    out = capsys.readouterr().out
    assert "nothing trained, nothing written" in out
    assert set(tables) == {"windows", "eligibility", "transitions", "zero_std"}
    w = tables["windows"].set_index("dataset")
    assert (w["windows_collision"] == 0).all()
    assert (w["class_2_scored_resting"] > 0).all()


# ── Outputs ───────────────────────────────────────────────────────────────────

def _expected_configs(chosen):
    names = [c.name for c in pipeline.MAIN_CONFIGS + pipeline.FORWARD_BACKWARD_CONFIGS]
    return set(names + [c.name for c in pipeline.quantisation_off_configs(chosen)])


def test_outputs(finished):
    out = finished / "results" / "syn_step4"
    choice = json.loads((out / "m2_choice.json").read_text(encoding="utf-8"))
    configs = _expected_configs(choice["chosen"])
    assert {p.name for p in out.iterdir() if p.is_dir()} == configs
    for name in configs:
        for f in ("metrics_pooled.csv", "per_class.csv", "bootstrap_intervals.csv", "confusion_matrices.json"):
            assert (out / name / f).exists()
    for c in pipeline.TIME_BUDGET_CONFIGS:
        assert (out / c.name / "time_budget.csv").exists()
    for f in ("config.json", "run.log", "window_counts.csv", "eligibility.csv", "transition_counts.csv",
              "normalisation_zero_std.csv", "effects.csv", "decision_rule.csv", "time_budget_summary.csv",
              "rq6_em.csv", "display_3class.csv", "m2_choice.json"):
        assert (out / f).exists(), f

    config = json.loads((out / "config.json").read_text(encoding="utf-8"))
    assert config["protocol"]["version"] == "Amendment 1"
    assert "step4/run.py" in config["code_sha256"] and "step2/harmonise.py" in config["code_sha256"]
    assert set(config["data"]) == {"japanese_black", "versluijs"}

    decisions = pd.read_csv(out / "decision_rule.csv")
    assert len(decisions) == 8  # 4 rules x 2 schemes
    assert set(decisions["verdict"]) <= {"improvement in transfer", "no consistent effect"}
    rq6 = pd.read_csv(out / "rq6_em.csv")
    assert set(rq6["dataset"]) == {"japanese_black", "versluijs"} and (rq6["seed"] == "mean").sum() == 2
    budget = pd.read_csv(out / "time_budget_summary.csv")
    assert set(budget["config"]) == {c.name for c in pipeline.TIME_BUDGET_CONFIGS}
    assert set(budget["tier"]) == {"T1", "T2"}
    effects = pd.read_csv(out / "effects.csv")
    flagged = effects[(effects["scheme"] == "class_3") & (effects["tier"] == "T1")
                      & (effects["dataset"] == "japanese_black")]
    assert flagged["exploratory"].all()


def test_no_per_window_data_in_the_committed_folder(finished):
    out = finished / "results" / "syn_step4"
    files = [p for p in out.rglob("*") if p.is_file()]
    assert not [p for p in files if p.suffix in (".gz", ".pkl", ".parquet")]
    for p in files:
        if p.suffix == ".csv":
            columns = set(pd.read_csv(p, nrows=0).columns)
            assert not columns & PER_WINDOW_COLUMNS, (p, columns & PER_WINDOW_COLUMNS)


def test_private_folder_holds_predictions_and_m2(finished):
    private = finished / "private" / "syn_step4"
    choice = json.loads((finished / "results" / "syn_step4" / "m2_choice.json").read_text(encoding="utf-8"))
    for name in _expected_configs(choice["chosen"]):
        pred = pd.read_csv(private / name / "predictions.csv.gz", keep_default_na=False)
        assert {"y_true", "y_pred", "stretch_id", "window_index"} <= set(pred.columns)
        assert (pred["y_true"] == "").any()  # unscored valid windows are decoded too
    if choice["chosen"] is None:
        assert not (private / "m2").exists()
    else:
        card = json.loads((private / "m2" / "m2_card.json").read_text(encoding="utf-8"))
        assert (private / "m2" / "m2_model.pkl").exists()
        assert card["training"]["seed"] == 42 and card["classes"] == ["active", "resting"]
        assert card["configuration"]["normalisation"] == choice["chosen"]["normalisation"]
        assert "data" in card and "git" in card
