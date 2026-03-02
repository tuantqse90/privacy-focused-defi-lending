"""Tests for liquidation bot Sentry initialization."""

from unittest.mock import MagicMock, patch

import pytest

from src.sentry_init import _before_send, init_sentry


class TestInitSentry:
    """Tests for init_sentry()."""

    def test_noop_without_dsn(self):
        """Should not initialize Sentry when DSN is empty."""
        settings = MagicMock(sentry_dsn="")
        with patch("src.sentry_init.sentry_sdk.init") as mock_init:
            init_sentry(settings)
            mock_init.assert_not_called()

    def test_initializes_with_dsn(self):
        """Should initialize Sentry when DSN is provided."""
        settings = MagicMock(
            sentry_dsn="https://key@sentry.io/789",
            sentry_traces_sample_rate=0.5,
            sentry_environment="testnet",
        )
        with patch("src.sentry_init.sentry_sdk.init") as mock_init:
            init_sentry(settings)
            mock_init.assert_called_once()
            call_kwargs = mock_init.call_args[1]
            assert call_kwargs["dsn"] == "https://key@sentry.io/789"
            assert call_kwargs["traces_sample_rate"] == 0.5
            assert call_kwargs["environment"] == "testnet"
            assert call_kwargs["send_default_pii"] is False

    def test_environment_none_when_empty(self):
        """Should pass None environment when sentry_environment is empty."""
        settings = MagicMock(
            sentry_dsn="https://key@sentry.io/789",
            sentry_traces_sample_rate=0.1,
            sentry_environment="",
        )
        with patch("src.sentry_init.sentry_sdk.init") as mock_init:
            init_sentry(settings)
            call_kwargs = mock_init.call_args[1]
            assert call_kwargs["environment"] is None


class TestBeforeSend:
    """Tests for _before_send() privacy filter."""

    def test_redacts_ethereum_addresses(self):
        """Should redact Ethereum addresses in exception values."""
        event = {
            "exception": {
                "values": [
                    {"value": "Liquidation failed for 0xabcdefabcdefabcdefabcdefabcdefabcdefabcd"}
                ]
            }
        }
        result = _before_send(event, {})
        assert result is not None
        assert "0x[REDACTED]" in result["exception"]["values"][0]["value"]

    def test_redacts_position_data(self):
        """Should redact position data fields from extra context."""
        event = {
            "extra": {
                "collateral": "1000000000000000000",
                "debt": "500000000000000000",
                "health_factor": "1.5",
                "safe_field": "keep-this",
            }
        }
        result = _before_send(event, {})
        assert result is not None
        assert result["extra"]["collateral"] == "[REDACTED]"
        assert result["extra"]["debt"] == "[REDACTED]"
        assert result["extra"]["health_factor"] == "[REDACTED]"
        assert result["extra"]["safe_field"] == "keep-this"

    def test_strips_request_body(self):
        """Should strip all request bodies (bot may forward proof data)."""
        event = {
            "request": {
                "url": "http://localhost:8000/relay",
                "data": '{"proof": "0x..."}',
            }
        }
        result = _before_send(event, {})
        assert result is not None
        assert "data" not in result["request"]

    def test_handles_missing_request(self):
        """Should handle events without request data."""
        event = {"message": "Bot error"}
        result = _before_send(event, {})
        assert result is not None
