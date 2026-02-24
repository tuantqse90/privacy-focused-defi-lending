"""Tests for rate limiting middleware."""

import fakeredis
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.responses import JSONResponse

from src.middleware.rate_limit import RateLimitMiddleware


def _make_app(max_requests: int = 3, window_seconds: int = 60) -> FastAPI:
    """Create a minimal FastAPI app with rate limiting."""
    redis_client = fakeredis.FakeRedis()
    test_app = FastAPI()
    test_app.add_middleware(
        RateLimitMiddleware,
        redis_client=redis_client,
        max_requests=max_requests,
        window_seconds=window_seconds,
    )

    @test_app.get("/test")
    async def test_endpoint():
        return JSONResponse({"ok": True})

    @test_app.get("/health")
    async def health():
        return JSONResponse({"status": "ok"})

    @test_app.get("/metrics")
    async def metrics():
        return JSONResponse({"metrics": True})

    return test_app


def test_requests_within_limit_pass():
    """Requests within the rate limit window should succeed."""
    app = _make_app(max_requests=5)
    client = TestClient(app)
    for _ in range(5):
        resp = client.get("/test")
        assert resp.status_code == 200


def test_exceed_limit_returns_429():
    """Exceeding the rate limit should return 429."""
    app = _make_app(max_requests=2)
    client = TestClient(app)
    # First 2 should pass
    assert client.get("/test").status_code == 200
    assert client.get("/test").status_code == 200
    # Third should be rate limited
    resp = client.get("/test")
    assert resp.status_code == 429
    assert "Rate limit exceeded" in resp.json()["error"]


def test_health_not_rate_limited():
    """/health should never be rate limited."""
    app = _make_app(max_requests=1)
    client = TestClient(app)
    # Use up the rate limit on /test
    assert client.get("/test").status_code == 200
    assert client.get("/test").status_code == 429
    # /health should still work
    for _ in range(10):
        resp = client.get("/health")
        assert resp.status_code == 200


def test_metrics_not_rate_limited():
    """/metrics should never be rate limited."""
    app = _make_app(max_requests=1)
    client = TestClient(app)
    assert client.get("/test").status_code == 200
    assert client.get("/test").status_code == 429
    for _ in range(5):
        resp = client.get("/metrics")
        assert resp.status_code == 200
