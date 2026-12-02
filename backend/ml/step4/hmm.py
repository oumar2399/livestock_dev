"""Hidden Markov smoothing over consecutive windows (protocol_step4.md §4, §8; Amendment 1 item 1).

- Hidden states: the classes of the scheme, in sorted order.
- Pairs: two windows at consecutive positions of one sequence, both scored.
  Input rows must be valid windows in time order (grid.valid_windows), so
  consecutive rows with the same sequence_id are consecutive windows.
- One parameter: p = (n_stay + 1) / (n_stay + n_switch + 2); every switch has
  probability (1 - p) / (K - 1). The full pair counts are reported, not used.
- Initial probabilities uniform. Emissions: Random Forest probabilities floored
  at 1e-6 and renormalised, used directly as scaled likelihoods.
- Decoding per sequence in log space: Viterbi (primary) or the argmax of the
  forward-backward posterior (sensitivity 2). Ties go to the first class in
  sorted order (numpy argmax).
"""

import numpy as np
from scipy.special import logsumexp

FLOOR = 1e-6
METHODS = ("viterbi", "forward_backward")


def pair_counts(labels, sequence_id, classes) -> np.ndarray:
    """[from, to] counts of adjacent scored pairs within one sequence ("" = unscored)."""
    labels = np.asarray(labels, dtype=object)
    seq = np.asarray(sequence_id, dtype=np.int64)
    index = {c: i for i, c in enumerate(classes)}
    a, b = labels[:-1], labels[1:]
    ok = (seq[:-1] == seq[1:]) & (seq[:-1] >= 0) & (a != "") & (b != "")
    cm = np.zeros((len(classes), len(classes)), dtype=np.int64)
    if ok.any():
        np.add.at(cm, (np.array([index[v] for v in a[ok]]), np.array([index[v] for v in b[ok]])), 1)
    return cm


def stay_probability(counts: np.ndarray) -> dict:
    n_stay = int(np.trace(counts))
    n_switch = int(counts.sum()) - n_stay
    return {"n_stay": n_stay, "n_switch": n_switch, "p": (n_stay + 1) / (n_stay + n_switch + 2)}


def transition_matrix(p: float, k: int) -> np.ndarray:
    if k < 2:
        raise ValueError("At least two states are needed")
    a = np.full((k, k), (1.0 - p) / (k - 1))
    np.fill_diagonal(a, p)
    return a


def emissions(proba: np.ndarray, floor: float = FLOOR) -> np.ndarray:
    e = np.maximum(np.asarray(proba, dtype=np.float64), floor)
    return e / e.sum(axis=1, keepdims=True)


def viterbi(log_e: np.ndarray, log_a: np.ndarray, log_pi: np.ndarray) -> np.ndarray:
    """Most probable state path of one sequence (log space)."""
    n, k = log_e.shape
    back = np.zeros((n, k), dtype=np.int64)
    delta = log_pi + log_e[0]
    for t in range(1, n):
        scores = delta[:, None] + log_a          # [previous, current]
        back[t] = scores.argmax(axis=0)
        delta = scores.max(axis=0) + log_e[t]
    path = np.empty(n, dtype=np.int64)
    path[-1] = delta.argmax()
    for t in range(n - 1, 0, -1):
        path[t - 1] = back[t, path[t]]
    return path


def posterior(log_e: np.ndarray, log_a: np.ndarray, log_pi: np.ndarray) -> np.ndarray:
    """Forward-backward state posterior [window, state] of one sequence."""
    n, k = log_e.shape
    alpha = np.empty((n, k))
    beta = np.zeros((n, k))
    alpha[0] = log_pi + log_e[0]
    for t in range(1, n):
        alpha[t] = logsumexp(alpha[t - 1][:, None] + log_a, axis=0) + log_e[t]
    for t in range(n - 2, -1, -1):
        beta[t] = logsumexp(log_a + (log_e[t + 1] + beta[t + 1])[None, :], axis=1)
    log_post = alpha + beta - logsumexp(alpha[-1])
    return np.exp(log_post)


def decode(proba: np.ndarray, sequence_id, p: float, method: str = "viterbi") -> np.ndarray:
    """Class index per window; rows in time order, one run of rows per sequence."""
    if method not in METHODS:
        raise ValueError(f"Unknown decoding {method!r}")
    seq = np.asarray(sequence_id, dtype=np.int64)
    if (seq < 0).any():
        raise ValueError("Only valid windows (sequence_id >= 0) can be decoded")
    proba = np.asarray(proba, dtype=np.float64)
    k = proba.shape[1]
    log_e = np.log(emissions(proba))
    log_a = np.log(transition_matrix(p, k))
    log_pi = np.full(k, -np.log(k))
    out = np.empty(len(seq), dtype=np.int64)
    starts = np.flatnonzero(np.r_[True, seq[1:] != seq[:-1]])
    stops = np.r_[starts[1:], len(seq)]
    if len(np.unique(seq)) != len(starts):
        raise ValueError("A sequence is split into several runs of rows: rows are not in time order")
    for a, b in zip(starts, stops):
        if method == "viterbi":
            out[a:b] = viterbi(log_e[a:b], log_a, log_pi)
        else:
            out[a:b] = posterior(log_e[a:b], log_a, log_pi).argmax(axis=1)
    return out


def describe() -> dict:
    return {"states": "classes of the scheme (sorted)",
            "pairs": "two windows at consecutive positions of one sequence, both scored (Amendment 1 item 1)",
            "stay_probability": "(n_stay + 1) / (n_stay + n_switch + 2), from the training data of each fold",
            "switch_probability": "(1 - p) / (K - 1)", "initial": "uniform",
            "emissions": f"Random Forest probabilities floored at {FLOOR}, renormalised, as scaled likelihoods",
            "decoding": "Viterbi per sequence in log space; sensitivity 2: forward-backward posterior argmax",
            "ties": "first class in sorted order"}
