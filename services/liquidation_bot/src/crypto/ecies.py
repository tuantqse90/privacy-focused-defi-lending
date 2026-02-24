"""ECIES decryption for position metadata using secp256k1.

Encrypted blob format (produced by the TypeScript SDK ECIESEncryptor):
    ephemeral_pubkey (33 bytes, compressed) || iv (12 bytes) || ciphertext || tag (16 bytes)

The AES-256-GCM key is derived from ECDH shared secret via SHA-256.
"""

import hashlib
import json

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

import structlog

logger = structlog.get_logger()

# secp256k1 curve parameters
P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2F
A = 0
B = 7
N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141
Gx = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798
Gy = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8


def _modinv(a: int, m: int) -> int:
    """Modular inverse using extended Euclidean algorithm."""
    if a < 0:
        a = a % m
    g, x, _ = _extended_gcd(a, m)
    if g != 1:
        raise ValueError("No modular inverse")
    return x % m


def _extended_gcd(a: int, b: int) -> tuple[int, int, int]:
    if a == 0:
        return b, 0, 1
    g, x, y = _extended_gcd(b % a, a)
    return g, y - (b // a) * x, x


def _point_add(
    p1: tuple[int, int] | None, p2: tuple[int, int] | None
) -> tuple[int, int] | None:
    """Add two points on secp256k1."""
    if p1 is None:
        return p2
    if p2 is None:
        return p1
    x1, y1 = p1
    x2, y2 = p2
    if x1 == x2 and y1 != y2:
        return None
    if x1 == x2:
        lam = (3 * x1 * x1 + A) * _modinv(2 * y1, P) % P
    else:
        lam = (y2 - y1) * _modinv(x2 - x1, P) % P
    x3 = (lam * lam - x1 - x2) % P
    y3 = (lam * (x1 - x3) - y1) % P
    return (x3, y3)


def _scalar_mult(k: int, point: tuple[int, int]) -> tuple[int, int] | None:
    """Scalar multiplication on secp256k1."""
    result: tuple[int, int] | None = None
    addend: tuple[int, int] | None = point
    while k:
        if k & 1:
            result = _point_add(result, addend)
        addend = _point_add(addend, addend)
        k >>= 1
    return result


def _decompress_pubkey(compressed: bytes) -> tuple[int, int]:
    """Decompress a 33-byte compressed secp256k1 public key."""
    if len(compressed) != 33:
        raise ValueError(f"Expected 33-byte compressed key, got {len(compressed)}")
    prefix = compressed[0]
    x = int.from_bytes(compressed[1:], "big")
    y_sq = (pow(x, 3, P) + B) % P
    y = pow(y_sq, (P + 1) // 4, P)
    if y * y % P != y_sq:
        raise ValueError("Invalid point: not on curve")
    if (prefix == 0x02 and y % 2 != 0) or (prefix == 0x03 and y % 2 == 0):
        y = P - y
    return (x, y)


def _compress_point(point: tuple[int, int]) -> bytes:
    """Compress a point to 33 bytes."""
    x, y = point
    prefix = 0x02 if y % 2 == 0 else 0x03
    return bytes([prefix]) + x.to_bytes(32, "big")


class ECIESDecryptor:
    """Decrypts ECIES-encrypted position metadata.

    Uses secp256k1 ECDH + SHA-256 key derivation + AES-256-GCM.
    """

    def __init__(self, private_key_hex: str) -> None:
        """Initialize with a hex-encoded secp256k1 private key.

        Args:
            private_key_hex: Hex string (with or without 0x prefix) of the 32-byte
                             private key.
        """
        key_hex = private_key_hex.removeprefix("0x")
        self._private_key = int(key_hex, 16)
        # Derive public key
        pub_point = _scalar_mult(self._private_key, (Gx, Gy))
        if pub_point is None:
            raise ValueError("Invalid private key")
        self._public_key = _compress_point(pub_point)

    @property
    def public_key(self) -> bytes:
        """The compressed public key (33 bytes)."""
        return self._public_key

    def decrypt(self, encrypted_blob: bytes) -> bytes:
        """Decrypt an ECIES-encrypted blob.

        Args:
            encrypted_blob: ephemeral_pubkey(33) || iv(12) || ciphertext || tag(16)

        Returns:
            The decrypted plaintext bytes.
        """
        if len(encrypted_blob) < 33 + 12 + 16:
            raise ValueError(
                f"Encrypted blob too short: {len(encrypted_blob)} bytes"
            )

        ephemeral_pubkey_bytes = encrypted_blob[:33]
        iv = encrypted_blob[33:45]
        ciphertext_and_tag = encrypted_blob[45:]

        # ECDH: shared_point = private_key * ephemeral_pubkey
        ephemeral_point = _decompress_pubkey(ephemeral_pubkey_bytes)
        shared_point = _scalar_mult(self._private_key, ephemeral_point)
        if shared_point is None:
            raise ValueError("ECDH failed: point at infinity")

        # Derive AES key from shared secret x-coordinate
        shared_x = shared_point[0].to_bytes(32, "big")
        aes_key = hashlib.sha256(shared_x).digest()

        # Decrypt with AES-256-GCM
        aesgcm = AESGCM(aes_key)
        plaintext = aesgcm.decrypt(iv, ciphertext_and_tag, None)
        return plaintext

    def decrypt_position(self, encrypted_blob: bytes) -> dict:
        """Decrypt and parse position metadata JSON.

        Returns:
            Dict with keys: owner, asset, amount, debt, debt_asset, protocol, nonce
        """
        plaintext = self.decrypt(encrypted_blob)
        return json.loads(plaintext.decode("utf-8"))

    def derive_circuit_key(self) -> bytes:
        """Derive the liquidation_key for the ZK circuit.

        Returns keccak256(private_key_bytes)[0:31] to fit in a BN254 scalar field
        element.
        """
        from web3 import Web3

        pk_bytes = self._private_key.to_bytes(32, "big")
        full_hash = Web3.keccak(pk_bytes)
        # Truncate to 31 bytes for BN254 field
        return bytes(full_hash[:31])


def encrypt_for_testing(public_key: bytes, plaintext: bytes) -> bytes:
    """Encrypt data using ECIES (for testing purposes).

    This mirrors the TypeScript SDK's ECIESEncryptor.encrypt().

    Args:
        public_key: Compressed secp256k1 public key (33 bytes).
        plaintext: Data to encrypt.

    Returns:
        ephemeral_pubkey(33) || iv(12) || ciphertext || tag(16)
    """
    import os

    # Generate ephemeral keypair
    ephemeral_private = int.from_bytes(os.urandom(32), "big") % N
    if ephemeral_private == 0:
        ephemeral_private = 1
    ephemeral_pub_point = _scalar_mult(ephemeral_private, (Gx, Gy))
    if ephemeral_pub_point is None:
        raise ValueError("Failed to generate ephemeral key")
    ephemeral_pub_compressed = _compress_point(ephemeral_pub_point)

    # ECDH: shared_point = ephemeral_private * recipient_pubkey
    recipient_point = _decompress_pubkey(public_key)
    shared_point = _scalar_mult(ephemeral_private, recipient_point)
    if shared_point is None:
        raise ValueError("ECDH failed")

    # Derive AES key
    shared_x = shared_point[0].to_bytes(32, "big")
    aes_key = hashlib.sha256(shared_x).digest()

    # Encrypt with AES-256-GCM
    iv = os.urandom(12)
    aesgcm = AESGCM(aes_key)
    ciphertext_and_tag = aesgcm.encrypt(iv, plaintext, None)

    return ephemeral_pub_compressed + iv + ciphertext_and_tag
