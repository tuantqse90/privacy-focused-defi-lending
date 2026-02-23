"""Position health monitor — calculates health factors and identifies liquidatable positions."""

import structlog

from src.models import HealthStatus, PositionData
from src.services.price_service import PriceService

logger = structlog.get_logger()

# Basis points denominator
BPS = 10_000

# 18-decimal precision
PRECISION = 10**18


class PositionMonitor:
    """Monitors lending positions and identifies those eligible for liquidation."""

    def __init__(self, price_service: PriceService) -> None:
        self.price_service = price_service
        self.positions: dict[str, PositionData] = {}

    def add_position(self, position: PositionData) -> None:
        """Add a position to the monitoring set."""
        self.positions[position.commitment] = position

    def remove_position(self, commitment: str) -> bool:
        """Remove a position from the monitoring set. Returns True if found."""
        return self.positions.pop(commitment, None) is not None

    def check_health(self, position: PositionData) -> HealthStatus:
        """Calculate the health factor for a single position.

        Health factor = (collateral * price_c * LT) / (debt * price_d * 1e18)
        If HF < 1.0 (i.e. < PRECISION), the position is liquidatable.
        """
        if position.debt_amount == 0:
            return HealthStatus(
                commitment=position.commitment,
                health_factor=float("inf"),
                is_liquidatable=False,
            )

        price_c = self.price_service.get_oracle_price(
            position.protocol_id, position.collateral_asset
        )
        price_d = self.price_service.get_oracle_price(
            position.protocol_id, position.debt_asset
        )
        lt = self.price_service.get_liquidation_threshold(
            position.protocol_id, position.collateral_asset
        )

        # HF = (collateral * price_c * LT) / (debt * price_d * BPS)
        numerator = position.collateral_amount * price_c * lt
        denominator = position.debt_amount * price_d * BPS

        if denominator == 0:
            health_factor = float("inf")
        else:
            health_factor = numerator / denominator

        is_liquidatable = health_factor < 1.0

        return HealthStatus(
            commitment=position.commitment,
            health_factor=round(health_factor, 6),
            is_liquidatable=is_liquidatable,
        )

    def scan_all(self) -> list[HealthStatus]:
        """Check health of all monitored positions, return only liquidatable ones."""
        liquidatable: list[HealthStatus] = []
        for position in self.positions.values():
            try:
                status = self.check_health(position)
                if status.is_liquidatable:
                    liquidatable.append(status)
            except Exception:
                logger.exception(
                    "health_check_failed", commitment=position.commitment
                )
        return liquidatable
