"""Tests for circuit breaker service."""

import fakeredis

from src.services.circuit_breaker import CircuitBreaker


def _make_breaker(**kwargs) -> CircuitBreaker:
    """Create a circuit breaker with fakeredis."""
    redis_client = fakeredis.FakeRedis()
    defaults = {
        "redis_client": redis_client,
        "enabled": True,
        "max_relays_per_minute": 5,
        "max_large_withdrawals_per_hour": 2,
        "large_withdrawal_threshold": 100,
    }
    defaults.update(kwargs)
    return CircuitBreaker(**defaults)


def test_disabled_allows_all():
    """Disabled circuit breaker should never trip."""
    cb = _make_breaker(enabled=False)
    for _ in range(100):
        cb.record_operation("borrow", 999)
    assert cb.is_tripped() is False


def test_trips_on_excess_relays():
    """Should trip when relay rate exceeds threshold."""
    cb = _make_breaker(max_relays_per_minute=3)
    # First 3 are fine
    for _ in range(3):
        cb.record_operation("borrow", 0)
        assert cb.is_tripped() is False
    # 4th triggers the trip
    cb.record_operation("borrow", 0)
    assert cb.is_tripped() is True


def test_tripped_rejects_requests():
    """A manually tripped breaker should report as tripped."""
    cb = _make_breaker()
    assert cb.is_tripped() is False
    cb.trip("test reason")
    assert cb.is_tripped() is True


def test_reset_clears_trip():
    """Reset should clear the tripped state."""
    cb = _make_breaker()
    cb.trip("test reason")
    assert cb.is_tripped() is True
    cb.reset()
    assert cb.is_tripped() is False


def test_trips_on_large_withdrawals():
    """Should trip when large withdrawal rate exceeds threshold."""
    cb = _make_breaker(max_large_withdrawals_per_hour=2, large_withdrawal_threshold=100)
    cb.record_operation("withdraw", 200)
    assert cb.is_tripped() is False
    cb.record_operation("withdraw", 200)
    assert cb.is_tripped() is False
    cb.record_operation("withdraw", 200)
    assert cb.is_tripped() is True
