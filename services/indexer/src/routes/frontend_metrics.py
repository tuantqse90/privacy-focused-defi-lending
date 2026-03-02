"""Frontend metrics ingestion endpoints.

Accepts Web Vitals, error reports, and analytics events from the browser.
All data is anonymous — no PII is collected or stored.
"""

from enum import Enum
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field
from prometheus_client import Counter, Histogram

router = APIRouter(prefix="/api/v1", tags=["frontend-metrics"])

# ── Prometheus metrics ──────────────────────────────────────────────

frontend_web_vitals = Histogram(
    "frontend_web_vitals",
    "Web Vitals metrics from the frontend",
    labelnames=["name", "rating"],
    buckets=[0.1, 0.25, 0.5, 1, 2.5, 5, 10, 25],
)

frontend_errors_total = Counter(
    "frontend_errors_total",
    "Frontend error reports",
    labelnames=["error_type"],
)

frontend_events_total = Counter(
    "frontend_events_total",
    "Frontend analytics events",
    labelnames=["event"],
)


# ── Request models ──────────────────────────────────────────────────

class VitalName(str, Enum):
    CLS = "CLS"
    LCP = "LCP"
    INP = "INP"
    TTFB = "TTFB"
    FCP = "FCP"


class VitalRating(str, Enum):
    good = "good"
    needs_improvement = "needs-improvement"
    poor = "poor"


class VitalsPayload(BaseModel):
    name: VitalName
    value: float = Field(ge=0)
    rating: VitalRating


class ErrorPayload(BaseModel):
    error_type: str = Field(max_length=64)
    message: str = Field(max_length=512)


ALLOWED_EVENTS = frozenset({
    "wallet_connected",
    "deposit_started",
    "deposit_completed",
    "borrow_started",
    "borrow_completed",
    "repay_started",
    "repay_completed",
    "withdraw_started",
    "withdraw_completed",
    "proof_generated",
    "language_changed",
    "page_viewed",
})


class AnalyticsPayload(BaseModel):
    event: str = Field(max_length=64)


# ── Routes ──────────────────────────────────────────────────────────

@router.post("/vitals")
async def ingest_vitals(body: VitalsPayload) -> dict[str, str]:
    frontend_web_vitals.labels(name=body.name.value, rating=body.rating.value).observe(body.value)
    return {"status": "ok"}


@router.post("/errors")
async def ingest_error(body: ErrorPayload) -> dict[str, str]:
    frontend_errors_total.labels(error_type=body.error_type).inc()
    return {"status": "ok"}


@router.post("/analytics")
async def ingest_analytics(body: AnalyticsPayload) -> dict[str, str]:
    if body.event not in ALLOWED_EVENTS:
        from fastapi import HTTPException
        raise HTTPException(status_code=422, detail=f"Unknown event: {body.event}")
    frontend_events_total.labels(event=body.event).inc()
    return {"status": "ok"}
