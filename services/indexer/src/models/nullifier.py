"""Nullifier model — tracks consumed notes."""

from sqlalchemy import BigInteger, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base


class Nullifier(Base):
    __tablename__ = "nullifiers"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    nullifier_hash: Mapped[str] = mapped_column(String(66), unique=True, nullable=False)
    block_number: Mapped[int] = mapped_column(BigInteger, nullable=False)
    tx_hash: Mapped[str] = mapped_column(String(66), nullable=False)

    __table_args__ = (
        Index("ix_nullifiers_nullifier_hash", "nullifier_hash"),
        Index("ix_nullifiers_block_number", "block_number"),
    )
