"""Prometheus metrics middleware for the indexer service."""

import time

from prometheus_client import Counter, Histogram
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

indexer_requests_total = Counter(
    "indexer_requests_total",
    "Total HTTP requests to the indexer",
    ["method", "path", "status"],
)

indexer_request_duration_seconds = Histogram(
    "indexer_request_duration_seconds",
    "HTTP request duration in seconds",
    ["method", "path"],
)

indexer_events_processed_total = Counter(
    "indexer_events_processed_total",
    "Total on-chain events processed by the indexer",
    ["event_type"],
)


class MetricsMiddleware(BaseHTTPMiddleware):
    """Starlette middleware for Prometheus request metrics."""

    async def dispatch(self, request: Request, call_next):
        start = time.time()
        response = await call_next(request)
        duration = time.time() - start

        path = request.url.path
        method = request.method

        indexer_requests_total.labels(
            method=method,
            path=path,
            status=response.status_code,
        ).inc()

        indexer_request_duration_seconds.labels(
            method=method,
            path=path,
        ).observe(duration)

        return response
