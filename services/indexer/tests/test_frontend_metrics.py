"""Tests for frontend metrics ingestion endpoints."""

from fastapi import FastAPI
from fastapi.testclient import TestClient

from src.routes.frontend_metrics import router


def _make_app() -> FastAPI:
    app = FastAPI()
    app.include_router(router)
    return app


def test_valid_vitals_returns_200():
    with TestClient(_make_app()) as client:
        resp = client.post("/api/v1/vitals", json={"name": "LCP", "value": 1234.5, "rating": "good"})
        assert resp.status_code == 200
        assert resp.json()["status"] == "ok"


def test_invalid_vital_name_returns_422():
    with TestClient(_make_app()) as client:
        resp = client.post("/api/v1/vitals", json={"name": "UNKNOWN", "value": 100, "rating": "good"})
        assert resp.status_code == 422


def test_valid_error_returns_200():
    with TestClient(_make_app()) as client:
        resp = client.post("/api/v1/errors", json={"error_type": "TypeError", "message": "x is undefined"})
        assert resp.status_code == 200
        assert resp.json()["status"] == "ok"


def test_valid_analytics_returns_200():
    with TestClient(_make_app()) as client:
        resp = client.post("/api/v1/analytics", json={"event": "deposit_started"})
        assert resp.status_code == 200
        assert resp.json()["status"] == "ok"


def test_invalid_analytics_event_returns_422():
    with TestClient(_make_app()) as client:
        resp = client.post("/api/v1/analytics", json={"event": "hacker_event"})
        assert resp.status_code == 422


def test_missing_fields_returns_422():
    with TestClient(_make_app()) as client:
        resp = client.post("/api/v1/vitals", json={})
        assert resp.status_code == 422
