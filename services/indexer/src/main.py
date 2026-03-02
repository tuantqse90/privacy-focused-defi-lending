"""Indexer service — indexes on-chain events and serves GraphQL API."""

import asyncio
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from prometheus_client import make_asgi_app
from sqlalchemy import select
from strawberry.fastapi import GraphQLRouter
from web3 import Web3

from src.config import settings
from src.sentry_init import init_sentry
from src.database import async_session, engine
from src.middleware.metrics import MetricsMiddleware
from src.models.base import Base
from src.models.encrypted_note import EncryptedNote
from src.resolvers.schema import create_schema
from src.services.event_listener import EventListener
from src.services.indexer_service import IndexerService

logger = structlog.get_logger()

# Module-level references set during lifespan
_indexer_service: IndexerService | None = None
_indexer_task: asyncio.Task | None = None


async def _deferred_init(app: FastAPI) -> None:
    """Heavy initialization deferred to background task so /health responds immediately."""
    global _indexer_service, _indexer_task

    # Create tables if they don't exist (dev convenience)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    # Set up event listener and indexer
    w3 = Web3(Web3.HTTPProvider(settings.rpc_url))

    if settings.privacy_vault_address and settings.position_manager_address:
        event_listener = EventListener(
            w3=w3,
            vault_address=settings.privacy_vault_address,
            position_manager_address=settings.position_manager_address,
        )
        _indexer_service = IndexerService(
            event_listener=event_listener,
            session_factory=async_session,
            batch_size=settings.batch_size,
        )

        # Mount GraphQL with live tree reference
        schema = create_schema(
            tree=_indexer_service.tree,
            session_factory=async_session,
        )
        graphql_app = GraphQLRouter(schema)
        app.include_router(graphql_app, prefix="/graphql")

        # Start indexer background loop
        _indexer_task = asyncio.create_task(
            _indexer_service.run_loop(poll_interval=settings.poll_interval_seconds)
        )
        logger.info("indexer_started")
    else:
        logger.warning("indexer_skipped", reason="vault/position_manager addresses not configured")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_sentry(settings)

    # Defer heavy init (DB tables, merkle tree rebuild) to background
    # so /health endpoint responds immediately for Railway healthcheck
    init_task = asyncio.create_task(_deferred_init(app))

    yield

    # Shutdown: cancel init if still running, then cancel indexer
    init_task.cancel()
    if _indexer_task is not None:
        _indexer_task.cancel()
        try:
            await _indexer_task
        except asyncio.CancelledError:
            pass
    logger.info("indexer_stopped")


app = FastAPI(
    title="Privacy DeFi Indexer",
    description="Event indexer and GraphQL API for ZK privacy middleware",
    version="0.1.0",
    lifespan=lifespan,
)

# Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(MetricsMiddleware)

# Frontend metrics routes (vitals, errors, analytics)
from src.routes.frontend_metrics import router as frontend_metrics_router
app.include_router(frontend_metrics_router)

# Mount Prometheus metrics endpoint
metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


class EncryptedNoteSubmission(BaseModel):
    """Request body for submitting off-chain encrypted note data."""
    commitment: str
    encrypted_data: str  # hex-encoded bytes (0x-prefixed)


@app.post("/api/v1/encrypted-notes")
async def submit_encrypted_note(body: EncryptedNoteSubmission) -> dict[str, str]:
    """Submit off-chain encrypted note data for a hash-only (mode 1) commitment.

    Verifies keccak256(encrypted_data) == stored data_hash before storing.
    """
    # Decode hex-encoded encrypted data
    try:
        raw_data = bytes.fromhex(body.encrypted_data.removeprefix("0x"))
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid hex-encoded encrypted_data")

    async with async_session() as session:
        result = await session.execute(
            select(EncryptedNote).where(EncryptedNote.commitment == body.commitment)
        )
        note = result.scalar_one_or_none()

        if note is None:
            raise HTTPException(status_code=404, detail="Commitment not found")

        if note.encrypted_data is not None:
            raise HTTPException(status_code=409, detail="Encrypted data already stored")

        if note.data_hash is None:
            raise HTTPException(status_code=400, detail="No data hash stored for this commitment")

        # Verify hash
        computed_hash = "0x" + Web3.keccak(raw_data).hex()
        if computed_hash != note.data_hash:
            raise HTTPException(
                status_code=400,
                detail=f"Hash mismatch: computed {computed_hash}, expected {note.data_hash}",
            )

        note.encrypted_data = raw_data
        await session.commit()

    return {"status": "ok", "commitment": body.commitment}
