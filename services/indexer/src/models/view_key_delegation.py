"""View key delegation model — tracks on-chain ViewKeyDelegated events."""

from sqlalchemy import BigInteger, Boolean, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base


class ViewKeyDelegation(Base):
    """Stores view key delegations from ViewKeyRegistry.ViewKeyDelegated events."""

    __tablename__ = "view_key_delegations"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    depositor: Mapped[str] = mapped_column(String(42), nullable=False)
    auditor: Mapped[str] = mapped_column(String(42), nullable=False)
    view_key_public_key: Mapped[str] = mapped_column(String(66), nullable=False)
    delegation_index: Mapped[int] = mapped_column(Integer, nullable=False)
    expires_at: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    block_number: Mapped[int] = mapped_column(BigInteger, nullable=False)
    tx_hash: Mapped[str] = mapped_column(String(66), nullable=False)

    __table_args__ = (
        Index("ix_vkd_depositor", "depositor"),
        Index("ix_vkd_auditor", "auditor"),
        Index("ix_vkd_block_number", "block_number"),
    )
