"""Shared fixtures for indexer service tests."""

from unittest.mock import MagicMock

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from src.merkle.tree import IncrementalMerkleTree
from src.models.base import Base


@pytest.fixture
async def db_engine():
    """Create an in-memory async SQLite engine for testing."""
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        echo=False,
    )
    # Create all tables
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    yield engine

    # Teardown: drop all tables and dispose engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest.fixture
async def session_factory(db_engine):
    """Create an async session factory bound to the in-memory SQLite engine."""
    factory = async_sessionmaker(
        db_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )
    return factory


@pytest.fixture
async def db_session(session_factory):
    """Provide a single async session for direct DB operations in tests."""
    async with session_factory() as session:
        yield session


@pytest.fixture
def fresh_tree():
    """Create a fresh IncrementalMerkleTree instance."""
    return IncrementalMerkleTree()


@pytest.fixture
def mock_w3():
    """Create a mock Web3 instance with mock eth attribute."""
    w3 = MagicMock()
    w3.eth = MagicMock()
    w3.eth.block_number = 100
    return w3
