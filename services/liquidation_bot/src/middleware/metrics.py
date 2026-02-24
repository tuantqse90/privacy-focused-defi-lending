"""Prometheus metrics middleware for the liquidation bot service."""

import time

from prometheus_client import Counter, Histogram
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

liquidation_requests_total = Counter(
    "liquidation_requests_total",
    "Total HTTP requests to the liquidation bot",
    ["method", "path", "status"],
)

liquidation_request_duration_seconds = Histogram(
    "liquidation_request_duration_seconds",
    "HTTP request duration in seconds",
    ["method", "path"],
)

liquidation_attempts_total = Counter(
    "liquidation_attempts_total",
    "Total liquidation attempts by outcome",
    ["outcome"],
)


class MetricsMiddleware(BaseHTTPMiddleware):
    """Starlette middleware for Prometheus request metrics."""

    async def dispatch(self, request: Request, call_next):
        start = time.time()
        response = await call_next(request)
        duration = time.time() - start

        path = request.url.path
        method = request.method

        liquidation_requests_total.labels(
            method=method,
            path=path,
            status=response.status_code,
        ).inc()

        liquidation_request_duration_seconds.labels(
            method=method,
            path=path,
        ).observe(duration)

        return response
