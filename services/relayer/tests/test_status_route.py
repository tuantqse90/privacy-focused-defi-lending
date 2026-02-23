"""Tests for GET /status/{tx_hash} endpoint."""

from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient


def test_pending_status():
    """Pending task should return status 'pending'."""
    mock_result = MagicMock()
    mock_result.state = "PENDING"

    with patch("src.tasks.celery_app.celery_app") as mock_celery:
        mock_celery.AsyncResult.return_value = mock_result

        from src.main import app

        with TestClient(app) as client:
            response = client.get("/status/some-task-id")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "pending"
    assert data["tx_hash"] == "some-task-id"


def test_confirmed_status():
    """Successful task should return status 'confirmed' with result data."""
    mock_result = MagicMock()
    mock_result.state = "SUCCESS"
    mock_result.result = {
        "tx_hash": "0x" + "ff" * 32,
        "block_number": 42,
        "gas_used": 250000,
    }

    with patch("src.tasks.celery_app.celery_app") as mock_celery:
        mock_celery.AsyncResult.return_value = mock_result

        from src.main import app

        with TestClient(app) as client:
            response = client.get("/status/task-123")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "confirmed"
    assert data["tx_hash"] == "0x" + "ff" * 32
    assert data["block_number"] == 42
    assert data["gas_used"] == 250000


def test_failed_status():
    """Failed task should return status 'failed'."""
    mock_result = MagicMock()
    mock_result.state = "FAILURE"

    with patch("src.tasks.celery_app.celery_app") as mock_celery:
        mock_celery.AsyncResult.return_value = mock_result

        from src.main import app

        with TestClient(app) as client:
            response = client.get("/status/failed-task")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "failed"
