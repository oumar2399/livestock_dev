"""Normalisation per recording day (protocol_step4.md §4).

For each (dataset, animal_id, day), each of the 12 features is replaced by
(value - mean) / std, mean and std (ddof = 0) over all valid windows of that
animal-day, scored or not. Only the key columns and the features are read:
labels never enter. A std below 1e-9 sets the feature to 0 for that
animal-day, and the case is counted.
"""

import numpy as np
import pandas as pd

from ml.step4 import grid

MIN_STD = 1e-9
GROUP_COLUMNS = grid.GROUP_COLUMNS


def per_animal_day(valid: pd.DataFrame, feature_columns=grid.FEATURE_COLUMNS, min_std: float = MIN_STD):
    """(feature matrix [window, feature] in `valid` order, table of the std < min_std cases)."""
    keys = valid[GROUP_COLUMNS]
    x = valid[list(feature_columns)].astype(np.float64)
    if x.isna().any().any():
        raise ValueError("Features contain NaN: normalise valid windows only")
    by = [keys[c] for c in GROUP_COLUMNS]
    mean = x.groupby(by, sort=False).transform("mean")
    std = np.sqrt(((x - mean) ** 2).groupby(by, sort=False).transform("mean"))  # ddof = 0
    small = (std < min_std).to_numpy()
    with np.errstate(divide="ignore", invalid="ignore"):
        z = np.where(small, 0.0, ((x - mean) / std).to_numpy())

    cases = []
    for i, j in zip(*np.nonzero(small)):
        cases.append({**{c: keys[c].iat[i] for c in GROUP_COLUMNS}, "feature": list(feature_columns)[j]})
    zero = (pd.DataFrame(cases, columns=GROUP_COLUMNS + ["feature"]).drop_duplicates()
            .reset_index(drop=True))
    return z, zero


def describe() -> dict:
    return {"group": GROUP_COLUMNS, "statistics": "mean and std (ddof = 0) over all valid windows of the "
            "animal-day, scored or not; labels never read",
            "day": "the dataset's day: Asia/Tokyo local date for Ito, the date column for Versluijs",
            "min_std": MIN_STD, "below_min_std": "feature set to 0 for that animal-day, counted"}
