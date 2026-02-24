"""Tests for Prometheus metrics endpoint."""

from fastapi import FastAPI
from fastapi.testclient import TestClient
from prometheus_client import make_asgi_app

from src.middleware.metrics import MetricsMiddleware


def test_metrics_endpoint_returns_200():
    """GET /metrics should return 200 with Prometheus metrics."""
    # Create a minimal app without the full lifespan (avoids DB connection)
    test_app = FastAPI()
    test_app.add_middleware(MetricsMiddleware)
    metrics_app = make_asgi_app()
    test_app.mount("/metrics", metrics_app)

    @test_app.get("/health")
    async def health():
        return {"status": "ok"}

    with TestClient(test_app) as client:
        # Hit health first to generate metrics
        client.get("/health")
        resp = client.get("/metrics")
        assert resp.status_code == 200
        body = resp.text
        assert "indexer_requests_total" in body
