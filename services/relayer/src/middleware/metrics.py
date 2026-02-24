"""Prometheus metrics middleware for the relayer service."""

import time

from prometheus_client import Counter, Histogram
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

relayer_requests_total = Counter(
    "relayer_requests_total",
    "Total HTTP requests to the relayer",
    ["method", "path", "status"],
)

relayer_request_duration_seconds = Histogram(
    "relayer_request_duration_seconds",
    "HTTP request duration in seconds",
    ["method", "path"],
)

relayer_relay_ops_total = Counter(
    "relayer_relay_ops_total",
    "Total relay operations by type",
    ["op_type"],
)


class MetricsMiddleware(BaseHTTPMiddleware):
    """Starlette middleware for Prometheus request metrics."""

    async def dispatch(self, request: Request, call_next):
        start = time.time()
        response = await call_next(request)
        duration = time.time() - start

        path = request.url.path
        method = request.method

        relayer_requests_total.labels(
            method=method,
            path=path,
            status=response.status_code,
        ).inc()

        relayer_request_duration_seconds.labels(
            method=method,
            path=path,
        ).observe(duration)

        return response
