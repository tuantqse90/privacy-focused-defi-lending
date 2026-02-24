"""POST /relay endpoint - accepts ZK proof relay requests."""

import os

import structlog
from fastapi import APIRouter, HTTPException, Request

from src.config import settings
from src.models import OP_TYPE_MAP, PI_COUNT_MAP, RelayRequest, RelayResponse
from src.tasks.submit_tx import submit_relay_tx

logger = structlog.get_logger()

router = APIRouter()


@router.post("/relay", response_model=RelayResponse)
async def relay(request: Request, body: RelayRequest) -> RelayResponse:
    """Accept a relay request, validate inputs, and queue for on-chain submission."""
    # Check circuit breaker
    circuit_breaker = getattr(request.app.state, "circuit_breaker", None)
    if circuit_breaker and circuit_breaker.is_tripped():
        raise HTTPException(
            status_code=503,
            detail="Service temporarily suspended",
        )

    # Sanctions screening — check the sender address from public inputs
    sanctions = getattr(request.app.state, "sanctions", None)
    if sanctions and len(body.public_inputs) > 0:
        # First public input is typically the nullifier/commitment, check all hex addresses
        # For relay, we screen the relayer fee recipient if extractable
        sender_addr = _extract_sender_address(body)
        if sender_addr and sanctions.check(sender_addr):
            raise HTTPException(
                status_code=403,
                detail="Address restricted",
            )

    # Validate public inputs count
    expected_pi = PI_COUNT_MAP[body.operation_type]
    if len(body.public_inputs) != expected_pi:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Expected {expected_pi} public inputs for "
                f"{body.operation_type.value}, got {len(body.public_inputs)}"
            ),
        )

    # Validate fee meets minimum
    fee = int(body.relayer_fee)
    if fee < settings.min_fee_wei:
        raise HTTPException(
            status_code=400,
            detail=f"Fee {fee} below minimum {settings.min_fee_wei}",
        )

    # Validate hex format
    try:
        bytes.fromhex(body.proof.removeprefix("0x"))
        for pi in body.public_inputs:
            pi_bytes = bytes.fromhex(pi.removeprefix("0x"))
            if len(pi_bytes) != 32:
                raise ValueError(
                    f"Public input must be 32 bytes, got {len(pi_bytes)}"
                )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"Invalid hex format: {e}")

    # Record operation in circuit breaker
    if circuit_breaker:
        circuit_breaker.record_operation(
            body.operation_type.value, fee
        )

    # Generate relay nonce (random 32 bytes)
    relay_nonce = os.urandom(32)

    # Submit via Celery
    op_type = OP_TYPE_MAP[body.operation_type]
    task = submit_relay_tx.delay(
        op_type=op_type,
        proof_hex=body.proof,
        public_inputs_hex=body.public_inputs,
        relay_nonce_hex="0x" + relay_nonce.hex(),
    )

    logger.info(
        "relay_request_accepted",
        task_id=task.id,
        operation=body.operation_type.value,
    )
    return RelayResponse(tx_hash=task.id, status="queued")


def _extract_sender_address(body: RelayRequest) -> str | None:
    """Extract a screenable address from relay request.

    Returns the sender address if extractable from the operation context,
    or None if not applicable. This is a best-effort extraction since
    ZK proofs intentionally hide the sender.
    """
    # In a privacy-preserving system, the sender is hidden.
    # Sanctions screening is applied when addresses are voluntarily provided
    # (e.g., via view key registration or withdrawal destination).
    # For relay requests, return None — screening happens at deposit/withdrawal.
    return None
