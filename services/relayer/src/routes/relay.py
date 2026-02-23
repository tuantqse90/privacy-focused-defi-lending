"""POST /relay endpoint - accepts ZK proof relay requests."""

import os

import structlog
from fastapi import APIRouter, HTTPException

from src.config import settings
from src.models import OP_TYPE_MAP, PI_COUNT_MAP, RelayRequest, RelayResponse
from src.tasks.submit_tx import submit_relay_tx

logger = structlog.get_logger()

router = APIRouter()


@router.post("/relay", response_model=RelayResponse)
async def relay(request: RelayRequest) -> RelayResponse:
    """Accept a relay request, validate inputs, and queue for on-chain submission."""
    # Validate public inputs count
    expected_pi = PI_COUNT_MAP[request.operation_type]
    if len(request.public_inputs) != expected_pi:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Expected {expected_pi} public inputs for "
                f"{request.operation_type.value}, got {len(request.public_inputs)}"
            ),
        )

    # Validate fee meets minimum
    fee = int(request.relayer_fee)
    if fee < settings.min_fee_wei:
        raise HTTPException(
            status_code=400,
            detail=f"Fee {fee} below minimum {settings.min_fee_wei}",
        )

    # Validate hex format
    try:
        bytes.fromhex(request.proof.removeprefix("0x"))
        for pi in request.public_inputs:
            pi_bytes = bytes.fromhex(pi.removeprefix("0x"))
            if len(pi_bytes) != 32:
                raise ValueError(
                    f"Public input must be 32 bytes, got {len(pi_bytes)}"
                )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"Invalid hex format: {e}")

    # Generate relay nonce (random 32 bytes)
    relay_nonce = os.urandom(32)

    # Submit via Celery
    op_type = OP_TYPE_MAP[request.operation_type]
    task = submit_relay_tx.delay(
        op_type=op_type,
        proof_hex=request.proof,
        public_inputs_hex=request.public_inputs,
        relay_nonce_hex="0x" + relay_nonce.hex(),
    )

    logger.info(
        "relay_request_accepted",
        task_id=task.id,
        operation=request.operation_type.value,
    )
    return RelayResponse(tx_hash=task.id, status="queued")
