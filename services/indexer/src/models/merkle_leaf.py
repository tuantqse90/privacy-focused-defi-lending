"""Merkle tree leaf model — stores commitments inserted into the tree."""

from sqlalchemy import BigInteger, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base


class MerkleLeaf(Base):
    __tablename__ = "merkle_leaves"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    leaf_index: Mapped[int] = mapped_column(BigInteger, unique=True, nullable=False)
    commitment: Mapped[str] = mapped_column(String(66), nullable=False)
    block_number: Mapped[int] = mapped_column(BigInteger, nullable=False)
    tx_hash: Mapped[str] = mapped_column(String(66), nullable=False)

    __table_args__ = (
        Index("ix_merkle_leaves_leaf_index", "leaf_index"),
        Index("ix_merkle_leaves_commitment", "commitment"),
        Index("ix_merkle_leaves_block_number", "block_number"),
    )
