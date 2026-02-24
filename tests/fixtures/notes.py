"""Sample commitments, nullifiers, mock proofs, and public input builders.

All values use keccak256 to match PositionManager.sol and the Python Merkle tree.
The ZKVerifier placeholder accepts any non-empty proof when a VK is registered.
"""

import hashlib
import json
import os
import struct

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


# ---------------------------------------------------------------------------
# Liquidation key / ECIES helpers (pure Python, no external EC library)
# ---------------------------------------------------------------------------

# secp256k1 curve parameters
_P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F
_N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141
_Gx = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798
_Gy = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8


def _mod_inv(a: int, m: int) -> int:
    old_r, r = a % m, m
    old_s, s = 1, 0
    while r != 0:
        q = old_r // r
        old_r, r = r, old_r - q * r
        old_s, s = s, old_s - q * s
    return old_s % m


def _point_add(p1, p2):
    if p1 is None:
        return p2
    if p2 is None:
        return p1
    x1, y1 = p1
    x2, y2 = p2
    if x1 == x2 and y1 != y2:
        return None
    if x1 == x2:
        lam = (3 * x1 * x1 * _mod_inv(2 * y1, _P)) % _P
    else:
        lam = ((y2 - y1) * _mod_inv((x2 - x1) % _P, _P)) % _P
    x3 = (lam * lam - x1 - x2) % _P
    y3 = (lam * (x1 - x3) - y1) % _P
    return (x3, y3)


def _scalar_mult(k: int, point):
    result = None
    addend = point
    while k > 0:
        if k & 1:
            result = _point_add(result, addend)
        addend = _point_add(addend, addend)
        k >>= 1
    return result


def _compress_point(point) -> bytes:
    x, y = point
    prefix = 0x02 if y % 2 == 0 else 0x03
    return bytes([prefix]) + x.to_bytes(32, "big")


def _decompress_point(data: bytes):
    prefix = data[0]
    x = int.from_bytes(data[1:33], "big")
    y_sq = (pow(x, 3, _P) + 7) % _P
    y = pow(y_sq, (_P + 1) // 4, _P)
    if (prefix == 0x02 and y % 2 != 0) or (prefix == 0x03 and y % 2 == 0):
        y = _P - y
    return (x, y)


def generate_ecies_keypair() -> tuple[bytes, bytes]:
    """Generate a random secp256k1 keypair for ECIES.

    Returns:
        (private_key_bytes_32, compressed_public_key_bytes_33)
    """
    priv_int = int.from_bytes(os.urandom(32), "big") % _N
    if priv_int == 0:
        priv_int = 1
    pub_point = _scalar_mult(priv_int, (_Gx, _Gy))
    return priv_int.to_bytes(32, "big"), _compress_point(pub_point)


def ecies_encrypt(public_key: bytes, plaintext: bytes) -> bytes:
    """Encrypt data using ECIES (secp256k1 + SHA-256 + AES-256-GCM).

    Format: ephemeral_pubkey(33) || iv(12) || ciphertext || tag(16)
    """
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    pub_point = _decompress_point(public_key)
    # Ephemeral keypair
    eph_priv = int.from_bytes(os.urandom(32), "big") % _N
    if eph_priv == 0:
        eph_priv = 1
    eph_pub = _scalar_mult(eph_priv, (_Gx, _Gy))
    eph_pub_compressed = _compress_point(eph_pub)
    # ECDH shared secret
    shared = _scalar_mult(eph_priv, pub_point)
    shared_x = shared[0].to_bytes(32, "big")
    aes_key = hashlib.sha256(shared_x).digest()
    # AES-256-GCM encrypt
    iv = os.urandom(12)
    aesgcm = AESGCM(aes_key)
    ct_and_tag = aesgcm.encrypt(iv, plaintext, None)
    return eph_pub_compressed + iv + ct_and_tag


def ecies_decrypt(private_key: bytes, ciphertext: bytes) -> bytes:
    """Decrypt ECIES blob using the private key.

    Expects format: ephemeral_pubkey(33) || iv(12) || ciphertext || tag(16)
    """
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    eph_pub_compressed = ciphertext[:33]
    iv = ciphertext[33:45]
    ct_and_tag = ciphertext[45:]
    eph_pub_point = _decompress_point(eph_pub_compressed)
    priv_int = int.from_bytes(private_key, "big")
    shared = _scalar_mult(priv_int, eph_pub_point)
    shared_x = shared[0].to_bytes(32, "big")
    aes_key = hashlib.sha256(shared_x).digest()
    aesgcm = AESGCM(aes_key)
    return aesgcm.decrypt(iv, ct_and_tag, None)


def make_encrypted_position_data(
    public_key: bytes,
    owner: str,
    asset: str,
    amount: int,
    debt: int = 0,
    debt_asset: str = "0x0000000000000000000000000000000000000000",
    protocol: int = 0,
    nonce: int = 1,
) -> bytes:
    """Create encrypted position metadata blob (for E2E testing)."""
    metadata = {
        "owner": owner,
        "asset": asset,
        "amount": str(amount),
        "debt": str(debt),
        "debtAsset": debt_asset,
        "protocol": protocol,
        "nonce": str(nonce),
    }
    plaintext = json.dumps(metadata).encode("utf-8")
    return ecies_encrypt(public_key, plaintext)
