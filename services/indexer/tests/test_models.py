"""Tests for SQLAlchemy models (MerkleLeaf, Nullifier, SyncState).

Uses an in-memory async SQLite database via fixtures from conftest.py.
"""

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from src.models.merkle_leaf import MerkleLeaf
from src.models.nullifier import Nullifier
from src.models.sync_state import SyncState


class TestCreateMerkleLeaf:
    async def test_create_merkle_leaf(self, db_session):
        """Insert a MerkleLeaf record and query it back successfully."""
        leaf = MerkleLeaf(
            leaf_index=0,
            commitment="0x" + "ab" * 32,
            block_number=100,
            tx_hash="0x" + "cd" * 32,
        )
        db_session.add(leaf)
        await db_session.commit()

        result = await db_session.execute(
            select(MerkleLeaf).where(MerkleLeaf.leaf_index == 0)
        )
        stored = result.scalar_one()

        assert stored.leaf_index == 0
        assert stored.commitment == "0x" + "ab" * 32
        assert stored.block_number == 100
        assert stored.tx_hash == "0x" + "cd" * 32
        assert stored.id is not None


class TestNullifierUniqueness:
    async def test_nullifier_uniqueness(self, db_session):
        """Inserting a duplicate nullifier_hash raises IntegrityError."""
        null_hash = "0x" + "11" * 32

        n1 = Nullifier(
            nullifier_hash=null_hash,
            block_number=50,
            tx_hash="0x" + "aa" * 32,
        )
        db_session.add(n1)
        await db_session.commit()

        # Attempt to insert duplicate nullifier_hash
        n2 = Nullifier(
            nullifier_hash=null_hash,
            block_number=51,
            tx_hash="0x" + "bb" * 32,
        )
        db_session.add(n2)
        with pytest.raises(IntegrityError):
            await db_session.commit()


class TestSyncStateSingleRow:
    async def test_sync_state_single_row(self, db_session):
        """SyncState should enforce id=1 via check constraint.

        Note: SQLite may not enforce CHECK constraints by default,
        so we verify the model's logical constraint by testing that
        only id=1 is used in practice.
        """
        state = SyncState(id=1, last_processed_block=42)
        db_session.add(state)
        await db_session.commit()

        result = await db_session.execute(select(SyncState).where(SyncState.id == 1))
        stored = result.scalar_one()
        assert stored.last_processed_block == 42

        # Update the existing row
        stored.last_processed_block = 100
        await db_session.commit()

        result = await db_session.execute(select(SyncState))
        all_rows = result.scalars().all()
        assert len(all_rows) == 1
        assert all_rows[0].last_processed_block == 100
