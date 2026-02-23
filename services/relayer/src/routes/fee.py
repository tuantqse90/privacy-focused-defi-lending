"""GET /fee-estimate endpoint - estimate relay fees for an operation type."""

from fastapi import APIRouter, HTTPException, Query

from src.models import FeeEstimateResponse, OperationType
from src.services.fee_service import FeeService

router = APIRouter()

# Fee service instance, set during app startup via set_fee_service()
_fee_service: FeeService | None = None


def set_fee_service(service: FeeService) -> None:
    """Inject the FeeService instance (called during app lifespan startup)."""
    global _fee_service
    _fee_service = service


@router.get("/fee-estimate", response_model=FeeEstimateResponse)
async def fee_estimate(
    operation_type: OperationType = Query(...),
) -> FeeEstimateResponse:
    """Return a fee estimate for the given operation type."""
    if _fee_service is None:
        raise HTTPException(status_code=503, detail="Fee service not initialized")

    estimate = _fee_service.estimate_fee(operation_type.value)
    return FeeEstimateResponse(**estimate)
