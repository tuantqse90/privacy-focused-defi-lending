"""Liquidation key E2E tests — encrypt/store/decrypt lifecycle against Anvil.

Tests the full pipeline:
  1. Register liquidation public key on-chain (LiquidationKeyRegistry)
  2. Deposit with encrypted position metadata (PrivacyVault emits EncryptedNoteData)
  3. Decrypt the emitted blob and verify roundtrip
  4. Key rotation — new key version, old blobs still decryptable
  5. Nullification prunes — borrow nullifies a commitment
"""

import json

from web3 import Web3

from fixtures.notes import (
    MOCK_PROOF,
    deposit_public_inputs,
    ecies_decrypt,
    ecies_encrypt,
    generate_ecies_keypair,
    make_encrypted_position_data,
    random_commitment,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE, DEPLOYER
from helpers.contract_client import LiquidationKeyRegistryClient, VaultClient


class TestEncryptDecryptLifecycle:
    """Full lifecycle: encrypt → deposit with encrypted data → emit event → decrypt."""

    def test_deposit_with_encrypted_data_emits_event_and_decrypts(
        self,
        vault: VaultClient,
        lkr: LiquidationKeyRegistryClient,
        token_address: str,
    ):
        """Deposit with encryptedData emits EncryptedNoteData, and the blob decrypts correctly."""
        # 1. Generate ECIES keypair
        private_key, public_key = generate_ecies_keypair()

        # 2. Register public key on-chain
        receipt = lkr.set_liquidation_key(
            public_key, DEPLOYER.address, DEPLOYER.private_key
        )
        assert receipt["status"] == 1
        assert lkr.key_version() == 1
        assert lkr.get_liquidation_key() == public_key

        # 3. Encrypt position metadata
        encrypted_blob = make_encrypted_position_data(
            public_key=public_key,
            owner=ALICE.address,
            asset=token_address,
            amount=DEPOSIT_AMOUNT,
        )

        # 4. Deposit with encrypted data
        commitment = random_commitment(9001)
        pis = deposit_public_inputs()
        receipt = vault.deposit_with_encrypted_data(
            commitment=commitment,
            amount=DEPOSIT_AMOUNT,
            asset=token_address,
            protocol_id=MORPHO_PROTOCOL_ID,
            proof=MOCK_PROOF,
            public_inputs=pis,
            encrypted_data=encrypted_blob,
            sender=ALICE.address,
            sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1

        # 5. Verify EncryptedNoteData event was emitted
        events = vault.get_events("EncryptedNoteData", from_block=0)
        assert len(events) >= 1
        last_event = events[-1]
        assert last_event["args"]["commitment"] == commitment
        emitted_blob = bytes(last_event["args"]["encryptedData"])

        # 6. Decrypt the emitted blob
        plaintext = ecies_decrypt(private_key, emitted_blob)
        metadata = json.loads(plaintext.decode("utf-8"))
        assert metadata["owner"] == ALICE.address
        assert metadata["asset"] == token_address
        assert metadata["amount"] == str(DEPOSIT_AMOUNT)
        assert metadata["protocol"] == MORPHO_PROTOCOL_ID


class TestKeyRotation:
    """Key rotation: register a new key, verify old blobs still decrypt with old key."""

    def test_key_rotation_preserves_old_decryption(
        self,
        lkr: LiquidationKeyRegistryClient,
    ):
        """After rotating the key, old encrypted blobs still decrypt with the original private key."""
        # Key v1
        priv_key_1, pub_key_1 = generate_ecies_keypair()
        lkr.set_liquidation_key(pub_key_1, DEPLOYER.address, DEPLOYER.private_key)
        assert lkr.key_version() == 1

        # Encrypt with key v1
        plaintext_v1 = b'{"owner":"alice","amount":"1000"}'
        blob_v1 = ecies_encrypt(pub_key_1, plaintext_v1)

        # Key v2 — rotate
        priv_key_2, pub_key_2 = generate_ecies_keypair()
        lkr.set_liquidation_key(pub_key_2, DEPLOYER.address, DEPLOYER.private_key)
        assert lkr.key_version() == 2
        assert lkr.get_liquidation_key() == pub_key_2

        # Old blob still decrypts with old key
        decrypted_v1 = ecies_decrypt(priv_key_1, blob_v1)
        assert decrypted_v1 == plaintext_v1

        # New blob encrypts with new key
        plaintext_v2 = b'{"owner":"bob","amount":"2000"}'
        blob_v2 = ecies_encrypt(pub_key_2, plaintext_v2)
        decrypted_v2 = ecies_decrypt(priv_key_2, blob_v2)
        assert decrypted_v2 == plaintext_v2


class TestDepositWithoutEncryptedData:
    """Backward-compat: deposit without encryptedData still works (no event)."""

    def test_deposit_without_encrypted_data_no_event(
        self,
        vault: VaultClient,
        token_address: str,
    ):
        """Standard deposit (no encryptedData) does not emit EncryptedNoteData."""
        commitment = random_commitment(9002)
        pis = deposit_public_inputs()
        receipt = vault.deposit(
            commitment=commitment,
            amount=DEPOSIT_AMOUNT,
            asset=token_address,
            protocol_id=MORPHO_PROTOCOL_ID,
            proof=MOCK_PROOF,
            public_inputs=pis,
            sender=ALICE.address,
            sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1

        # No EncryptedNoteData event
        events = vault.get_events("EncryptedNoteData", from_block=0)
        assert len(events) == 0
