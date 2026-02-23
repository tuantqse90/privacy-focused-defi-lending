"""Privacy conftest — snapshot/revert only for tests needing Anvil.

test_anonymity_set.py and test_commitment.py are pure Python.
test_event_privacy.py needs Anvil for on-chain event inspection.
"""

import pytest


@pytest.fixture(autouse=True)
def _privacy_snapshot(request):
    """Conditionally apply snapshot/revert — skip for pure Python tests."""
    if "test_event_privacy" in str(request.fspath):
        request.getfixturevalue("anvil_snapshot")
    yield
