"""Privacy-first Sentry initialization for the liquidation bot service."""

import re

import sentry_sdk

_ADDRESS_RE = re.compile(r"0x[a-fA-F0-9]{40}")
_POSITION_DATA_KEYS = {"collateral", "debt", "health_factor", "secret_key", "note_secret"}


def _before_send(event: dict, hint: dict) -> dict | None:
    """Redact Ethereum addresses and position data fields."""
    # Redact addresses in exception values
    if "exception" in event:
        for exc in event["exception"].get("values", []):
            if exc.get("value"):
                exc["value"] = _ADDRESS_RE.sub("0x[REDACTED]", exc["value"])

    # Redact position data from extra context
    extra = event.get("extra", {})
    for key in list(extra.keys()):
        if key in _POSITION_DATA_KEYS:
            extra[key] = "[REDACTED]"

    # Strip request body (bot may forward proof data)
    request = event.get("request", {})
    if request.get("data"):
        request.pop("data", None)

    return event


def init_sentry(settings: object) -> None:
    """Initialize Sentry SDK. No-op if sentry_dsn is empty."""
    dsn = getattr(settings, "sentry_dsn", "")
    if not dsn:
        return

    environment = getattr(settings, "sentry_environment", "") or None
    traces_sample_rate = getattr(settings, "sentry_traces_sample_rate", 0.1)

    sentry_sdk.init(
        dsn=dsn,
        environment=environment,
        traces_sample_rate=traces_sample_rate,
        send_default_pii=False,
        before_send=_before_send,
    )
