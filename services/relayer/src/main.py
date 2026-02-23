"""Relayer service - submits ZK proof transactions on behalf of users."""

from contextlib import asynccontextmanager

import redis
import structlog
from fastapi import FastAPI

from src.config import settings
from src.middleware.logging_middleware import LoggingMiddleware
from src.routes import fee, relay, status

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize services on startup, clean up on shutdown."""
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

        # Initialize Redis client and nonce manager
        redis_client = redis.from_url(settings.redis_url)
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

# Middleware
app.add_middleware(LoggingMiddleware)

# Routers
app.include_router(relay.router)
app.include_router(status.router)
app.include_router(fee.router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
