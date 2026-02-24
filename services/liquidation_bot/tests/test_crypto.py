"""Tests for ECIES crypto, position discovery, prover key, config, and Shamir stub."""

import json
import os
from unittest.mock import AsyncMock, MagicMock

import pytest

from src.crypto.ecies import ECIESDecryptor, encrypt_for_testing
from src.crypto.shamir import ShamirThresholdDecryptor
from src.models import PositionData
from src.monitor import PositionMonitor
from src.prover import LiquidationProver
from src.services.position_discovery import PositionDiscoveryService

# A deterministic test private key (32 bytes hex, NOT a real key)
TEST_PRIVATE_KEY_HEX = (
    "0x4c0883a69102937d6231471b5dbb6204fe512961708279f1a6b8d7e6e0e1b2a3"
)


@pytest.fixture
def decryptor() -> ECIESDecryptor:
    return ECIESDecryptor(TEST_PRIVATE_KEY_HEX)


# ---------- ECIES Crypto Tests ----------


def test_ecies_encrypt_decrypt_roundtrip(decryptor):
    """Encrypt with public key, decrypt with private key — roundtrip."""
    plaintext = b"hello privacy world"
    encrypted = encrypt_for_testing(decryptor.public_key, plaintext)
    decrypted = decryptor.decrypt(encrypted)
    assert decrypted == plaintext


def test_ecies_decrypt_invalid_blob_too_short(decryptor):
    """Blob shorter than header (33+12+16=61 bytes) should raise ValueError."""
    with pytest.raises(ValueError, match="too short"):
        decryptor.decrypt(b"\x00" * 30)


def test_ecies_decrypt_invalid_key():
    """Decrypting with the wrong private key should fail AES-GCM authentication."""
    correct = ECIESDecryptor(TEST_PRIVATE_KEY_HEX)
    wrong = ECIESDecryptor(
        "0x1111111111111111111111111111111111111111111111111111111111111111"
    )
    plaintext = b"secret data"
    encrypted = encrypt_for_testing(correct.public_key, plaintext)
    with pytest.raises(Exception):
        # AES-GCM tag verification will fail
        wrong.decrypt(encrypted)


def test_ecies_decrypt_position_json(decryptor):
    """Encrypt JSON position metadata, decrypt and parse."""
    position_meta = {
        "owner": "0xabc",
        "asset": "0x" + "cc" * 20,
        "amount": "1000000000000000000",
        "debt": "500000000000000000",
        "debtAsset": "0x" + "dd" * 20,
        "protocol": 1,
        "nonce": 42,
    }
    plaintext = json.dumps(position_meta).encode("utf-8")
    encrypted = encrypt_for_testing(decryptor.public_key, plaintext)
    result = decryptor.decrypt_position(encrypted)
    assert result["owner"] == "0xabc"
    assert result["protocol"] == 1
    assert result["nonce"] == 42
    assert result["amount"] == "1000000000000000000"


def test_ecies_derive_circuit_key(decryptor):
    """Circuit key should be 31 bytes and deterministic."""
    key1 = decryptor.derive_circuit_key()
    key2 = decryptor.derive_circuit_key()
    assert len(key1) == 31
    assert key1 == key2


def test_ecies_public_key_derivation(decryptor):
    """Public key should be 33 bytes, compressed secp256k1 format."""
    pubkey = decryptor.public_key
    assert len(pubkey) == 33
    assert pubkey[0] in (0x02, 0x03)


# ---------- Position Discovery Tests ----------


@pytest.fixture
def mock_monitor():
    price_service = MagicMock()
    return PositionMonitor(price_service=price_service)


@pytest.fixture
def mock_indexer_client():
    client = AsyncMock()
    return client


@pytest.fixture
def discovery_service(decryptor, mock_indexer_client, mock_monitor):
    return PositionDiscoveryService(
        decryptor=decryptor,
        indexer_client=mock_indexer_client,
        monitor=mock_monitor,
    )


async def test_position_discovery_discover(
    decryptor, discovery_service, mock_indexer_client, mock_monitor
):
    """Mock indexer returns encrypted notes, verify positions added to monitor."""
    position_meta = {
        "owner": "0xabc",
        "asset": "0x" + "cc" * 20,
        "amount": "1000000000000000000",
        "debt": "500000000000000000",
        "debtAsset": "0x" + "dd" * 20,
        "protocol": 1,
        "leafIndex": 7,
    }
    plaintext = json.dumps(position_meta).encode("utf-8")
    encrypted = encrypt_for_testing(decryptor.public_key, plaintext)
    encrypted_hex = "0x" + encrypted.hex()

    mock_indexer_client.get_encrypted_notes.return_value = [
        {
            "commitment": "0x" + "aa" * 32,
            "encryptedData": encrypted_hex,
            "keyVersion": 1,
            "blockNumber": 100,
            "txHash": "0x" + "ff" * 32,
            "isNullified": False,
        }
    ]

    count = await discovery_service.discover()
    assert count == 1
    assert len(mock_monitor.positions) == 1
    pos = mock_monitor.positions["0x" + "aa" * 32]
    assert pos.collateral_amount == 1000000000000000000
    assert pos.protocol_id == 1
    assert pos.leaf_index == 7


async def test_position_discovery_skip_known(
    decryptor, discovery_service, mock_indexer_client, mock_monitor
):
    """Don't re-add already-known commitments."""
    position_meta = {
        "owner": "0xabc",
        "asset": "0x" + "cc" * 20,
        "amount": "1000000000000000000",
        "protocol": 1,
    }
    plaintext = json.dumps(position_meta).encode("utf-8")
    encrypted = encrypt_for_testing(decryptor.public_key, plaintext)
    encrypted_hex = "0x" + encrypted.hex()

    note = {
        "commitment": "0x" + "bb" * 32,
        "encryptedData": encrypted_hex,
        "keyVersion": 1,
        "blockNumber": 50,
        "txHash": "0x" + "ee" * 32,
        "isNullified": False,
    }
    mock_indexer_client.get_encrypted_notes.return_value = [note]

    # First call discovers it
    count1 = await discovery_service.discover()
    assert count1 == 1

    # Second call should skip it
    count2 = await discovery_service.discover()
    assert count2 == 0
    assert len(mock_monitor.positions) == 1


async def test_position_discovery_prune_nullified(
    decryptor, discovery_service, mock_indexer_client, mock_monitor
):
    """Nullified positions removed from monitor."""
    # Pre-populate a known commitment
    commitment = "0x" + "cc" * 32
    discovery_service._known_commitments.add(commitment)
    mock_monitor.add_position(
        PositionData(
            commitment=commitment,
            leaf_index=0,
            collateral_amount=10**18,
            debt_amount=5 * 10**17,
            collateral_asset="0x" + "cc" * 20,
            debt_asset="0x" + "dd" * 20,
            protocol_id=1,
        )
    )
    assert len(mock_monitor.positions) == 1

    # Mark as nullified
    mock_indexer_client.is_nullified.return_value = True

    pruned = await discovery_service.prune_nullified()
    assert pruned == 1
    assert len(mock_monitor.positions) == 0
    assert commitment not in discovery_service._known_commitments


# ---------- Prover Key Test ----------


def test_prover_accepts_liquidation_key():
    """LiquidationProver constructor accepts key and stores it."""
    key = b"\x01" * 31
    prover = LiquidationProver(liquidation_key=key)
    assert prover.liquidation_key == key
    assert len(prover.liquidation_key) == 31

    # Default is empty
    prover_no_key = LiquidationProver()
    assert prover_no_key.liquidation_key == b""


# ---------- Config Test ----------


def test_config_new_fields(monkeypatch):
    """Verify new config fields load from environment variables."""
    monkeypatch.setenv(
        "LIQUIDATION_LIQUIDATION_PRIVATE_KEY", "0xdeadbeef" + "00" * 28
    )
    monkeypatch.setenv("LIQUIDATION_AUTO_DISCOVER_POSITIONS", "false")
    monkeypatch.setenv("LIQUIDATION_DISCOVERY_POLL_INTERVAL", "30.0")

    # Re-import to pick up env
    from src.config import Settings

    s = Settings()
    assert s.liquidation_private_key == "0xdeadbeef" + "00" * 28
    assert s.auto_discover_positions is False
    assert s.discovery_poll_interval == 30.0


# ---------- Shamir Stub Test ----------


def test_shamir_stub_raises():
    """ShamirThresholdDecryptor.reconstruct_key raises NotImplementedError."""
    shamir = ShamirThresholdDecryptor(threshold=2, total_shares=3)
    assert shamir.threshold == 2
    assert shamir.total_shares == 3
    with pytest.raises(NotImplementedError, match="Phase B"):
        shamir.reconstruct_key([b"\x00"] * 2)
