"""Event privacy tests — verify that on-chain events do not leak private data.

These tests inspect the actual event logs emitted by PrivacyVault to ensure
that sensitive information (amounts, sender addresses, collateral details)
is NOT included in indexed or unindexed event parameters.
"""

from fixtures.notes import (
    MOCK_PROOF,
    borrow_public_inputs,
    deposit_public_inputs,
    random_commitment,
    random_nullifier,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE
from helpers.contract_client import ERC20Client, PMClient, VaultClient


class TestDepositEventPrivacy:
    def test_deposit_event_no_amount_or_sender(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Deposit event should contain commitment + asset + protocolId, NOT amount or sender."""
        commitment = random_commitment(1000)
        pis = deposit_public_inputs()

        vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )

        events = vault.get_events("Deposit", from_block=0)
        assert len(events) >= 1
        event = events[-1]

        # Deposit event has: commitment (indexed), asset (indexed), protocolId
        # It should NOT have amount or sender as event parameters
        args = event["args"]
        assert "commitment" in args
        assert "asset" in args
        assert "protocolId" in args

        # Verify there's no amount field in the event args
        for key in args:
            assert key in ("commitment", "asset", "protocolId"), (
                f"Unexpected field '{key}' in Deposit event — potential privacy leak"
            )


class TestBorrowEventPrivacy:
    def test_borrow_event_no_collateral_or_amount(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Borrow event should contain nullifier + newCommitment + protocolId only."""
        commitment = random_commitment(1010)
        pis = deposit_public_inputs()
        vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )

        root = pm.get_root()
        nullifier = random_nullifier(1010)
        new_c = random_commitment(1011)
        borrow_pis = borrow_public_inputs(
            root, nullifier, new_c, DEPOSIT_AMOUNT // 4, ALICE.address,
        )
        vault.borrow(MOCK_PROOF, borrow_pis, ALICE.address, ALICE.private_key)

        events = vault.get_events("Borrow", from_block=0)
        assert len(events) >= 1
        event = events[-1]
        args = event["args"]

        # Borrow event only has: nullifier, newCommitment, protocolId
        assert "nullifier" in args
        assert "newCommitment" in args
        assert "protocolId" in args

        for key in args:
            assert key in ("nullifier", "newCommitment", "protocolId"), (
                f"Unexpected field '{key}' in Borrow event — potential privacy leak"
            )


class TestFullScanNoPrivateFields:
    def test_full_event_scan_no_private_fields(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Scanning all vault events should not reveal any private position data."""
        # Perform a full lifecycle
        commitment = random_commitment(1020)
        pis = deposit_public_inputs()
        vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )

        root = pm.get_root()
        nul = random_nullifier(1020)
        new_c = random_commitment(1021)
        vault.borrow(
            MOCK_PROOF,
            borrow_public_inputs(root, nul, new_c, DEPOSIT_AMOUNT // 4, ALICE.address),
            ALICE.address, ALICE.private_key,
        )

        # Collect all events from PrivacyVault
        private_field_names = {
            "amount", "sender", "borrower", "collateral", "debt",
            "balance", "healthFactor", "secret", "nonce",
        }

        event_types = ["Deposit", "Borrow", "NoteCreated", "NoteNullified"]
        for event_type in event_types:
            events = vault.get_events(event_type, from_block=0)
            for event in events:
                for key in event["args"]:
                    assert key.lower() not in private_field_names, (
                        f"Event {event_type} contains private field '{key}'"
                    )
