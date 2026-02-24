"""E2E tests for ViewKeyRegistry — deploy, register, revoke, delegate, query."""

import pytest
from web3 import Web3

from fixtures.wallets import ALICE, BOB, CHARLIE
from helpers.contract_client import ViewKeyRegistryClient

# 32-byte test view key public keys
VIEW_KEY_1 = b"\x01" * 32
VIEW_KEY_2 = b"\x02" * 32
COMMITMENT_1 = b"\xab" * 32
COMMITMENT_2 = b"\xcd" * 32
ZERO_BYTES32 = b"\x00" * 32
SCOPE_HASH = b"\xee" * 32


class TestViewKeyRegistryDeployment:
    """Verify ViewKeyRegistry was deployed by forge script."""

    def test_registry_deployed(
        self, vkr: ViewKeyRegistryClient
    ) -> None:
        """Registry contract exists and responds to calls."""
        count = vkr.get_view_key_count(ALICE.address)
        assert count == 0


class TestDepositorRegistration:
    """Test registerDepositor functionality."""

    def test_register_depositor(
        self, vkr: ViewKeyRegistryClient, anvil_snapshot: None
    ) -> None:
        receipt = vkr.register_depositor(
            COMMITMENT_1, ALICE.address, ALICE.private_key
        )
        assert receipt["status"] == 1
        depositor = vkr.note_depositor(COMMITMENT_1)
        assert depositor.lower() == ALICE.address.lower()

    def test_depositor_cannot_double_register(
        self, vkr: ViewKeyRegistryClient, anvil_snapshot: None
    ) -> None:
        vkr.register_depositor(COMMITMENT_1, ALICE.address, ALICE.private_key)
        # Second registration for same commitment should revert
        receipt = vkr.register_depositor(
            COMMITMENT_1, BOB.address, BOB.private_key
        )
        assert receipt["status"] == 0


class TestViewKeyRegistration:
    """Test registerViewKey and getViewKeys."""

    def test_register_full_view_key(
        self, vkr: ViewKeyRegistryClient, anvil_snapshot: None
    ) -> None:
        receipt = vkr.register_view_key(
            VIEW_KEY_1,
            key_type=0,  # FULL
            valid_from=0,
            valid_until=0,
            scope_hash=ZERO_BYTES32,
            sender=ALICE.address,
            sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1
        assert vkr.get_view_key_count(ALICE.address) == 1

        keys = vkr.get_view_keys(ALICE.address)
        assert len(keys) == 1
        assert keys[0][5] is True  # active

    def test_register_scoped_view_key(
        self, vkr: ViewKeyRegistryClient, anvil_snapshot: None
    ) -> None:
        receipt = vkr.register_view_key(
            VIEW_KEY_1,
            key_type=1,  # SCOPED
            valid_from=1700000000,
            valid_until=1800000000,
            scope_hash=SCOPE_HASH,
            sender=ALICE.address,
            sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1

        keys = vkr.get_view_keys(ALICE.address)
        assert keys[0][1] == 1  # keyType = SCOPED
        assert keys[0][2] == 1700000000  # validFrom
        assert keys[0][3] == 1800000000  # validUntil


class TestViewKeyRevocation:
    """Test revokeViewKey and getActiveViewKeys."""

    def test_revoke_view_key(
        self, vkr: ViewKeyRegistryClient, anvil_snapshot: None
    ) -> None:
        # Register two keys
        vkr.register_view_key(
            VIEW_KEY_1, 0, 0, 0, ZERO_BYTES32,
            ALICE.address, ALICE.private_key,
        )
        vkr.register_view_key(
            VIEW_KEY_2, 0, 0, 0, ZERO_BYTES32,
            ALICE.address, ALICE.private_key,
        )
        assert vkr.get_view_key_count(ALICE.address) == 2

        # Revoke the first key
        receipt = vkr.revoke_view_key(0, ALICE.address, ALICE.private_key)
        assert receipt["status"] == 1

        # All keys still returned, but first is inactive
        all_keys = vkr.get_view_keys(ALICE.address)
        assert all_keys[0][5] is False  # active = False
        assert all_keys[1][5] is True  # second still active

        # Active filter returns only the second
        active_keys = vkr.get_active_view_keys(ALICE.address)
        assert len(active_keys) == 1


class TestViewKeyDelegation:
    """Test delegateViewKey and getAuditorDelegations."""

    def test_delegate_to_auditor(
        self, vkr: ViewKeyRegistryClient, anvil_snapshot: None
    ) -> None:
        receipt = vkr.delegate_view_key(
            auditor=BOB.address,
            view_key_public_key=VIEW_KEY_1,
            expires_at=0,
            sender=ALICE.address,
            sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1

        delegations = vkr.get_auditor_delegations(BOB.address)
        assert len(delegations) == 1
        assert delegations[0][0].lower() == ALICE.address.lower()  # depositor
        assert delegations[0][1].lower() == BOB.address.lower()  # auditor

    def test_multiple_depositors_delegate_to_same_auditor(
        self, vkr: ViewKeyRegistryClient, anvil_snapshot: None
    ) -> None:
        vkr.delegate_view_key(
            BOB.address, VIEW_KEY_1, 0, ALICE.address, ALICE.private_key
        )
        vkr.delegate_view_key(
            BOB.address, VIEW_KEY_2, 0, CHARLIE.address, CHARLIE.private_key
        )

        delegations = vkr.get_auditor_delegations(BOB.address)
        assert len(delegations) == 2
