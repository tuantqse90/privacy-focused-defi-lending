"""Merkle root history model — stores roots after each insertion."""

from sqlalchemy import BigInteger, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base


class MerkleRoot(Base):
    __tablename__ = "merkle_roots"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    root_hash: Mapped[str] = mapped_column(String(66), nullable=False)
    leaf_count: Mapped[int] = mapped_column(BigInteger, nullable=False)
    block_number: Mapped[int] = mapped_column(BigInteger, nullable=False)

    __table_args__ = (
        Index("ix_merkle_roots_root_hash", "root_hash"),
        Index("ix_merkle_roots_block_number", "block_number"),
    )
