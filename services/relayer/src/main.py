"""Relayer service - submits ZK proof transactions on behalf of users."""

from contextlib import asynccontextmanager

import redis
import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import make_asgi_app

from src.config import settings
from src.sentry_init import init_sentry
from src.middleware.logging_middleware import LoggingMiddleware
from src.middleware.metrics import MetricsMiddleware
from src.middleware.rate_limit import RateLimitMiddleware
from src.routes import fee, relay, status
from src.services.circuit_breaker import CircuitBreaker
from src.services.sanctions import SanctionsScreener

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize services on startup, clean up on shutdown."""
    init_sentry(settings)

    # Initialize Redis client (shared by rate limiter, nonce manager, circuit breaker)
    redis_client = redis.from_url(settings.redis_url)

    # Initialize sanctions screener
    blocklist = set()
    if settings.sanctions_blocklist:
        blocklist = {
            addr.strip().lower()
            for addr in settings.sanctions_blocklist.split(",")
            if addr.strip()
        }
    app.state.sanctions = SanctionsScreener(
        mode=settings.sanctions_mode,
        blocklist=blocklist,
    )

    # Initialize circuit breaker
    app.state.circuit_breaker = CircuitBreaker(
        redis_client=redis_client,
        enabled=settings.circuit_breaker_enabled,
        max_relays_per_minute=settings.cb_max_relays_per_minute,
        max_large_withdrawals_per_hour=settings.cb_max_large_withdrawals_per_hour,
        large_withdrawal_threshold=settings.cb_large_withdrawal_threshold,
    )

    # Initialize Web3Service if private key is configured
    if settings.relayer_private_key:
        from src.services.fee_service import FeeService
        from src.services.nonce_manager import NonceManager
        from src.services.web3_service import Web3Service

        web3_service = Web3Service(
            rpc_url=settings.rpc_url,
            private_key=settings.relayer_private_key,
            relayer_contract_address=settings.relayer_contract_address,
            chain_id=settings.chain_id,
        )

        # Initialize nonce manager
        nonce_manager = NonceManager(redis_client, web3_service)
        nonce = nonce_manager.sync_from_chain()

        # Initialize fee service
        fee_service = FeeService(
            web3_service=web3_service,
            fee_multiplier=settings.fee_multiplier,
        )
        fee.set_fee_service(fee_service)

        # Log relayer balance on startup
        balance = web3_service.get_balance()
        balance_eth = balance / 10**18
        block = web3_service.get_latest_block()

        logger.info(
            "relayer_started",
            address=web3_service.account.address,
            balance_eth=round(balance_eth, 4),
            nonce=nonce,
            block=block,
            chain_id=settings.chain_id,
        )
    else:
        logger.warning(
            "relayer_started_without_key",
            detail="No RELAYER_RELAYER_PRIVATE_KEY set; Web3 services disabled",
        )

    yield

    logger.info("relayer_shutdown")


app = FastAPI(
    title="Privacy DeFi Relayer",
    description="Gasless transaction relay for ZK privacy middleware",
    version="0.1.0",
    lifespan=lifespan,
)

# Middleware (order: last added = outermost = runs first)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(LoggingMiddleware)
app.add_middleware(MetricsMiddleware)
app.add_middleware(
    RateLimitMiddleware,
    redis_client=redis.from_url(settings.redis_url),
    max_requests=settings.rate_limit_requests,
    window_seconds=settings.rate_limit_window,
)

# Mount Prometheus metrics endpoint
metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)

# Routers
app.include_router(relay.router)
app.include_router(status.router)
app.include_router(fee.router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
