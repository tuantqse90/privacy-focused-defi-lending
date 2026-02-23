"""Performance conftest — snapshot/revert for tests needing Anvil.

NOT autouse — test_merkle_bench.py runs as pure Python without Anvil.
test_gas_bench.py and test_throughput.py get isolation through their
fixture dependencies (vault, pm, etc.) which pull in anvil_snapshot.
"""

import pytest


@pytest.fixture(autouse=True)
def _perf_snapshot(request):
    """Conditionally apply snapshot/revert — skip for pure Python benchmarks."""
    if "test_merkle_bench" in str(request.fspath):
        yield
        return
    # For gas/throughput tests, activate snapshot isolation
    request.getfixturevalue("anvil_snapshot")
    yield
