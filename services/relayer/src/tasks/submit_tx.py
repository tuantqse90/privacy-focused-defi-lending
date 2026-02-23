"""Celery task for submitting relay transactions on-chain."""

import structlog
from celery import Task

from src.tasks.celery_app import celery_app

logger = structlog.get_logger()


@celery_app.task(bind=True, max_retries=3, default_retry_delay=5)
def submit_relay_tx(
    self: Task,
    op_type: int,
    proof_hex: str,
    public_inputs_hex: list[str],
    relay_nonce_hex: str,
) -> dict:
    """Submit a relay transaction on-chain."""
    from src.config import settings
    from src.services.web3_service import Web3Service

    try:
        web3_service = Web3Service(
            rpc_url=settings.rpc_url,
            private_key=settings.relayer_private_key,
            relayer_contract_address=settings.relayer_contract_address,
            chain_id=settings.chain_id,
        )

        proof = bytes.fromhex(proof_hex.removeprefix("0x"))
        public_inputs = [
            bytes.fromhex(pi.removeprefix("0x")) for pi in public_inputs_hex
        ]
        relay_nonce = bytes.fromhex(relay_nonce_hex.removeprefix("0x"))

        tx_hash = web3_service.submit_relay(
            op_type, proof, public_inputs, relay_nonce
        )
        logger.info("relay_tx_submitted", tx_hash=tx_hash, op_type=op_type)
        return {"tx_hash": tx_hash, "status": "submitted"}
    except Exception as exc:
        logger.error("relay_tx_failed", error=str(exc), op_type=op_type)
        raise self.retry(exc=exc)
