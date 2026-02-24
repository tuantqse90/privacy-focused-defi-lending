"""Tests for Prometheus metrics endpoint."""

from unittest.mock import MagicMock, patch


def test_metrics_endpoint_returns_200():
    """GET /metrics should return 200 with Prometheus metrics."""
    with patch("src.routes.relay.submit_relay_tx"):
        from src.main import app
        from fastapi.testclient import TestClient

        with TestClient(app) as client:
            resp = client.get("/metrics")
            assert resp.status_code == 200
            body = resp.text
            assert "relayer_requests_total" in body or "relayer_request_duration" in body
