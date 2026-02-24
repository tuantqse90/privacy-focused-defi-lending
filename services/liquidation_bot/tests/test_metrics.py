"""Tests for Prometheus metrics endpoint."""

from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from src.main import app
from src.routes.admin import set_services


def test_metrics_endpoint_returns_200():
    """GET /metrics should return 200 with Prometheus metrics."""
    # Set up minimal mock services so the app doesn't error
    from src.monitor import PositionMonitor
    from tests.conftest import MockPriceService

    mock_ps = MockPriceService()
    mon = PositionMonitor(price_service=mock_ps)
    mock_liq = MagicMock()
    mock_liq.pending_count = 0
    mock_liq.last_poll_block = 0
    set_services(mon, mock_liq)

    with TestClient(app) as client:
        resp = client.get("/metrics")
        assert resp.status_code == 200
        body = resp.text
        assert "liquidation_requests_total" in body or "liquidation_request_duration" in body
