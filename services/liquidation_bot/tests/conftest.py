"""Shared fixtures for liquidation bot tests."""

from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from src.models import PositionData
from src.monitor import PositionMonitor
from src.services.price_service import PriceService


class MockPriceService:
    """Mock price service returning configurable values."""

    def __init__(
        self,
        price_c: int = 10**18,
        price_d: int = 10**18,
        lt: int = 8250,
        bonus: int = 500,
        close_factor: int = 5000,
    ) -> None:
        self._price_c = price_c
        self._price_d = price_d
        self._lt = lt
        self._bonus = bonus
        self._close_factor = close_factor

    def get_oracle_price(self, protocol_id: int, asset: str) -> int:
        # Return price_c for "collateral" addresses, price_d for "debt" addresses
        if "cccc" in asset.lower():
            return self._price_c
        return self._price_d

    def get_liquidation_threshold(self, protocol_id: int, asset: str) -> int:
        return self._lt

    def get_liquidation_bonus(self, protocol_id: int, asset: str) -> int:
        return self._bonus

    def get_close_factor(self, protocol_id: int) -> int:
        return self._close_factor


@pytest.fixture
def mock_price_service() -> MockPriceService:
    return MockPriceService()


@pytest.fixture
def monitor(mock_price_service) -> PositionMonitor:
    return PositionMonitor(price_service=mock_price_service)


@pytest.fixture
def sample_position() -> PositionData:
    return PositionData(
        commitment="0x" + "aa" * 32,
        leaf_index=0,
        collateral_amount=10 * 10**18,
        debt_amount=5 * 10**18,
        collateral_asset="0x" + "cc" * 20,  # Contains "cccc" -> uses price_c
        debt_asset="0x" + "dd" * 20,
        protocol_id=1,
    )


@pytest.fixture
def unhealthy_position() -> PositionData:
    """Position with collateral barely covering debt — will be unhealthy at 82.5% LT."""
    return PositionData(
        commitment="0x" + "bb" * 32,
        leaf_index=1,
        collateral_amount=1 * 10**18,
        debt_amount=10 * 10**18,
        collateral_asset="0x" + "cc" * 20,
        debt_asset="0x" + "dd" * 20,
        protocol_id=1,
    )


@pytest.fixture
def app_client():
    """TestClient for the FastAPI app with mocked services."""
    from src.main import app
    from src.routes.admin import set_services

    mock_ps = MockPriceService()
    mon = PositionMonitor(price_service=mock_ps)

    # Create a minimal mock liquidation service
    mock_liq = MagicMock()
    mock_liq.pending_count = 0
    mock_liq.last_poll_block = 42

    set_services(mon, mock_liq)

    with TestClient(app) as client:
        yield client, mon
