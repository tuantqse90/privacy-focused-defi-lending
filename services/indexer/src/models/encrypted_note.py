"""Encrypted note metadata model."""

from typing import Optional

from sqlalchemy import BigInteger, Boolean, Index, Integer, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base


class EncryptedNote(Base):
    """Stores ECIES-encrypted position metadata emitted by PrivacyVault events.

    Supports two storage modes:
    - "onchain": Full encrypted blob stored (from EncryptedNoteData events).
    - "offchain": Only data_hash stored on-chain (from EncryptedNoteDataHash events).
      The full blob is submitted later via the REST API.
    """

    __tablename__ = "encrypted_notes"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    commitment: Mapped[str] = mapped_column(String(66), unique=True, nullable=False)
    encrypted_data: Mapped[Optional[bytes]] = mapped_column(LargeBinary, nullable=True)
    data_hash: Mapped[Optional[str]] = mapped_column(String(66), nullable=True)
    storage_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="onchain")
    key_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    block_number: Mapped[int] = mapped_column(BigInteger, nullable=False)
    tx_hash: Mapped[str] = mapped_column(String(66), nullable=False)
    is_nullified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    __table_args__ = (
        Index("ix_encrypted_notes_commitment", "commitment"),
        Index("ix_encrypted_notes_block_number", "block_number"),
        Index("ix_encrypted_notes_is_nullified", "is_nullified"),
        Index("ix_encrypted_notes_storage_mode", "storage_mode"),
    )
