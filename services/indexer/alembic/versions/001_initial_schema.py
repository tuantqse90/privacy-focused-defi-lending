"""Initial schema — all 5 indexer tables.

Revision ID: 001
Revises: None
Create Date: 2026-02-23
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "merkle_leaves",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("leaf_index", sa.BigInteger(), nullable=False),
        sa.Column("commitment", sa.String(66), nullable=False),
        sa.Column("block_number", sa.BigInteger(), nullable=False),
        sa.Column("tx_hash", sa.String(66), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("leaf_index"),
    )
    op.create_index("ix_merkle_leaves_leaf_index", "merkle_leaves", ["leaf_index"])
    op.create_index("ix_merkle_leaves_commitment", "merkle_leaves", ["commitment"])
    op.create_index("ix_merkle_leaves_block_number", "merkle_leaves", ["block_number"])

    op.create_table(
        "nullifiers",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("nullifier_hash", sa.String(66), nullable=False),
        sa.Column("block_number", sa.BigInteger(), nullable=False),
        sa.Column("tx_hash", sa.String(66), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("nullifier_hash"),
    )
    op.create_index("ix_nullifiers_nullifier_hash", "nullifiers", ["nullifier_hash"])
    op.create_index("ix_nullifiers_block_number", "nullifiers", ["block_number"])

    op.create_table(
        "merkle_roots",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("root_hash", sa.String(66), nullable=False),
        sa.Column("leaf_count", sa.BigInteger(), nullable=False),
        sa.Column("block_number", sa.BigInteger(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_merkle_roots_root_hash", "merkle_roots", ["root_hash"])
    op.create_index("ix_merkle_roots_block_number", "merkle_roots", ["block_number"])

    op.create_table(
        "protocol_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("event_type", sa.String(32), nullable=False),
        sa.Column("commitment", sa.String(66), nullable=True),
        sa.Column("nullifier", sa.String(66), nullable=True),
        sa.Column("block_number", sa.BigInteger(), nullable=False),
        sa.Column("tx_hash", sa.String(66), nullable=False),
        sa.Column("log_index", sa.BigInteger(), nullable=False),
        sa.Column("protocol_id", sa.BigInteger(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_protocol_events_event_type", "protocol_events", ["event_type"])
    op.create_index("ix_protocol_events_block_number", "protocol_events", ["block_number"])
    op.create_index("ix_protocol_events_tx_hash", "protocol_events", ["tx_hash"])

    op.create_table(
        "sync_state",
        sa.Column("id", sa.Integer(), nullable=False, default=1),
        sa.Column("last_processed_block", sa.BigInteger(), nullable=False, server_default="0"),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("id = 1", name="single_row"),
    )


def downgrade() -> None:
    op.drop_table("sync_state")
    op.drop_table("protocol_events")
    op.drop_table("merkle_roots")
    op.drop_table("nullifiers")
    op.drop_table("merkle_leaves")
