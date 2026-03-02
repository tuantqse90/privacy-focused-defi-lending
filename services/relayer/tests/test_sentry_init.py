"""Tests for relayer Sentry initialization."""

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
            sentry_dsn="https://key@sentry.io/123",
            sentry_traces_sample_rate=0.2,
            sentry_environment="staging",
        )
        with patch("src.sentry_init.sentry_sdk.init") as mock_init:
            init_sentry(settings)
            mock_init.assert_called_once()
            call_kwargs = mock_init.call_args[1]
            assert call_kwargs["dsn"] == "https://key@sentry.io/123"
            assert call_kwargs["traces_sample_rate"] == 0.2
            assert call_kwargs["environment"] == "staging"
            assert call_kwargs["send_default_pii"] is False

    def test_environment_none_when_empty(self):
        """Should pass None environment when sentry_environment is empty."""
        settings = MagicMock(
            sentry_dsn="https://key@sentry.io/123",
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
        """Should redact 0x-prefixed Ethereum addresses in exception values."""
        event = {
            "exception": {
                "values": [
                    {"value": "Error for 0x1234567890abcdef1234567890abcdef12345678"}
                ]
            }
        }
        result = _before_send(event, {})
        assert result is not None
        assert "0x[REDACTED]" in result["exception"]["values"][0]["value"]
        assert "0x1234567890abcdef" not in result["exception"]["values"][0]["value"]

    def test_strips_relay_request_body(self):
        """Should strip request body on /relay path."""
        event = {
            "request": {
                "url": "http://localhost:8000/relay",
                "data": '{"proof": "0xdeadbeef...", "publicInputs": [...]}',
            }
        }
        result = _before_send(event, {})
        assert result is not None
        assert "data" not in result["request"]

    def test_preserves_safe_request_body(self):
        """Should preserve request body on non-sensitive paths."""
        event = {
            "request": {
                "url": "http://localhost:8000/health",
                "data": '{"status": "ok"}',
            }
        }
        result = _before_send(event, {})
        assert result is not None
        assert result["request"]["data"] == '{"status": "ok"}'

    def test_handles_missing_request(self):
        """Should handle events without request data."""
        event = {"message": "Something happened"}
        result = _before_send(event, {})
        assert result is not None
        assert result["message"] == "Something happened"

    def test_handles_missing_exception(self):
        """Should handle events without exception data."""
        event = {"request": {"url": "http://localhost:8000/health"}}
        result = _before_send(event, {})
        assert result is not None

    def test_redacts_multiple_addresses(self):
        """Should redact all addresses in a single exception value."""
        event = {
            "exception": {
                "values": [
                    {
                        "value": "Transfer from 0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa to 0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb failed"
                    }
                ]
            }
        }
        result = _before_send(event, {})
        value = result["exception"]["values"][0]["value"]
        assert value.count("0x[REDACTED]") == 2
        assert "0xaaaa" not in value
