"""Tests for sanctions screening service."""

import pytest

from src.services.sanctions import SanctionsScreener


def test_disabled_allows_all():
    """Disabled mode should allow all addresses."""
    screener = SanctionsScreener(mode="disabled")
    assert screener.check("0x" + "aa" * 20) is False
    assert screener.check("0x" + "bb" * 20) is False


def test_blocklist_blocks():
    """Blocklist mode should block listed addresses (case-insensitive)."""
    addr = "0x" + "aa" * 20
    screener = SanctionsScreener(mode="blocklist", blocklist={addr.lower()})
    assert screener.check(addr) is True
    assert screener.check(addr.upper()) is True


def test_blocklist_allows_unlisted():
    """Blocklist mode should allow addresses not on the list."""
    blocked = "0x" + "aa" * 20
    allowed = "0x" + "bb" * 20
    screener = SanctionsScreener(mode="blocklist", blocklist={blocked.lower()})
    assert screener.check(allowed) is False


def test_api_mode_raises():
    """API mode should raise NotImplementedError."""
    screener = SanctionsScreener(mode="api")
    with pytest.raises(NotImplementedError, match="Chainalysis"):
        screener.check("0x" + "aa" * 20)


def test_invalid_mode_raises():
    """Invalid mode should raise ValueError."""
    with pytest.raises(ValueError, match="Invalid sanctions mode"):
        SanctionsScreener(mode="invalid")
