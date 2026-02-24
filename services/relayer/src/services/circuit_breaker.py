"""Circuit breaker — Redis-backed anomaly detection with auto-pause."""

import time

import structlog

logger = structlog.get_logger()

# Redis key prefixes
_PREFIX = "circuit_breaker"
_TRIPPED_KEY = f"{_PREFIX}:tripped"
_RELAY_WINDOW_KEY = f"{_PREFIX}:relays"
_LARGE_WD_WINDOW_KEY = f"{_PREFIX}:large_withdrawals"


class CircuitBreaker:
    """Redis-backed circuit breaker for relay operations.

    Tracks:
        - Relay requests per minute
        - Large withdrawals per hour

    When thresholds are exceeded, the breaker trips and the relayer
    returns 503 until manually reset.
    """

    def __init__(
        self,
        redis_client,
        enabled: bool = False,
        max_relays_per_minute: int = 100,
        max_large_withdrawals_per_hour: int = 10,
        large_withdrawal_threshold: int = 100_000_000_000_000_000_000,
    ) -> None:
        self.redis = redis_client
        self.enabled = enabled
        self.max_relays_per_minute = max_relays_per_minute
        self.max_large_withdrawals_per_hour = max_large_withdrawals_per_hour
        self.large_withdrawal_threshold = large_withdrawal_threshold

    def is_tripped(self) -> bool:
        """Check if the circuit breaker is currently tripped."""
        if not self.enabled:
            return False
        return bool(self.redis.get(_TRIPPED_KEY))

    def trip(self, reason: str) -> None:
        """Trip the circuit breaker — all relay requests will be rejected."""
        self.redis.set(_TRIPPED_KEY, reason)
        logger.warning(
            "circuit_breaker_tripped",
            reason=reason,
        )

    def reset(self) -> None:
        """Reset the circuit breaker — resume normal operations."""
        self.redis.delete(_TRIPPED_KEY)
        logger.info("circuit_breaker_reset")

    def record_operation(self, operation: str, amount: int = 0) -> None:
        """Record an operation and check thresholds.

        Automatically trips the breaker if thresholds are exceeded.
        """
        if not self.enabled:
            return

        now = int(time.time())

        # Track relay requests per minute (60s window)
        relay_key = f"{_RELAY_WINDOW_KEY}:{now // 60}"
        count = self.redis.incr(relay_key)
        if count == 1:
            self.redis.expire(relay_key, 120)  # 2 min TTL for safety

        if count > self.max_relays_per_minute:
            self.trip(f"Relay rate exceeded: {count}/{self.max_relays_per_minute} per minute")
            return

        # Track large withdrawals per hour
        if operation == "withdraw" and amount >= self.large_withdrawal_threshold:
            wd_key = f"{_LARGE_WD_WINDOW_KEY}:{now // 3600}"
            wd_count = self.redis.incr(wd_key)
            if wd_count == 1:
                self.redis.expire(wd_key, 7200)  # 2 hour TTL for safety

            if wd_count > self.max_large_withdrawals_per_hour:
                self.trip(
                    f"Large withdrawal rate exceeded: {wd_count}/"
                    f"{self.max_large_withdrawals_per_hour} per hour"
                )
