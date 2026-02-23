"""E2E conftest — auto-apply snapshot/revert for all E2E tests."""

import pytest


@pytest.fixture(autouse=True)
def _e2e_snapshot(anvil_snapshot):
    """Every E2E test gets snapshot/revert isolation via the root fixture."""
    yield
