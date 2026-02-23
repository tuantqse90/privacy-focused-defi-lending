"""Tests for admin routes."""

from fastapi.testclient import TestClient


def _make_client():
    """Create a TestClient that triggers the lifespan."""
    from src.main import app
    return TestClient(app)


def test_get_status():
    """GET /admin/status should return bot status."""
    with _make_client() as client:
        response = client.get("/admin/status")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "running"
        assert data["monitored_positions"] == 0


def test_add_position():
    """POST /admin/positions should add a position."""
    with _make_client() as client:
        position = {
            "commitment": "0x" + "aa" * 32,
            "leaf_index": 0,
            "collateral_amount": 10 * 10**18,
            "debt_amount": 5 * 10**18,
            "collateral_asset": "0x" + "cc" * 20,
            "debt_asset": "0x" + "dd" * 20,
            "protocol_id": 1,
        }
        response = client.post("/admin/positions", json=position)
        assert response.status_code == 200
        assert response.json()["status"] == "added"

        # Verify via status endpoint
        status = client.get("/admin/status").json()
        assert status["monitored_positions"] == 1


def test_remove_position():
    """DELETE /admin/positions/{commitment} should remove a position."""
    commitment = "0x" + "aa" * 32
    with _make_client() as client:
        # Add first via API
        position = {
            "commitment": commitment,
            "leaf_index": 0,
            "collateral_amount": 10 * 10**18,
            "debt_amount": 5 * 10**18,
            "collateral_asset": "0x" + "cc" * 20,
            "debt_asset": "0x" + "dd" * 20,
            "protocol_id": 1,
        }
        client.post("/admin/positions", json=position)

        response = client.delete(f"/admin/positions/{commitment}")
        assert response.status_code == 200
        assert response.json()["status"] == "removed"

        # Verify removal
        status = client.get("/admin/status").json()
        assert status["monitored_positions"] == 0


def test_remove_nonexistent_position():
    """DELETE /admin/positions/{commitment} should return 404 for unknown position."""
    with _make_client() as client:
        response = client.delete("/admin/positions/0x" + "ff" * 32)
        assert response.status_code == 404
