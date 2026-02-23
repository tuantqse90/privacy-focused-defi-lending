"""Tests for GET /fee-estimate endpoint."""

from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from src.routes.fee import set_fee_service


def test_valid_fee_estimate():
    """Should return fee estimate for a valid operation type."""
    mock_fee_service = MagicMock()
    mock_fee_service.estimate_fee.return_value = {
        "operation_type": "borrow",
        "estimated_gas": 350_000,
        "gas_price_wei": 20_000_000_000,
        "fee_wei": 8_400_000_000_000_000,
    }
    set_fee_service(mock_fee_service)

    from src.main import app

    with TestClient(app) as client:
        response = client.get("/fee-estimate?operation_type=borrow")

    assert response.status_code == 200
    data = response.json()
    assert data["operation_type"] == "borrow"
    assert data["estimated_gas"] == 350_000
    assert data["fee_wei"] == 8_400_000_000_000_000

    # Cleanup
    set_fee_service(None)


def test_all_operation_types():
    """Should work for all valid operation types."""
    mock_fee_service = MagicMock()
    mock_fee_service.estimate_fee.return_value = {
        "operation_type": "test",
        "estimated_gas": 300_000,
        "gas_price_wei": 10_000_000_000,
        "fee_wei": 3_600_000_000_000_000,
    }
    set_fee_service(mock_fee_service)

    from src.main import app

    with TestClient(app) as client:
        for op in ["borrow", "repay", "withdraw", "liquidate"]:
            response = client.get(f"/fee-estimate?operation_type={op}")
            assert response.status_code == 200

    set_fee_service(None)


def test_invalid_operation_type():
    """Invalid operation type should return 422."""
    from src.main import app

    with TestClient(app) as client:
        response = client.get("/fee-estimate?operation_type=invalid")

    assert response.status_code == 422
