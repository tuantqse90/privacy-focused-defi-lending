"""Poseidon hash for BN254 scalar field (2-input, state width t=3).

Circomlib-compatible parameters matching Noir's std::hash::poseidon::bn254.
Used for Merkle tree hashing -- must produce identical outputs to PoseidonT3.sol.

Round constants and MDS matrix are loaded from the extracted constants JSON
(scripts/poseidon_constants_extracted.json) to guarantee exact correspondence
with the Solidity contract and Noir circuits.
"""

import json
from pathlib import Path

P = 21888242871839275222246405745257275088548364400416034343698204186575808495617
RF = 8  # full rounds
RP = 57  # partial rounds

# ---------------------------------------------------------------------------
# Load constants from the canonical JSON produced by the extraction script.
# ---------------------------------------------------------------------------
# Look for constants in local directory first (Docker), then project root (dev)
_LOCAL_PATH = Path(__file__).resolve().parent / "poseidon_constants.json"
_ROOT_PATH = (
    Path(__file__).resolve().parent.parent.parent.parent.parent
    / "scripts"
    / "poseidon_constants_extracted.json"
)
_CONSTANTS_PATH = _LOCAL_PATH if _LOCAL_PATH.exists() else _ROOT_PATH

with open(_CONSTANTS_PATH) as _f:
    _data = json.load(_f)

_t3 = _data["t3"]

# MDS matrix (3x3)
M: list[list[int]] = [
    [int(v, 16) for v in row] for row in _t3["M"]
]

# Round constants (195 values)
C: list[int] = [int(v, 16) for v in _t3["C"]]

assert len(C) == 195, f"Expected 195 round constants, got {len(C)}"
assert len(M) == 3 and all(len(row) == 3 for row in M), "MDS matrix must be 3x3"

# Clean up module namespace
del _f, _data, _t3


def poseidon_hash(left: int, right: int) -> int:
    """Compute Poseidon hash of two field elements.

    Matches PoseidonT3.sol and Noir's hash_2().

    Args:
        left: First BN254 scalar field element (0 <= left < P).
        right: Second BN254 scalar field element (0 <= right < P).

    Returns:
        The Poseidon hash as an integer in the BN254 scalar field.
    """
    state = [0, left, right]

    for r in range(RF + RP):
        # Add round constants
        for i in range(3):
            state[i] = (state[i] + C[r * 3 + i]) % P

        # S-box (x^5)
        if r < RF // 2 or r >= RF // 2 + RP:
            # Full round: apply to all elements
            for i in range(3):
                state[i] = pow(state[i], 5, P)
        else:
            # Partial round: only first element
            state[0] = pow(state[0], 5, P)

        # MDS matrix multiply
        new_state = [0, 0, 0]
        for i in range(3):
            for j in range(3):
                new_state[i] = (new_state[i] + M[i][j] * state[j]) % P
        state = new_state

    return state[0]
