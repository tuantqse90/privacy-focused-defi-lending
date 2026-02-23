"""Sample commitments, nullifiers, mock proofs, and public input builders.

All values use keccak256 to match PositionManager.sol and the Python Merkle tree.
The ZKVerifier placeholder accepts any non-empty proof when a VK is registered.
"""

from web3 import Web3

# ---------------------------------------------------------------------------
# Mock proof bytes — ZKVerifier accepts any non-empty proof
# ---------------------------------------------------------------------------
MOCK_PROOF = bytes.fromhex("1234")

# ---------------------------------------------------------------------------
# Commitment / nullifier helpers
# ---------------------------------------------------------------------------


def make_commitment(secret: bytes, nonce: int) -> bytes:
    """Create a note commitment: keccak256(secret || nonce)."""
    return Web3.keccak(secret + nonce.to_bytes(32, "big"))


def make_nullifier(commitment: bytes, owner_secret: bytes) -> bytes:
    """Create a nullifier: keccak256(commitment || ownerSecret)."""
    return Web3.keccak(commitment + owner_secret)


def random_commitment(seed: int) -> bytes:
    """Deterministic commitment from an integer seed."""
    return Web3.keccak(seed.to_bytes(32, "big"))


def random_nullifier(seed: int) -> bytes:
    """Deterministic nullifier from an integer seed (different domain)."""
    return Web3.keccak(b"nullifier" + seed.to_bytes(32, "big"))


# ---------------------------------------------------------------------------
# Public input builders (match ZKVerifier expected PI counts)
# ---------------------------------------------------------------------------


def deposit_public_inputs() -> list[bytes]:
    """4 public inputs for the deposit circuit."""
    return [
        (1).to_bytes(32, "big"),  # commitment
        (2).to_bytes(32, "big"),  # amount
        (3).to_bytes(32, "big"),  # asset
        (4).to_bytes(32, "big"),  # protocol
    ]


def borrow_public_inputs(
    merkle_root: bytes,
    nullifier: bytes,
    new_commitment: bytes,
    borrow_amount: int,
    recipient: str,
    protocol_id: int = 0,
) -> list[bytes]:
    """11 public inputs for the borrow circuit."""
    pis = [
        merkle_root,
        nullifier,
        new_commitment,
        borrow_amount.to_bytes(32, "big"),
        int(recipient, 16).to_bytes(32, "big") if isinstance(recipient, str) else recipient,
        protocol_id.to_bytes(32, "big"),
    ]
    # Pad to 11 PIs (remaining are price/fee fields not read by vault)
    while len(pis) < 11:
        pis.append((0).to_bytes(32, "big"))
    return pis


def repay_public_inputs(
    merkle_root: bytes,
    nullifier: bytes,
    new_commitment: bytes,
    protocol_id: int = 0,
) -> list[bytes]:
    """7 public inputs for the repay circuit."""
    pis = [
        merkle_root,
        nullifier,
        new_commitment,
        protocol_id.to_bytes(32, "big"),
    ]
    # Pad to 7 PIs
    while len(pis) < 7:
        pis.append((0).to_bytes(32, "big"))
    return pis


def withdraw_public_inputs(
    merkle_root: bytes,
    nullifier: bytes,
    new_commitment: bytes,
    withdraw_amount: int,
    recipient: str,
    protocol_id: int = 0,
) -> list[bytes]:
    """12 public inputs for the withdraw circuit."""
    pis = [
        merkle_root,
        nullifier,
        new_commitment,
        withdraw_amount.to_bytes(32, "big"),
        int(recipient, 16).to_bytes(32, "big") if isinstance(recipient, str) else recipient,
        protocol_id.to_bytes(32, "big"),
    ]
    # Pad to 12 PIs
    while len(pis) < 12:
        pis.append((0).to_bytes(32, "big"))
    return pis


def liquidate_public_inputs(
    merkle_root: bytes,
    nullifier: bytes,
    new_commitment: bytes,
    collateral: int,
    debt: int,
    protocol_id: int = 0,
    liquidator: str = "0x0000000000000000000000000000000000000000",
) -> list[bytes]:
    """12 public inputs for the liquidate circuit."""
    pis = [
        merkle_root,
        nullifier,
        new_commitment,
        collateral.to_bytes(32, "big"),
        debt.to_bytes(32, "big"),
        protocol_id.to_bytes(32, "big"),
        int(liquidator, 16).to_bytes(32, "big"),
    ]
    # Pad to 12 PIs
    while len(pis) < 12:
        pis.append((0).to_bytes(32, "big"))
    return pis
