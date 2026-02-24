"""E2E tests for hybrid on-chain/off-chain encrypted data storage (TODO-3).

Tests the dual-mode system:
- Mode 0 (default): Full encrypted blob emitted on-chain via EncryptedNoteData event.
- Mode 1 (hash-only): Only keccak256(blob) emitted on-chain via EncryptedNoteDataHash event.

Requires Anvil + deployed contracts. Uses impersonation for admin calls through TimelockController.
"""

from web3 import Web3

from fixtures.notes import (
    MOCK_PROOF,
    deposit_public_inputs,
    ecies_encrypt,
    generate_ecies_keypair,
    make_encrypted_position_data,
    random_commitment,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE, DEPLOYER
from helpers.contract_client import VaultClient


def _send_impersonated_tx(w3: Web3, impersonated: str, to: str, data: bytes, gas: int = 500_000) -> dict:
    """Send a transaction from an impersonated account (Anvil-only)."""
    balance = w3.eth.get_balance(impersonated)
    if balance < 10 * 10**18:
        w3.provider.make_request("anvil_setBalance", [impersonated, hex(100 * 10**18)])
    w3.provider.make_request("anvil_impersonateAccount", [impersonated])
    tx_hash = w3.eth.send_transaction({
        "from": impersonated,
        "to": to,
        "data": data,
        "gas": gas,
        "gasPrice": w3.eth.gas_price,
    })
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)
    w3.provider.make_request("anvil_stopImpersonatingAccount", [impersonated])
    return receipt


class TestDepositHashOnlyMode:
    """Set mode=1, deposit with encrypted data, verify EncryptedNoteDataHash event emitted."""

    def test_deposit_hash_only_mode(
        self,
        w3: Web3,
        vault: VaultClient,
        vault_owner: str,
        token_address: str,
    ):
        # 1. Switch to hash-only mode via impersonation
        set_mode_data = vault.contract.encode_abi("setEncryptedDataMode", [1])
        receipt = _send_impersonated_tx(w3, vault_owner, vault.address, set_mode_data)
        assert receipt["status"] == 1

        # Verify mode was set
        mode = vault.contract.functions.encryptedDataMode().call()
        assert mode == 1

        # 2. Generate encrypted data
        _, public_key = generate_ecies_keypair()
        encrypted_blob = make_encrypted_position_data(
            public_key=public_key,
            owner=ALICE.address,
            asset=token_address,
            amount=DEPOSIT_AMOUNT,
        )

        # 3. Deposit with encrypted data
        commitment = random_commitment(7001)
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

        # 4. Verify EncryptedNoteDataHash event was emitted (NOT EncryptedNoteData)
        hash_events = vault.get_events("EncryptedNoteDataHash", from_block=0)
        assert len(hash_events) >= 1
        last_event = hash_events[-1]
        assert last_event["args"]["commitment"] == commitment

        emitted_hash = last_event["args"]["dataHash"]
        expected_hash = Web3.keccak(encrypted_blob)
        assert emitted_hash == expected_hash

        # 5. Verify NO EncryptedNoteData event was emitted for this commitment
        full_events = vault.get_events("EncryptedNoteData", from_block=0)
        matching_full = [e for e in full_events if e["args"]["commitment"] == commitment]
        assert len(matching_full) == 0


class TestMixedModeEvents:
    """Deposit in mode 0, switch to mode 1, deposit again — both event types readable."""

    def test_mixed_mode_events(
        self,
        w3: Web3,
        vault: VaultClient,
        vault_owner: str,
        token_address: str,
    ):
        _, public_key = generate_ecies_keypair()

        # 1. Deposit in mode 0 (full on-chain)
        blob1 = make_encrypted_position_data(
            public_key=public_key, owner=ALICE.address, asset=token_address, amount=DEPOSIT_AMOUNT,
        )
        commitment1 = random_commitment(8001)
        pis = deposit_public_inputs()
        receipt1 = vault.deposit_with_encrypted_data(
            commitment=commitment1, amount=DEPOSIT_AMOUNT, asset=token_address,
            protocol_id=MORPHO_PROTOCOL_ID, proof=MOCK_PROOF, public_inputs=pis,
            encrypted_data=blob1, sender=ALICE.address, sender_key=ALICE.private_key,
        )
        assert receipt1["status"] == 1

        # 2. Switch to mode 1
        set_mode_data = vault.contract.encode_abi("setEncryptedDataMode", [1])
        _send_impersonated_tx(w3, vault_owner, vault.address, set_mode_data)

        # 3. Deposit in mode 1 (hash-only)
        blob2 = make_encrypted_position_data(
            public_key=public_key, owner=ALICE.address, asset=token_address, amount=DEPOSIT_AMOUNT,
        )
        commitment2 = random_commitment(8002)
        receipt2 = vault.deposit_with_encrypted_data(
            commitment=commitment2, amount=DEPOSIT_AMOUNT, asset=token_address,
            protocol_id=MORPHO_PROTOCOL_ID, proof=MOCK_PROOF, public_inputs=pis,
            encrypted_data=blob2, sender=ALICE.address, sender_key=ALICE.private_key,
        )
        assert receipt2["status"] == 1

        # 4. Verify: commitment1 has EncryptedNoteData, commitment2 has EncryptedNoteDataHash
        full_events = vault.get_events("EncryptedNoteData", from_block=0)
        full_commitments = [e["args"]["commitment"] for e in full_events]
        assert commitment1 in full_commitments

        hash_events = vault.get_events("EncryptedNoteDataHash", from_block=0)
        hash_commitments = [e["args"]["commitment"] for e in hash_events]
        assert commitment2 in hash_commitments


class TestHashVerification:
    """Verify keccak256(off-chain blob) == on-chain hash."""

    def test_hash_verification(
        self,
        w3: Web3,
        vault: VaultClient,
        vault_owner: str,
        token_address: str,
    ):
        # Switch to hash-only mode
        set_mode_data = vault.contract.encode_abi("setEncryptedDataMode", [1])
        _send_impersonated_tx(w3, vault_owner, vault.address, set_mode_data)

        # Create a known encrypted blob
        _, public_key = generate_ecies_keypair()
        encrypted_blob = make_encrypted_position_data(
            public_key=public_key,
            owner=ALICE.address,
            asset=token_address,
            amount=DEPOSIT_AMOUNT,
            debt=500,
            nonce=42,
        )

        # Deposit
        commitment = random_commitment(9001)
        pis = deposit_public_inputs()
        receipt = vault.deposit_with_encrypted_data(
            commitment=commitment, amount=DEPOSIT_AMOUNT, asset=token_address,
            protocol_id=MORPHO_PROTOCOL_ID, proof=MOCK_PROOF, public_inputs=pis,
            encrypted_data=encrypted_blob, sender=ALICE.address, sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1

        # Get emitted hash from event
        hash_events = vault.get_events("EncryptedNoteDataHash", from_block=0)
        matching = [e for e in hash_events if e["args"]["commitment"] == commitment]
        assert len(matching) == 1

        emitted_hash = matching[0]["args"]["dataHash"]

        # Verify keccak256(blob) == emitted hash
        computed_hash = Web3.keccak(encrypted_blob)
        assert emitted_hash == computed_hash

        # Verify the blob can still be used off-chain (hash is binding)
        assert len(encrypted_blob) > 60  # min ECIES blob size
