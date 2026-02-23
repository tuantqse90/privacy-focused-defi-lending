"""Shared fixtures for relayer tests."""

from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def mock_web3_service():
    """Mock Web3Service with default return values."""
    service = MagicMock()
    service.get_gas_price.return_value = 20_000_000_000  # 20 gwei
    service.get_balance.return_value = 10 * 10**18  # 10 ETH
    service.get_nonce.return_value = 0
    service.get_latest_block.return_value = 100
    service.submit_relay.return_value = "0x" + "ab" * 32
    service.account = MagicMock()
    service.account.address = "0x" + "11" * 20
    return service


@pytest.fixture
def mock_redis():
    """Mock Redis client."""
    r = MagicMock()
    r.incr.return_value = 1
    r.get.return_value = b"0"
    r.set.return_value = True
    return r


@pytest.fixture
def app_client():
    """TestClient for the FastAPI app with mocked Celery and services."""
    with patch("src.routes.relay.submit_relay_tx") as mock_task:
        mock_result = MagicMock()
        mock_result.id = "test-task-id-123"
        mock_task.delay.return_value = mock_result

        from src.main import app

        with TestClient(app) as client:
            yield client, mock_task


@pytest.fixture
def valid_relay_payload():
    """Valid relay request payload for a borrow operation (11 public inputs)."""
    return {
        "operation_type": "borrow",
        "proof": "0x" + "aa" * 64,
        "public_inputs": ["0x" + f"{i:02x}" * 32 for i in range(11)],
        "relayer_fee": "2000000000000000",  # 0.002 ETH > min_fee_wei
    }
