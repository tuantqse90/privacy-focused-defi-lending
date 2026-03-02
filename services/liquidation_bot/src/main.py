"""Liquidation bot — monitors undercollateralized positions and liquidates them."""

import asyncio
import json
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI
from prometheus_client import make_asgi_app
from web3 import Web3

from src.config import settings
from src.sentry_init import init_sentry
from src.middleware.metrics import MetricsMiddleware
from src.monitor import PositionMonitor
from src.prover import LiquidationProver
from src.routes.admin import router as admin_router, set_services
from src.services.indexer_client import IndexerClient
from src.services.liquidation_service import LiquidationService
from src.services.price_service import PriceService

logger = structlog.get_logger()

_liquidation_task: asyncio.Task | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _liquidation_task

    init_sentry(settings)

    if settings.adapter_addresses:
        adapter_map = {
            int(k): v for k, v in json.loads(settings.adapter_addresses).items()
        }
    else:
        adapter_map = {}

    w3 = Web3(Web3.HTTPProvider(settings.rpc_url))
    price_service = PriceService(w3=w3, adapter_addresses=adapter_map)
    monitor = PositionMonitor(price_service=price_service)
    indexer_client = IndexerClient(indexer_url=settings.indexer_url)

    discovery_service = None
    if settings.liquidation_private_key and settings.auto_discover_positions:
        from src.crypto.ecies import ECIESDecryptor
        from src.services.position_discovery import PositionDiscoveryService

        decryptor = ECIESDecryptor(settings.liquidation_private_key)
        circuit_key = decryptor.derive_circuit_key()
        prover = LiquidationProver(liquidation_key=circuit_key)
        discovery_service = PositionDiscoveryService(
            decryptor=decryptor,
            indexer_client=indexer_client,
            monitor=monitor,
        )
        logger.info("position_discovery_enabled")
    else:
        prover = LiquidationProver()

    liquidation_service = LiquidationService(
        monitor=monitor,
        prover=prover,
        indexer_client=indexer_client,
        price_service=price_service,
        relayer_url=settings.relayer_url,
        max_concurrent=settings.max_concurrent_liquidations,
        discovery_service=discovery_service,
    )

    set_services(monitor, liquidation_service)

    if adapter_map:
        _liquidation_task = asyncio.create_task(
            liquidation_service.run_loop(
                poll_interval=settings.poll_interval_seconds
            )
        )
        logger.info("liquidation_bot_started")
    else:
        logger.warning(
            "liquidation_bot_idle",
            reason="No adapter addresses configured",
        )

    yield

    if _liquidation_task is not None:
        _liquidation_task.cancel()
        try:
            await _liquidation_task
        except asyncio.CancelledError:
            pass
    logger.info("liquidation_bot_stopped")


app = FastAPI(
    title="Privacy DeFi Liquidation Bot",
    description="Liquidation bot for ZK privacy middleware",
    version="0.1.0",
    lifespan=lifespan,
)

# Middleware
app.add_middleware(MetricsMiddleware)

# Mount Prometheus metrics endpoint
metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)

app.include_router(admin_router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
