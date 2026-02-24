"""Redis sliding window rate limiter middleware."""

import hashlib
import time

import structlog
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

logger = structlog.get_logger()


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Rate limits requests using a sliding window counter stored in Redis.

    Client identifiers are hashed for privacy -- raw IPs are never stored or logged.
    """

    def __init__(
        self,
        app,
        redis_client,
        max_requests: int = 60,
        window_seconds: int = 60,
    ) -> None:
        super().__init__(app)
        self.redis = redis_client
        self.max_requests = max_requests
        self.window_seconds = window_seconds

    EXCLUDED_PATHS = {"/health", "/metrics"}

    async def dispatch(self, request: Request, call_next):
        # Skip rate limiting for health/metrics endpoints
        if request.url.path in self.EXCLUDED_PATHS:
            return await call_next(request)

        # Hash client identifier for privacy (never store raw IP)
        client_host = request.client.host if request.client else "unknown"
        key = "ratelimit:" + hashlib.sha256(client_host.encode()).hexdigest()[:16]

        # Sliding window counter
        now = int(time.time())
        window_key = f"{key}:{now // self.window_seconds}"

        current = self.redis.incr(window_key)
        if current == 1:
            self.redis.expire(window_key, self.window_seconds)

        if current > self.max_requests:
            logger.warning("rate_limit_exceeded", window_key=window_key)
            return JSONResponse(
                status_code=429,
                content={"error": "Rate limit exceeded", "code": 429},
            )

        response = await call_next(request)
        return response
