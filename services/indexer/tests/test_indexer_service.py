"""Tests for the IndexerService class.

Verifies the sync cycle, tree rebuild from DB, and sync state management.
Uses an in-memory async SQLite database and mocked EventListener.
"""

from unittest.mock import MagicMock

from sqlalchemy import select
from web3 import Web3

from src.merkle.tree import IncrementalMerkleTree
from src.models.merkle_leaf import MerkleLeaf
from src.models.merkle_root import MerkleRoot
from src.models.nullifier import Nullifier
from src.models.protocol_event import ProtocolEvent
from src.models.sync_state import SyncState
from src.services.indexer_service import IndexerService


def _commitment_bytes(seed: int) -> bytes:
    """Generate a deterministic 32-byte commitment."""
    return Web3.keccak(seed.to_bytes(32, "big"))


def _commitment_hex(seed: int) -> str:
    """Generate a deterministic 0x-prefixed commitment hex string."""
    return "0x" + _commitment_bytes(seed).hex()


def _make_mock_event_listener(
    latest_block: int = 100,
    leaf_events: list[dict] | None = None,
    nullifier_events: list[dict] | None = None,
    protocol_events: list[dict] | None = None,
) -> MagicMock:
    """Create a mock EventListener with configurable return values."""
    mock_listener = MagicMock()
    mock_listener.get_latest_block.return_value = latest_block
    mock_listener.fetch_leaf_events.return_value = leaf_events or []
    mock_listener.fetch_nullifier_events.return_value = nullifier_events or []
    mock_listener.fetch_protocol_events.return_value = protocol_events or []
    return mock_listener


class TestSyncCycle:
    async def test_sync_cycle(self, session_factory):
        """Mock event_listener returning events, verify DB records are created."""
        commitment_0 = _commitment_bytes(0)
        commitment_1 = _commitment_bytes(1)

        # Build the expected root using a reference tree
        ref_tree = IncrementalMerkleTree()
        ref_tree.insert_leaf(commitment_0)
        root_after_0 = "0x" + ref_tree.current_root.hex()
        ref_tree.insert_leaf(commitment_1)
        root_after_1 = "0x" + ref_tree.current_root.hex()

        leaf_events = [
            {
                "commitment": "0x" + commitment_0.hex(),
                "index": 0,
                "new_root": root_after_0,
                "block_number": 10,
                "tx_hash": "0x" + "aa" * 32,
                "log_index": 0,
            },
            {
                "commitment": "0x" + commitment_1.hex(),
                "index": 1,
                "new_root": root_after_1,
                "block_number": 10,
                "tx_hash": "0x" + "ab" * 32,
                "log_index": 1,
            },
        ]

        nullifier_events = [
            {
                "nullifier": "0x" + "ff" * 32,
                "block_number": 10,
                "tx_hash": "0x" + "ac" * 32,
                "log_index": 2,
            },
        ]

        protocol_events = [
            {
                "event_type": "Deposit",
                "commitment": "0x" + commitment_0.hex(),
                "nullifier": None,
                "block_number": 10,
                "tx_hash": "0x" + "aa" * 32,
                "log_index": 0,
                "protocol_id": 1,
            },
        ]

        mock_listener = _make_mock_event_listener(
            latest_block=10,
            leaf_events=leaf_events,
            nullifier_events=nullifier_events,
            protocol_events=protocol_events,
        )

        service = IndexerService(
            event_listener=mock_listener,
            session_factory=session_factory,
            batch_size=1000,
        )

        # Run a full sync cycle
        total = await service.sync_once()

        # Should have processed 2 leaves + 1 nullifier + 1 protocol event = 4
        assert total == 4

        # Verify DB records
        async with session_factory() as session:
            # Check leaves
            result = await session.execute(
                select(MerkleLeaf).order_by(MerkleLeaf.leaf_index)
            )
            leaves = result.scalars().all()
            assert len(leaves) == 2
            assert leaves[0].leaf_index == 0
            assert leaves[1].leaf_index == 1

            # Check nullifiers
            result = await session.execute(select(Nullifier))
            nullifiers = result.scalars().all()
            assert len(nullifiers) == 1
            assert nullifiers[0].nullifier_hash == "0x" + "ff" * 32

            # Check protocol events
            result = await session.execute(select(ProtocolEvent))
            events = result.scalars().all()
            assert len(events) == 1
            assert events[0].event_type == "Deposit"

            # Check merkle roots (one per leaf insertion)
            result = await session.execute(
                select(MerkleRoot).order_by(MerkleRoot.leaf_count)
            )
            roots = result.scalars().all()
            assert len(roots) == 2
            assert roots[0].leaf_count == 1
            assert roots[1].leaf_count == 2

            # Check sync state was updated
            result = await session.execute(
                select(SyncState).where(SyncState.id == 1)
            )
            state = result.scalar_one()
            assert state.last_processed_block == 10

        # Verify the in-memory tree matches
        assert service.tree.next_leaf_index == 2
        assert service.tree.get_root() == ref_tree.current_root


class TestRebuildTreeFromDb:
    async def test_rebuild_tree_from_db(self, session_factory):
        """Insert leaves directly into DB, rebuild tree, verify root matches."""
        commitments = [_commitment_bytes(i) for i in range(5)]

        # Build a reference tree
        ref_tree = IncrementalMerkleTree()
        for c in commitments:
            ref_tree.insert_leaf(c)

        # Insert leaves directly into DB
        async with session_factory() as session:
            for i, c in enumerate(commitments):
                session.add(MerkleLeaf(
                    leaf_index=i,
                    commitment="0x" + c.hex(),
                    block_number=10 + i,
                    tx_hash="0x" + bytes([i] * 32).hex(),
                ))
            await session.commit()

        # Create IndexerService and rebuild
        mock_listener = _make_mock_event_listener()
        service = IndexerService(
            event_listener=mock_listener,
            session_factory=session_factory,
        )

        await service.rebuild_tree_from_db()

        assert service.tree.next_leaf_index == 5
        assert service.tree.get_root() == ref_tree.current_root


class TestUpdateSyncState:
    async def test_update_sync_state(self, session_factory):
        """Verify sync state creation and update."""
        mock_listener = _make_mock_event_listener()
        service = IndexerService(
            event_listener=mock_listener,
            session_factory=session_factory,
        )

        # Initially should return 0 (no sync state row)
        last = await service.get_last_processed_block()
        assert last == 0

        # Create sync state
        await service.update_sync_state(50)

        last = await service.get_last_processed_block()
        assert last == 50

        # Update sync state
        await service.update_sync_state(100)

        last = await service.get_last_processed_block()
        assert last == 100

        # Verify only one row exists
        async with session_factory() as session:
            result = await session.execute(select(SyncState))
            rows = result.scalars().all()
            assert len(rows) == 1
            assert rows[0].id == 1
            assert rows[0].last_processed_block == 100
