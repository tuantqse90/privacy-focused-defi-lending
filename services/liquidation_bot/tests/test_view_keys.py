"""Tests for view key cryptographic primitives."""

import json
import pytest
from cryptography.exceptions import InvalidTag

from src.crypto.view_keys import (
    derive_master_key,
    derive_view_key_set,
    derive_scoped_view_key,
    encrypt_note_data,
    decrypt_note_data,
    encrypt_position_metadata,
    decrypt_position_metadata,
)

# Deterministic seed for reproducible tests
TEST_SEED = bytes(range(32))
# Fake commitment (32 bytes)
TEST_COMMITMENT = bytes([0xAB + i for i in range(32)])


class TestKeyDerivation:
    """Test HKDF-SHA256 key derivation hierarchy."""

    def test_derive_master_key_deterministic(self) -> None:
        mk1 = derive_master_key(TEST_SEED)
        mk2 = derive_master_key(TEST_SEED)
        assert mk1 == mk2
        assert len(mk1) == 32

    def test_derive_master_key_different_seeds(self) -> None:
        mk1 = derive_master_key(TEST_SEED)
        mk2 = derive_master_key(b"\xff" * 32)
        assert mk1 != mk2

    def test_derive_view_key_set(self) -> None:
        key_set = derive_view_key_set(TEST_SEED)
        assert len(key_set.master_key) == 32
        assert len(key_set.full_view_key.private_key_bytes) == 32
        assert len(key_set.full_view_key.public_key_bytes) == 32
        assert len(key_set.incoming_view_key.private_key_bytes) == 32
        assert len(key_set.incoming_view_key.public_key_bytes) == 32
        assert len(key_set.derive_key) == 32

    def test_full_and_incoming_keys_differ(self) -> None:
        key_set = derive_view_key_set(TEST_SEED)
        assert (
            key_set.full_view_key.public_key_bytes
            != key_set.incoming_view_key.public_key_bytes
        )

    def test_derive_scoped_key(self) -> None:
        key_set = derive_view_key_set(TEST_SEED)
        scoped = derive_scoped_view_key(
            key_set.derive_key,
            start=1700000000,
            end=1800000000,
            asset="0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        )
        assert len(scoped.public_key_bytes) == 32
        assert len(scoped.private_key_bytes) == 32

    def test_scoped_keys_deterministic(self) -> None:
        key_set = derive_view_key_set(TEST_SEED)
        s1 = derive_scoped_view_key(
            key_set.derive_key, 1700000000, 1800000000, "0xaaaa"
        )
        s2 = derive_scoped_view_key(
            key_set.derive_key, 1700000000, 1800000000, "0xaaaa"
        )
        assert s1.private_key_bytes == s2.private_key_bytes

    def test_different_scopes_yield_different_keys(self) -> None:
        key_set = derive_view_key_set(TEST_SEED)
        s1 = derive_scoped_view_key(
            key_set.derive_key, 1700000000, 1800000000, "0xaaaa"
        )
        s2 = derive_scoped_view_key(
            key_set.derive_key, 1700000000, 1900000000, "0xaaaa"
        )
        assert s1.public_key_bytes != s2.public_key_bytes


class TestNoteEncryption:
    """Test ChaCha20-Poly1305 note encryption/decryption."""

    def test_encrypt_decrypt_roundtrip(self) -> None:
        key_set = derive_view_key_set(TEST_SEED)
        plaintext = b"hello, auditor!"
        ciphertext = encrypt_note_data(
            key_set.full_view_key.private_key_bytes,
            TEST_COMMITMENT,
            plaintext,
        )
        assert len(ciphertext) == len(plaintext) + 16  # +16 tag
        decrypted = decrypt_note_data(
            key_set.full_view_key.private_key_bytes,
            TEST_COMMITMENT,
            ciphertext,
        )
        assert decrypted == plaintext

    def test_wrong_key_fails(self) -> None:
        ks1 = derive_view_key_set(TEST_SEED)
        ks2 = derive_view_key_set(b"\xff" * 32)
        ciphertext = encrypt_note_data(
            ks1.full_view_key.private_key_bytes,
            TEST_COMMITMENT,
            b"secret",
        )
        with pytest.raises(InvalidTag):
            decrypt_note_data(
                ks2.full_view_key.private_key_bytes,
                TEST_COMMITMENT,
                ciphertext,
            )

    def test_wrong_commitment_fails(self) -> None:
        key_set = derive_view_key_set(TEST_SEED)
        ciphertext = encrypt_note_data(
            key_set.full_view_key.private_key_bytes,
            TEST_COMMITMENT,
            b"secret",
        )
        with pytest.raises(InvalidTag):
            decrypt_note_data(
                key_set.full_view_key.private_key_bytes,
                b"\x00" * 32,
                ciphertext,
            )

    def test_metadata_encrypt_decrypt(self) -> None:
        key_set = derive_view_key_set(TEST_SEED)
        metadata = {
            "owner": "0x1234",
            "asset": "0xaaaa",
            "amount": "1000000000000000000",
            "debt": "0",
            "protocol": 0,
            "nonce": "42",
        }
        ciphertext = encrypt_position_metadata(
            key_set.full_view_key.private_key_bytes,
            TEST_COMMITMENT,
            metadata,
        )
        decrypted = decrypt_position_metadata(
            key_set.full_view_key.private_key_bytes,
            TEST_COMMITMENT,
            ciphertext,
        )
        assert decrypted == metadata

    def test_different_commitments_different_ciphertext(self) -> None:
        key_set = derive_view_key_set(TEST_SEED)
        plaintext = b"same data"
        ct1 = encrypt_note_data(
            key_set.full_view_key.private_key_bytes,
            b"\x01" * 32,
            plaintext,
        )
        ct2 = encrypt_note_data(
            key_set.full_view_key.private_key_bytes,
            b"\x02" * 32,
            plaintext,
        )
        assert ct1 != ct2
