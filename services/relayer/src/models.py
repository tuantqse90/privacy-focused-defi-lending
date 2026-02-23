"""Pydantic models for the relayer service."""

from enum import Enum

from pydantic import BaseModel, Field


class OperationType(str, Enum):
    BORROW = "borrow"
    REPAY = "repay"
    WITHDRAW = "withdraw"
    LIQUIDATE = "liquidate"


# Maps to on-chain uint256 values in Relayer.sol
OP_TYPE_MAP: dict[OperationType, int] = {
    OperationType.BORROW: 1,
    OperationType.REPAY: 2,
    OperationType.WITHDRAW: 3,
    OperationType.LIQUIDATE: 4,
}

# Expected public input counts per circuit (from ZKVerifier.sol)
PI_COUNT_MAP: dict[OperationType, int] = {
    OperationType.BORROW: 11,
    OperationType.REPAY: 7,
    OperationType.WITHDRAW: 12,
    OperationType.LIQUIDATE: 12,
}


class RelayRequest(BaseModel):
    operation_type: OperationType
    proof: str = Field(description="Hex-encoded proof bytes")
    public_inputs: list[str] = Field(description="Hex-encoded bytes32 public inputs")
    relayer_fee: str = Field(description="Fee in wei as decimal string")


class RelayResponse(BaseModel):
    tx_hash: str
    status: str


class TxStatusResponse(BaseModel):
    tx_hash: str
    status: str  # "pending", "confirmed", "failed", "not_found"
    block_number: int | None = None
    gas_used: int | None = None


class FeeEstimateResponse(BaseModel):
    operation_type: str
    estimated_gas: int
    gas_price_wei: int
    fee_wei: int


class ErrorResponse(BaseModel):
    error: str
    code: int
    detail: str | None = None
