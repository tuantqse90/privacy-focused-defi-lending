"""
View Key cryptographic primitives for selective disclosure (Python implementation).

Key hierarchy (HKDF-SHA256):
    msk = HKDF(seed, "zk-privacy-middleware/master/v1")
      ├─ fullViewKey     = HKDF(msk, "view-full/v1")     → Ed25519 keypair
      ├─ incomingViewKey = HKDF(msk, "view-incoming/v1")  → Ed25519 keypair
      └─ vkdk = HKDF(msk, "view-derive/v1")
           └─ scopedViewKey = HKDF(vkdk, "scoped/{start}/{end}/{asset}") → Ed25519 keypair

Note encryption: ChaCha20-Poly1305
    key   = HKDF(viewKeyPrivate, "note-encryption/v1")
    nonce = commitment[0:12]
    AAD   = commitment (full 32 bytes)

Uses the `cryptography` package (already a dependency of the liquidation bot).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any

from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)
from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from cryptography.hazmat.primitives import hashes

# ──────────────────────────────────────────────────────────────────────────
# Constants
# ──────────────────────────────────────────────────────────────────────────

MASTER_INFO = b"zk-privacy-middleware/master/v1"
FULL_VIEW_INFO = b"view-full/v1"
INCOMING_VIEW_INFO = b"view-incoming/v1"
DERIVE_INFO = b"view-derive/v1"
NOTE_ENCRYPTION_INFO = b"note-encryption/v1"
HKDF_SALT = b"\x00" * 32  # Zero salt per HKDF spec


# ──────────────────────────────────────────────────────────────────────────
# Types
# ──────────────────────────────────────────────────────────────────────────


@dataclass
class ViewKeyPair:
    """An Ed25519 keypair derived from the view key hierarchy."""

    private_key_bytes: bytes  # 32-byte seed
    public_key_bytes: bytes  # 32-byte compressed public key
    private_key: Ed25519PrivateKey
    public_key: Ed25519PublicKey


@dataclass
class ViewKeySet:
    """The full set of view keys derived from a master seed."""

    master_key: bytes
    full_view_key: ViewKeyPair
    incoming_view_key: ViewKeyPair
    derive_key: bytes


# ──────────────────────────────────────────────────────────────────────────
# HKDF Key Derivation
# ──────────────────────────────────────────────────────────────────────────


def _hkdf_derive(ikm: bytes, info: bytes, length: int = 32) -> bytes:
    """Derive a key using HKDF-SHA256."""
    return HKDF(
        algorithm=hashes.SHA256(),
        length=length,
        salt=HKDF_SALT,
        info=info,
    ).derive(ikm)


def _derive_ed25519_keypair(ikm: bytes, info: bytes) -> ViewKeyPair:
    """Derive an Ed25519 keypair from HKDF output."""
    private_key_bytes = _hkdf_derive(ikm, info, 32)
    private_key = Ed25519PrivateKey.from_private_bytes(private_key_bytes)
    public_key = private_key.public_key()
    public_key_bytes = public_key.public_bytes_raw()
    return ViewKeyPair(
        private_key_bytes=private_key_bytes,
        public_key_bytes=public_key_bytes,
        private_key=private_key,
        public_key=public_key,
    )


# ──────────────────────────────────────────────────────────────────────────
# Key Derivation
# ──────────────────────────────────────────────────────────────────────────


def derive_master_key(seed: bytes) -> bytes:
    """Derive the master secret key from a seed using HKDF-SHA256."""
    return _hkdf_derive(seed, MASTER_INFO, 32)


def derive_view_key_set(seed: bytes) -> ViewKeySet:
    """
    Derive the full view key set from a 32-byte seed.

    Returns a ViewKeySet with:
    - master_key: 32-byte master secret
    - full_view_key: Ed25519 keypair for full position view
    - incoming_view_key: Ed25519 keypair for incoming deposits
    - derive_key: 32-byte key for deriving scoped keys
    """
    master_key = derive_master_key(seed)
    full_view_key = _derive_ed25519_keypair(master_key, FULL_VIEW_INFO)
    incoming_view_key = _derive_ed25519_keypair(master_key, INCOMING_VIEW_INFO)
    derive_key = _hkdf_derive(master_key, DERIVE_INFO, 32)
    return ViewKeySet(
        master_key=master_key,
        full_view_key=full_view_key,
        incoming_view_key=incoming_view_key,
        derive_key=derive_key,
    )


def derive_scoped_view_key(
    derive_key: bytes, start: int, end: int, asset: str
) -> ViewKeyPair:
    """Derive a scoped (time-bounded, asset-specific) view key."""
    info = f"scoped/{start}/{end}/{asset.lower()}".encode()
    return _derive_ed25519_keypair(derive_key, info)


# ──────────────────────────────────────────────────────────────────────────
# Note Encryption / Decryption (ChaCha20-Poly1305)
# ──────────────────────────────────────────────────────────────────────────


def _derive_encryption_key(view_key_private: bytes) -> bytes:
    """Derive the ChaCha20-Poly1305 encryption key from a view key."""
    return _hkdf_derive(view_key_private, NOTE_ENCRYPTION_INFO, 32)


def encrypt_note_data(
    view_key_private: bytes,
    commitment: bytes,
    plaintext: bytes,
) -> bytes:
    """
    Encrypt note data for view key disclosure.

    Args:
        view_key_private: 32-byte view key private key.
        commitment: 32-byte note commitment (nonce source + AAD).
        plaintext: Data to encrypt (e.g., JSON-encoded position metadata).

    Returns:
        Ciphertext with 16-byte Poly1305 tag appended.
    """
    key = _derive_encryption_key(view_key_private)
    nonce = commitment[:12]
    cipher = ChaCha20Poly1305(key)
    return cipher.encrypt(nonce, plaintext, commitment)


def decrypt_note_data(
    view_key_private: bytes,
    commitment: bytes,
    ciphertext: bytes,
) -> bytes:
    """
    Decrypt note data using a view key.

    Args:
        view_key_private: 32-byte view key private key.
        commitment: 32-byte note commitment (nonce source + AAD).
        ciphertext: Encrypted data (ciphertext + 16-byte Poly1305 tag).

    Returns:
        Decrypted plaintext.

    Raises:
        cryptography.exceptions.InvalidTag: If authentication fails.
    """
    key = _derive_encryption_key(view_key_private)
    nonce = commitment[:12]
    cipher = ChaCha20Poly1305(key)
    return cipher.decrypt(nonce, ciphertext, commitment)


def encrypt_position_metadata(
    view_key_private: bytes,
    commitment: bytes,
    metadata: dict[str, Any],
) -> bytes:
    """Encrypt position metadata as JSON."""
    plaintext = json.dumps(metadata).encode("utf-8")
    return encrypt_note_data(view_key_private, commitment, plaintext)


def decrypt_position_metadata(
    view_key_private: bytes,
    commitment: bytes,
    ciphertext: bytes,
) -> dict[str, Any]:
    """Decrypt position metadata JSON."""
    plaintext = decrypt_note_data(view_key_private, commitment, ciphertext)
    return json.loads(plaintext.decode("utf-8"))
