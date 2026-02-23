"""Protocol event model — stores all PrivacyVault events."""

from sqlalchemy import BigInteger, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from src.models.base import Base


class ProtocolEvent(Base):
    __tablename__ = "protocol_events"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    commitment: Mapped[str | None] = mapped_column(String(66), nullable=True)
    nullifier: Mapped[str | None] = mapped_column(String(66), nullable=True)
    block_number: Mapped[int] = mapped_column(BigInteger, nullable=False)
    tx_hash: Mapped[str] = mapped_column(String(66), nullable=False)
    log_index: Mapped[int] = mapped_column(BigInteger, nullable=False)
    protocol_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)

    __table_args__ = (
        Index("ix_protocol_events_event_type", "event_type"),
        Index("ix_protocol_events_block_number", "block_number"),
        Index("ix_protocol_events_tx_hash", "tx_hash"),
    )
