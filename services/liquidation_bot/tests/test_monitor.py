"""Tests for the position health monitor."""

from src.models import PositionData
from src.monitor import PositionMonitor


def test_healthy_position(monitor, sample_position):
    """A well-collateralized position should not be liquidatable."""
    # collateral=10, debt=5, price_c=price_d=1e18, LT=8250
    # HF = (10 * 1e18 * 8250) / (5 * 1e18 * 10000) = 82500/50000 = 1.65
    status = monitor.check_health(sample_position)
    assert not status.is_liquidatable
    assert status.health_factor > 1.0


def test_unhealthy_position(monitor, unhealthy_position):
    """An undercollateralized position should be liquidatable."""
    # collateral=1, debt=10, price_c=price_d=1e18, LT=8250
    # HF = (1 * 1e18 * 8250) / (10 * 1e18 * 10000) = 8250/100000 = 0.0825
    status = monitor.check_health(unhealthy_position)
    assert status.is_liquidatable
    assert status.health_factor < 1.0


def test_boundary_health_factor(monitor):
    """Position exactly at LT boundary should be liquidatable (HF < 1.0)."""
    # To get HF exactly = 1.0: collateral * LT = debt * BPS
    # With LT=8250, BPS=10000: collateral * 8250 = debt * 10000
    # collateral = 10000, debt = 8250 -> HF = (10000 * 8250) / (8250 * 10000) = 1.0
    # Make it just below: debt = 8251
    position = PositionData(
        commitment="0x" + "cc" * 32,
        leaf_index=2,
        collateral_amount=10000,
        debt_amount=8251,
        collateral_asset="0x" + "cc" * 20,
        debt_asset="0x" + "dd" * 20,
        protocol_id=1,
    )
    status = monitor.check_health(position)
    assert status.is_liquidatable
    assert status.health_factor < 1.0


def test_zero_debt_not_liquidatable(monitor):
    """A position with zero debt should never be liquidatable."""
    position = PositionData(
        commitment="0x" + "dd" * 32,
        leaf_index=3,
        collateral_amount=10 * 10**18,
        debt_amount=0,
        collateral_asset="0x" + "cc" * 20,
        debt_asset="0x" + "dd" * 20,
        protocol_id=1,
    )
    status = monitor.check_health(position)
    assert not status.is_liquidatable
    assert status.health_factor == float("inf")


def test_scan_all_filters_liquidatable(monitor, sample_position, unhealthy_position):
    """scan_all() should return only liquidatable positions."""
    monitor.add_position(sample_position)
    monitor.add_position(unhealthy_position)

    liquidatable = monitor.scan_all()
    assert len(liquidatable) == 1
    assert liquidatable[0].commitment == unhealthy_position.commitment
    assert liquidatable[0].is_liquidatable


def test_add_remove_position(monitor, sample_position):
    """Adding and removing positions should update the monitoring set."""
    monitor.add_position(sample_position)
    assert len(monitor.positions) == 1

    removed = monitor.remove_position(sample_position.commitment)
    assert removed
    assert len(monitor.positions) == 0

    not_found = monitor.remove_position("nonexistent")
    assert not not_found
