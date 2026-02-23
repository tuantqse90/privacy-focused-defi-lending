"""Tests for the price service."""

from unittest.mock import MagicMock

import pytest

from src.services.price_service import PriceService


@pytest.fixture
def mock_w3():
    w3 = MagicMock()
    return w3


@pytest.fixture
def price_service(mock_w3):
    # Create mock adapter contract
    mock_contract = MagicMock()
    mock_contract.functions.getOraclePrice.return_value.call.return_value = 10**18
    mock_contract.functions.getLiquidationThreshold.return_value.call.return_value = 8250
    mock_contract.functions.getLiquidationBonus.return_value.call.return_value = 500
    mock_contract.functions.getCloseFactor.return_value.call.return_value = 5000

    mock_w3.eth.contract.return_value = mock_contract

    return PriceService(w3=mock_w3, adapter_addresses={1: "0x" + "aa" * 20})


def test_get_oracle_price(price_service):
    """Should return the oracle price from the adapter."""
    price = price_service.get_oracle_price(1, "0x" + "bb" * 20)
    assert price == 10**18


def test_get_liquidation_threshold(price_service):
    """Should return the liquidation threshold from the adapter."""
    lt = price_service.get_liquidation_threshold(1, "0x" + "bb" * 20)
    assert lt == 8250


def test_unknown_protocol_raises(price_service):
    """Should raise ValueError for unknown protocol ID."""
    with pytest.raises(ValueError, match="Unknown protocol ID"):
        price_service.get_oracle_price(999, "0x" + "bb" * 20)
