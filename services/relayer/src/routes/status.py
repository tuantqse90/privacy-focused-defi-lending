"""GET /status/{tx_hash} endpoint - check relay transaction status."""

from fastapi import APIRouter

from src.models import TxStatusResponse

router = APIRouter()


@router.get("/status/{tx_hash}", response_model=TxStatusResponse)
async def get_status(tx_hash: str) -> TxStatusResponse:
    """Check the status of a previously submitted relay request by task ID."""
    from src.tasks.celery_app import celery_app

    # Check Celery task state
    result = celery_app.AsyncResult(tx_hash)

    if result.state == "PENDING":
        return TxStatusResponse(tx_hash=tx_hash, status="pending")
    elif result.state == "SUCCESS":
        data = result.result or {}
        return TxStatusResponse(
            tx_hash=data.get("tx_hash", tx_hash),
            status="confirmed",
            block_number=data.get("block_number"),
            gas_used=data.get("gas_used"),
        )
    elif result.state == "FAILURE":
        return TxStatusResponse(tx_hash=tx_hash, status="failed")
    else:
        return TxStatusResponse(tx_hash=tx_hash, status=result.state.lower())
