"""Tests for POST /relay endpoint."""

from unittest.mock import MagicMock, patch


def test_valid_relay_request(app_client, valid_relay_payload):
    """Valid relay request should be accepted and queued."""
    client, mock_task = app_client
    response = client.post("/relay", json=valid_relay_payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "queued"
    assert data["tx_hash"] == "test-task-id-123"
    mock_task.delay.assert_called_once()


def test_invalid_operation_type(app_client):
    """Invalid operation type should return 422."""
    client, _ = app_client
    payload = {
        "operation_type": "invalid_op",
        "proof": "0x" + "aa" * 64,
        "public_inputs": ["0x" + "00" * 32],
        "relayer_fee": "2000000000000000",
    }
    response = client.post("/relay", json=payload)
    assert response.status_code == 422


def test_wrong_pi_count(app_client):
    """Wrong number of public inputs should return 400."""
    client, _ = app_client
    payload = {
        "operation_type": "borrow",
        "proof": "0x" + "aa" * 64,
        "public_inputs": ["0x" + "00" * 32] * 5,  # Should be 11
        "relayer_fee": "2000000000000000",
    }
    response = client.post("/relay", json=payload)
    assert response.status_code == 400
    assert "Expected 11" in response.json()["detail"]


def test_insufficient_fee(app_client):
    """Fee below minimum should return 400."""
    client, _ = app_client
    payload = {
        "operation_type": "borrow",
        "proof": "0x" + "aa" * 64,
        "public_inputs": ["0x" + "00" * 32] * 11,
        "relayer_fee": "100",  # Way below min_fee_wei
    }
    response = client.post("/relay", json=payload)
    assert response.status_code == 400
    assert "below minimum" in response.json()["detail"]


def test_invalid_hex_proof(app_client):
    """Invalid hex in proof should return 400."""
    client, _ = app_client
    payload = {
        "operation_type": "borrow",
        "proof": "not_valid_hex",
        "public_inputs": ["0x" + "00" * 32] * 11,
        "relayer_fee": "2000000000000000",
    }
    response = client.post("/relay", json=payload)
    assert response.status_code == 400
    assert "Invalid hex" in response.json()["detail"]
