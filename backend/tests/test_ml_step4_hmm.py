"""Step 4: transition estimate, Viterbi and forward-backward against brute-force enumeration."""

import itertools

import numpy as np
import pytest

from ml.step4 import hmm


def _brute(proba, p):
    """(best path, state marginals) by enumerating every path."""
    e = hmm.emissions(proba)
    n, k = e.shape
    a = hmm.transition_matrix(p, k)
    weights = {}
    for path in itertools.product(range(k), repeat=n):
        w = e[0, path[0]] / k
        for t in range(1, n):
            w *= a[path[t - 1], path[t]] * e[t, path[t]]
        weights[path] = w
    best = max(weights, key=weights.get)
    marg = np.zeros((n, k))
    for path, w in weights.items():
        marg[np.arange(n), list(path)] += w
    return np.array(best), marg / sum(weights.values())


def test_pairs_are_consecutive_positions_both_scored():
    # A B U C in sequence 0 (U unscored), then two windows of sequence 1.
    labels = ["a", "a", "", "b", "b", "a"]
    seq = [0, 0, 0, 0, 1, 1]
    cm = hmm.pair_counts(labels, seq, ["a", "b"])
    assert cm.tolist() == [[1, 0], [1, 0]]  # (a, a) and (b, a); (a, U), (U, b) and the break are not pairs
    est = hmm.stay_probability(cm)
    assert (est["n_stay"], est["n_switch"]) == (1, 1)
    assert est["p"] == pytest.approx((1 + 1) / (1 + 1 + 2))


def test_pairs_never_cross_a_sequence_break():
    cm = hmm.pair_counts(["a", "b", "b", "a"], [0, 1, 1, 2], ["a", "b"])
    assert cm.sum() == 1 and cm[1, 1] == 1


def test_stay_probability_with_no_pairs_is_one_half():
    assert hmm.stay_probability(np.zeros((2, 2), dtype=int))["p"] == 0.5


def test_transition_matrix_one_parameter():
    a = hmm.transition_matrix(0.8, 3)
    assert np.allclose(np.diag(a), 0.8)
    assert np.allclose(a[~np.eye(3, dtype=bool)], 0.1)
    assert np.allclose(a.sum(axis=1), 1.0)


def test_emission_floor_and_renormalisation():
    e = hmm.emissions(np.array([[1.0, 0.0, 0.0]]))
    assert np.isclose(e.sum(), 1.0)
    assert e[0, 1] == pytest.approx(1e-6 / (1 + 2e-6))


def test_viterbi_smooths_an_isolated_window():
    proba = np.array([[0.9, 0.1], [0.4, 0.6], [0.9, 0.1]])
    assert hmm.decode(proba, [0, 0, 0], 0.9, "viterbi").tolist() == [0, 0, 0]
    assert hmm.decode(proba, [0, 0, 0], 0.5, "viterbi").tolist() == [0, 1, 0]  # p = 0.5: no smoothing


def test_viterbi_with_zero_probabilities_uses_the_floor():
    proba = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 0.0]])
    path = hmm.decode(proba, [0] * 4, 0.999999, "viterbi")
    best, _ = _brute(proba, 0.999999)
    assert path.tolist() == best.tolist() == [0, 0, 0, 0]  # finite logs thanks to the 1e-6 floor


@pytest.mark.parametrize("seed", range(5))
def test_viterbi_and_forward_backward_match_brute_force(seed):
    rng = np.random.default_rng(seed)
    proba = rng.dirichlet(np.ones(3), size=6)
    proba[rng.integers(0, 6), :] = [0.0, 1.0, 0.0]
    p = float(rng.uniform(0.4, 0.99))
    best, marg = _brute(proba, p)
    log_e = np.log(hmm.emissions(proba))
    log_a = np.log(hmm.transition_matrix(p, 3))
    log_pi = np.full(3, -np.log(3))
    assert hmm.viterbi(log_e, log_a, log_pi).tolist() == best.tolist()
    post = hmm.posterior(log_e, log_a, log_pi)
    assert np.allclose(post, marg)
    assert hmm.decode(proba, [0] * 6, p, "forward_backward").tolist() == marg.argmax(axis=1).tolist()


def test_decode_runs_each_sequence_separately():
    rng = np.random.default_rng(1)
    a, b = rng.dirichlet(np.ones(2), size=4), rng.dirichlet(np.ones(2), size=3)
    joint = hmm.decode(np.r_[a, b], [5] * 4 + [9] * 3, 0.95, "viterbi")
    assert joint.tolist() == (hmm.decode(a, [0] * 4, 0.95).tolist() + hmm.decode(b, [0] * 3, 0.95).tolist())


def test_decode_refuses_rows_out_of_time_order_and_invalid_windows():
    proba = np.full((3, 2), 0.5)
    with pytest.raises(ValueError, match="time order"):
        hmm.decode(proba, [0, 1, 0], 0.9)
    with pytest.raises(ValueError, match="valid windows"):
        hmm.decode(proba, [0, -1, 1], 0.9)
