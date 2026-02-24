"""Poseidon hash helper for integration tests.

Provides the same hash function as PositionManager.sol (Poseidon over BN254).
"""

import sys
from pathlib import Path

# Add indexer to path so we can import its poseidon module
_INDEXER_ROOT = Path(__file__).resolve().parent.parent.parent / "services" / "indexer"
if str(_INDEXER_ROOT) not in sys.path:
    sys.path.insert(0, str(_INDEXER_ROOT))

from src.merkle.poseidon import poseidon_hash as _poseidon_hash


def hash_left_right(left: bytes, right: bytes) -> bytes:
    """Poseidon hash of two 32-byte values. Matches PositionManager._hashLeftRight."""
    l = int.from_bytes(left, "big")
    r = int.from_bytes(right, "big")
    return _poseidon_hash(l, r).to_bytes(32, "big")
