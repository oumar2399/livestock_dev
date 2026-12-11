"""Firmware clip to the training range [CLIP_MIN_G, CLIP_MAX_G] g (b4_protocol.Window.add).

Pure firmware tests: they import only the deployed m5stack module, no app config.
"""

import pytest

from firmware_helpers import load_firmware

fw = load_firmware("b4_protocol")


def window_with(samples):
    window = fw.Window()
    for sample in samples:
        window.add(sample)
    return window


def test_clip_bounds_match_training_harmonisation():
    assert fw.CLIP_MIN_G == -2.048
    assert fw.CLIP_MAX_G == 2.032


def test_value_above_range_contributes_clip_max_to_max():
    window = window_with([(0.0, 0.0, 1.0), (3.0, 0.0, 1.0)])
    _, _, _, maximum = window.axes[0].values()
    assert maximum == 2.032


def test_value_below_range_contributes_clip_min_to_min():
    window = window_with([(0.0, 0.0, 1.0), (0.0, -3.0, 1.0)])
    _, _, minimum, _ = window.axes[1].values()
    assert minimum == -2.048


def test_values_inside_range_are_unchanged():
    samples = [(-2.048, 0.5, 1.0), (2.032, -0.25, 0.98), (0.123, 1.999, -2.0)]
    window = window_with(samples)
    for index, axis in enumerate(window.axes):
        values = [sample[index] for sample in samples]
        mean, _, minimum, maximum = axis.values()
        assert minimum == min(values)
        assert maximum == max(values)
        assert mean == pytest.approx(sum(values) / len(values), abs=1e-12)


@pytest.mark.parametrize("sample", [(4.001, 0.0, 1.0), (0.0, -4.5, 1.0), (0.0, 0.0, 9.0)])
def test_sample_beyond_4g_still_rejected(sample):
    window = fw.Window()
    with pytest.raises(ValueError, match="Invalid or saturated IMU sample"):
        window.add(sample)
    assert window.magnitude.n == 0
