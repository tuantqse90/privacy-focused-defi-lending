"""Add encrypted_notes table.

Revision ID: 002
Revises: 001
Create Date: 2026-02-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "002"
down_revision: Union[str, None] = "001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "encrypted_notes",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("commitment", sa.String(66), nullable=False),
        sa.Column("encrypted_data", sa.LargeBinary(), nullable=False),
        sa.Column("key_version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("block_number", sa.BigInteger(), nullable=False),
        sa.Column("tx_hash", sa.String(66), nullable=False),
        sa.Column("is_nullified", sa.Boolean(), nullable=False, server_default="false"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("commitment"),
    )
    op.create_index("ix_encrypted_notes_commitment", "encrypted_notes", ["commitment"])
    op.create_index("ix_encrypted_notes_block_number", "encrypted_notes", ["block_number"])
    op.create_index("ix_encrypted_notes_is_nullified", "encrypted_notes", ["is_nullified"])


def downgrade() -> None:
    op.drop_table("encrypted_notes")
