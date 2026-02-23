"""Admin routes for the liquidation bot."""

from fastapi import APIRouter, HTTPException

from src.models import BotStatus, PositionData

router = APIRouter(prefix="/admin", tags=["admin"])

# Module-level references set during app startup
_monitor = None
_liquidation_service = None


def set_services(monitor, liquidation_service):
    global _monitor, _liquidation_service
    _monitor = monitor
    _liquidation_service = liquidation_service


@router.get("/status", response_model=BotStatus)
async def get_status():
    """Get current liquidation bot status."""
    if _monitor is None or _liquidation_service is None:
        return BotStatus(status="not_initialized")

    return BotStatus(
        status="running",
        monitored_positions=len(_monitor.positions),
        pending_liquidations=_liquidation_service.pending_count,
        last_poll_block=_liquidation_service.last_poll_block,
    )


@router.post("/positions", response_model=dict)
async def add_position(position: PositionData):
    """Add a position to the monitoring set."""
    if _monitor is None:
        raise HTTPException(status_code=503, detail="Monitor not initialized")

    _monitor.add_position(position)
    return {"status": "added", "commitment": position.commitment}


@router.delete("/positions/{commitment}", response_model=dict)
async def remove_position(commitment: str):
    """Remove a position from the monitoring set."""
    if _monitor is None:
        raise HTTPException(status_code=503, detail="Monitor not initialized")

    removed = _monitor.remove_position(commitment)
    if not removed:
        raise HTTPException(status_code=404, detail="Position not found")

    return {"status": "removed", "commitment": commitment}
