"""Liquidation bot data models."""

from pydantic import BaseModel, Field


class PositionData(BaseModel):
    """A monitored lending position."""

    commitment: str = Field(description="Hex commitment identifying the note")
    leaf_index: int = Field(description="Merkle tree leaf index")
    collateral_amount: int = Field(description="Collateral amount in wei")
    debt_amount: int = Field(description="Debt amount in wei")
    collateral_asset: str = Field(description="Collateral token address")
    debt_asset: str = Field(description="Debt token address")
    protocol_id: int = Field(description="Lending protocol identifier")


class HealthStatus(BaseModel):
    """Health status of a position."""

    commitment: str
    health_factor: float
    is_liquidatable: bool


class BotStatus(BaseModel):
    """Current status of the liquidation bot."""

    status: str = "running"
    monitored_positions: int = 0
    pending_liquidations: int = 0
    last_poll_block: int = 0
