"""View key registration model — tracks on-chain ViewKeyRegistered events."""

from sqlalchemy import BigInteger, Boolean, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base


class ViewKeyRegistration(Base):
    """Stores view key registrations from ViewKeyRegistry.ViewKeyRegistered events."""

    __tablename__ = "view_key_registrations"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    depositor: Mapped[str] = mapped_column(String(42), nullable=False)
    view_key_public_key: Mapped[str] = mapped_column(String(66), nullable=False)
    key_type: Mapped[int] = mapped_column(Integer, nullable=False)  # 0=FULL, 1=SCOPED
    key_index: Mapped[int] = mapped_column(Integer, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    block_number: Mapped[int] = mapped_column(BigInteger, nullable=False)
    tx_hash: Mapped[str] = mapped_column(String(66), nullable=False)

    __table_args__ = (
        Index("ix_vkr_depositor", "depositor"),
        Index("ix_vkr_block_number", "block_number"),
        Index("ix_vkr_active", "active"),
    )
