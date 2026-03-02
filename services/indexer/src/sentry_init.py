"""Privacy-first Sentry initialization for the indexer service."""

import re

import sentry_sdk

_ADDRESS_RE = re.compile(r"0x[a-fA-F0-9]{40}")
_SENSITIVE_PATHS = {"/api/v1/encrypted-notes"}


def _before_send(event: dict, hint: dict) -> dict | None:
    """Redact Ethereum addresses and strip request bodies on sensitive paths."""
    # Redact addresses in exception values
    if "exception" in event:
        for exc in event["exception"].get("values", []):
            if exc.get("value"):
                exc["value"] = _ADDRESS_RE.sub("0x[REDACTED]", exc["value"])

    # Strip request body on sensitive paths
    request = event.get("request", {})
    url = request.get("url", "")
    if any(path in url for path in _SENSITIVE_PATHS):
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
