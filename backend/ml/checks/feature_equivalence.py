"""Feature equivalence: firmware Window vs training window_features
(docs/ml/protocol_feature_equivalence.md). A verification of code, not a model evaluation.

Usage (from backend/):
    venv/Scripts/python.exe -m ml.checks.feature_equivalence            # full run, writes results
    venv/Scripts/python.exe -m ml.checks.feature_equivalence --dry-run  # load, grid, counts; no files

The run stops unless the protocol and m5stack/b4_protocol.py equal their committed versions.
"""

import argparse
import importlib.util
import logging
import platform
import re
import struct
import subprocess
import sys
from datetime import datetime

import numpy as np
import pandas as pd

from ml.step2 import harmonise, windows
from ml.step2.datasets import ML_DIR, sha256_file
from ml.step2.run import to_json
from ml.step3.run import run_with_folders
from ml.step4 import grid, pipeline

logger = logging.getLogger("ml.checks.feature_equivalence")

REPO = ML_DIR.parents[1]
PROTOCOL_REL = "docs/ml/protocol_feature_equivalence.md"
PROTOCOL_VERSION = "original (no amendment)"
AMENDMENT_HEADING = re.compile(r"^## Amendment\b", re.MULTILINE)
FIRMWARE_REL = "m5stack/b4_protocol.py"
RESULTS_DIR = ML_DIR / "results"
PRIVATE_DIR = ML_DIR / "results_private"
NAME = "feature_equivalence_v1"

FEATURES = list(windows.FEATURE_COLUMNS)
# Firmware order: mean, std, min, max per axis, x then y then z (b4_protocol.Window._wire_values;
# same order as app/core/binary_protocol.py:30-34). Matched to training features by name.
FIRMWARE_ORDER = [f"accel_{a}_{s}" for a in ("x", "y", "z") for s in ("mean", "std", "min", "max")]
WINDOW_SAMPLES = 150
DUMMY_IDENTITY = (1, 1577836800, None, 255)  # transport id, timestamp, no GPS, battery unknown
FEATURE_FIELDS = slice(7, 19)                # the 12 int16 features in PACKET_FORMAT "<BHIiiBB12h2H"
WIRE_FEATURES = slice(4, 16)                 # the 12 features in _wire_values(gps, battery)
TOL_BEFORE = 1e-9
TOL_AFTER = 0.0005 + 1e-12
LIMITATIONS = [
    "Verification of code, not a model evaluation: no model is trained, loaded or scored.",
    "Python on the PC uses 64-bit floats; MicroPython on the ESP32 uses 32-bit floats, so on-device "
    "rounding may differ slightly. This check covers the algorithm, not the float precision of the board.",
    "The firmware clip is not exercised: harmonised samples are already inside [-2.048, 2.032] g. "
    "It is covered by backend/tests/test_b4_protocol_clip.py.",
    "Input is the Step 4 emulation of the device (Ito low-pass and point sampling), not raw device data.",
    "Windows with 142-149 samples are encoded through Window._wire_values (encode requires 150); "
    "reported separately.",
]
CODE_FILES = ["checks/feature_equivalence.py", "step2/windows.py", "step2/harmonise.py", "step2/segments.py",
              "step2/datasets.py", "step2/ito_shared.py", "step2/external_datasets.py", "step2/run.py",
              "step3/run.py", "step4/grid.py", "step4/pipeline.py", "train_v2.py"]


# ── Provenance ────────────────────────────────────────────────────────────────

def git(*args) -> str:
    return subprocess.run(["git", *args], cwd=REPO, capture_output=True, text=True, check=True).stdout


def check_committed(rel: str) -> dict:
    """Stop unless `rel` is tracked and identical to its committed version."""
    try:
        committed = git("rev-parse", f"HEAD:{rel}").strip()
        working = git("hash-object", rel).strip()
        status = git("status", "--porcelain", "--", rel).strip()
        commit = git("log", "-1", "--format=%H", "--", rel).strip()
    except (OSError, subprocess.CalledProcessError) as e:
        raise SystemExit(f"Cannot check {rel} against git (is it committed?): {e}")
    if committed != working or status:
        raise SystemExit(f"{rel} differs from its committed version: commit it (or restore it) first")
    return {"path": rel, "last_commit": commit, "git_blob": committed, "sha256": sha256_file(REPO / rel)}


def protocol_state() -> dict:
    state = check_committed(PROTOCOL_REL)
    if AMENDMENT_HEADING.search((REPO / PROTOCOL_REL).read_text(encoding="utf-8")):
        raise SystemExit(f"{PROTOCOL_REL} has an amendment; this code implements {PROTOCOL_VERSION}")
    return {**state, "version": PROTOCOL_VERSION}


def git_state() -> dict:
    """Commit and the full list of changed paths (step2.run.git_state records only their count).
    Called before the results folders exist, so the run's own temporary folders are not listed."""
    try:
        changed = git("status", "--porcelain").splitlines()
        return {"commit": git("rev-parse", "HEAD").strip(), "dirty": bool(changed), "changed_paths": changed}
    except (OSError, subprocess.CalledProcessError):
        return {"commit": None, "dirty": None, "changed_paths": None}


def load_firmware():
    """The deployed module, unchanged (same loader as backend/tests/firmware_helpers.py)."""
    spec = importlib.util.spec_from_file_location("b4_protocol", REPO / FIRMWARE_REL)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# ── Windows ───────────────────────────────────────────────────────────────────

def window_samples(samples: pd.DataFrame, valid: pd.DataFrame):
    """Yield (row of `valid`, xyz array [n, 3]) for every valid window of one dataset.

    Window membership repeats make_grid's rules (sort, stretches at gaps > MAX_GAP_MS, grid.slots,
    window = slot // WINDOW_SLOTS). The caller checks that window_features on these samples equals
    the features make_grid stored, so any divergence stops the run.
    """
    s = samples.sort_values(grid.GROUP_COLUMNS + ["t_rel_ms"], kind="stable").reset_index(drop=True)
    group = s.groupby(grid.GROUP_COLUMNS, sort=False).ngroup().to_numpy()
    t = s["t_rel_ms"].to_numpy(dtype=np.int64)
    start = np.r_[True, (group[1:] != group[:-1]) | (np.diff(t) > grid.MAX_GAP_MS)]
    stretch = np.cumsum(start) - 1
    first = np.flatnonzero(start)
    window = grid.slots(t, t[first][stretch]) // grid.WINDOW_SLOTS
    acc = s[["ax", "ay", "az"]].to_numpy(dtype=np.float64)
    index = pd.DataFrame({"stretch_id": stretch, "window_index": window}).groupby(
        ["stretch_id", "window_index"], sort=False).indices
    for row in valid.itertuples(index=False):
        rows = index.get((row.stretch_id, row.window_index))
        if rows is None or len(rows) != row.n_samples:
            raise SystemExit(f"Window membership differs from make_grid: {row.dataset} {row.animal_id} "
                             f"{row.day} stretch {row.stretch_id} window {row.window_index}")
        yield row, acc[np.sort(rows)]


# ── Features ──────────────────────────────────────────────────────────────────

def firmware_features(fw, xyz: np.ndarray):
    """(before encoding, after encoding / 1000, path, rejection) for one window; values in FEATURES order."""
    w = fw.Window()
    try:
        for x, y, z in xyz:
            w.add((float(x), float(y), float(z)))
    except ValueError as e:
        return None, None, None, f"add: {e}"
    raw = dict(zip(FIRMWARE_ORDER, [v for axis in w.axes for v in axis.values()]))
    try:
        if len(xyz) == WINDOW_SAMPLES:
            packet = w.encode(*DUMMY_IDENTITY)
            ints, path = struct.unpack(fw.PACKET_FORMAT, packet)[FEATURE_FIELDS], "encode"
        else:
            ints, path = w._wire_values(DUMMY_IDENTITY[2], DUMMY_IDENTITY[3])[WIRE_FEATURES], "wire_values"
    except ValueError as e:
        return [raw[f] for f in FEATURES], None, None, f"encode: {e}"
    enc = dict(zip(FIRMWARE_ORDER, (v / 1000 for v in ints)))
    return [raw[f] for f in FEATURES], [enc[f] for f in FEATURES], path, None


def check_dataset(fw, samples: pd.DataFrame, valid: pd.DataFrame) -> pd.DataFrame:
    """One row per valid window: key, n_samples, path, rejection, and 12 x 3 feature values."""
    rows = []
    for row, xyz in window_samples(samples, valid):
        train = windows.window_features({"x": xyz[:, 0], "y": xyz[:, 1], "z": xyz[:, 2]})
        stored = [getattr(row, f) for f in FEATURES]
        if [train[f] for f in FEATURES] != stored:
            raise SystemExit(f"window_features differs from make_grid's stored features: {row.dataset} "
                             f"{row.animal_id} {row.day} stretch {row.stretch_id} window {row.window_index}")
        before, after, path, rejection = firmware_features(fw, xyz)
        out = {k: getattr(row, k) for k in grid.KEY}
        out.update({"n_samples": row.n_samples, "encoding_path": path, "rejection": rejection})
        for i, f in enumerate(FEATURES):
            out[f"train_{f}"] = train[f]
            out[f"fw_before_{f}"] = np.nan if before is None else before[i]
            out[f"fw_after_{f}"] = np.nan if after is None else after[i]
        rows.append(out)
    return pd.DataFrame(rows)


def summarise(per_window: pd.DataFrame):
    """(summary per dataset x feature x path, window counts per dataset)."""
    summary, counts = [], []
    for dataset, d in per_window.groupby("dataset", sort=True):
        ok = d[d["rejection"].isna()]
        for path, p in ok.groupby("encoding_path", sort=True):
            for f in FEATURES:
                before = float((p[f"fw_before_{f}"] - p[f"train_{f}"]).abs().max())
                after = float((p[f"fw_after_{f}"] - p[f"train_{f}"]).abs().max())
                summary.append({"dataset": dataset, "encoding_path": path, "feature": f, "n_windows": len(p),
                                "max_abs_diff_before_encoding_g": before,
                                "max_abs_diff_after_encoding_g": after,
                                "pass_before": before < TOL_BEFORE, "pass_after": after <= TOL_AFTER})
        rej = d["rejection"].fillna("")
        counts.append({"dataset": dataset, "windows_valid": len(d),
                       "windows_150": int((d["n_samples"] == WINDOW_SAMPLES).sum()),
                       "windows_142_149": int((d["n_samples"] < WINDOW_SAMPLES).sum()),
                       "rejected_add": int(rej.str.startswith("add:").sum()),
                       "rejected_encode": int(rej.str.startswith("encode:").sum())})
    return pd.DataFrame(summary), pd.DataFrame(counts)


# ── Run ───────────────────────────────────────────────────────────────────────

def execute(work_dir, private_dir, protocol, firmware, git_info, argv, dry_run=False) -> None:
    started = datetime.now().astimezone().isoformat(timespec="seconds")
    fw = load_firmware()
    loaded = pipeline.load_all()
    parts = []
    for name in pipeline.DATASETS:
        samples, _ = harmonise.harmonise(loaded[name].samples, quantise=True)
        valid = grid.valid_windows(grid.make_grid(samples))
        print(f"{name}: {len(valid)} valid windows "
              f"({int((valid['n_samples'] == WINDOW_SAMPLES).sum())} with 150 samples)")
        if dry_run:
            continue
        parts.append(check_dataset(fw, samples, valid))
        logger.info("%s: %d windows checked", name, len(parts[-1]))
    if dry_run:
        print("Dry run: nothing compared, nothing written.")
        return
    per_window = pd.concat(parts, ignore_index=True)
    summary, counts = summarise(per_window)
    passed = bool(summary["pass_before"].all() and summary["pass_after"].all()
                  and (counts["rejected_add"] == 0).all() and (counts["rejected_encode"] == 0).all())
    summary.to_csv(work_dir / "summary.csv", index=False)
    counts.to_csv(work_dir / "window_counts.csv", index=False)
    per_window.to_csv(private_dir / "per_window.csv.gz", index=False)
    to_json(work_dir / "config.json", {
        "kind": "verification of code, not a model evaluation",
        "started": started, "finished": datetime.now().astimezone().isoformat(timespec="seconds"),
        "command": " ".join([sys.executable, "-m", "ml.checks.feature_equivalence", *argv]),
        "protocol": protocol, "firmware": firmware, "git": git_info,
        "code_sha256": {rel: sha256_file(ML_DIR / rel) for rel in CODE_FILES},
        "data": {name: {"files": len(obj.manifest), "sha256": obj.manifest} for name, obj in loaded.items()},
        "settings": {"datasets": list(pipeline.DATASETS), "quantise": True, "windows": "all valid device-grid "
                     "windows (142-150 samples), no subset", "seed": None, "grid": grid.describe(),
                     "tolerance_before_g": TOL_BEFORE, "tolerance_after_g": TOL_AFTER,
                     "dummy_identity": list(DUMMY_IDENTITY)},
        "result": {"passed": passed, "per_window_file": f"results_private/{NAME}/per_window.csv.gz"},
        "limitations": LIMITATIONS,
        "versions": {"python": platform.python_version(), "numpy": np.__version__, "pandas": pd.__version__},
    })
    print(f"Verification {'PASSED' if passed else 'FAILED'} (criteria: protocol section 5)")


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--dry-run", action="store_true", help="load, grid and count; nothing compared or written")
    args = p.parse_args(argv)
    protocol = protocol_state()
    firmware = check_committed(FIRMWARE_REL)
    git_info = git_state()  # before the results folders exist
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s: %(message)s")
    if args.dry_run:
        execute(None, None, protocol, firmware, git_info, argv, dry_run=True)
        return 0
    run_with_folders(NAME, RESULTS_DIR, PRIVATE_DIR,
                     lambda work_dir, private_dir: execute(work_dir, private_dir, protocol, firmware,
                                                           git_info, argv))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
