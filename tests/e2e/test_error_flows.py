"""Error flow tests — verify that invalid operations revert (receipt status == 0)."""

from web3 import Web3

from conftest import _send_impersonated_tx
from fixtures.notes import (
    MOCK_PROOF,
    borrow_public_inputs,
    deposit_public_inputs,
    random_commitment,
    random_nullifier,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE, DEPLOYER
from helpers.contract_client import ERC20Client, PMClient, VaultClient


def _deposit(vault, pm, token, token_address, seed=700):
    """Helper: deposit a note."""
    commitment = random_commitment(seed)
    pis = deposit_public_inputs()
    vault.deposit(
        commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
        MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
    )
    return commitment


class TestInvalidDenomination:
    def test_invalid_denomination(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Depositing a non-allowed denomination reverts (receipt status == 0)."""
        commitment = random_commitment(710)
        pis = deposit_public_inputs()
        invalid_amount = DEPOSIT_AMOUNT * 7  # not a registered denomination

        receipt = vault.deposit(
            commitment, invalid_amount, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )
        assert receipt["status"] == 0, "Should revert with InvalidDenomination"


class TestStaleRoot:
    def test_stale_root(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Borrowing with a fabricated (non-existent) root reverts."""
        _deposit(vault, pm, token, token_address, seed=720)

        # Use a completely bogus root
        fake_root = Web3.keccak(text="this-root-does-not-exist")
        nul = random_nullifier(720)
        new_c = random_commitment(721)

        pis = borrow_public_inputs(fake_root, nul, new_c, DEPOSIT_AMOUNT // 4, ALICE.address)

        receipt = vault.borrow(MOCK_PROOF, pis, ALICE.address, ALICE.private_key)
        assert receipt["status"] == 0, "Should revert with MerkleRootNotRecent"


class TestDoubleNullify:
    def test_double_nullify(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Using the same nullifier twice reverts (NullifierAlreadyUsed)."""
        _deposit(vault, pm, token, token_address, seed=730)

        root = pm.get_root()
        nullifier = random_nullifier(730)
        c1 = random_commitment(731)
        c2 = random_commitment(732)

        # First borrow — succeeds
        pis1 = borrow_public_inputs(root, nullifier, c1, DEPOSIT_AMOUNT // 4, ALICE.address)
        receipt1 = vault.borrow(MOCK_PROOF, pis1, ALICE.address, ALICE.private_key)
        assert receipt1["status"] == 1, "First borrow should succeed"

        # Second borrow with same nullifier — should revert
        root2 = pm.get_root()
        pis2 = borrow_public_inputs(root2, nullifier, c2, DEPOSIT_AMOUNT // 4, ALICE.address)
        receipt2 = vault.borrow(MOCK_PROOF, pis2, ALICE.address, ALICE.private_key)
        assert receipt2["status"] == 0, "Should revert with NullifierAlreadyUsed"


class TestUnregisteredProtocol:
    def test_unregistered_protocol(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Depositing to an unregistered protocol reverts (UnsupportedProtocol)."""
        commitment = random_commitment(740)
        pis = deposit_public_inputs()
        unregistered_protocol = 99

        receipt = vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, unregistered_protocol,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )
        assert receipt["status"] == 0, "Should revert with UnsupportedProtocol"


class TestBatchDenominations:
    def test_batch_denomination_set(
        self, w3: Web3, vault: VaultClient, pm: PMClient, token: ERC20Client,
        token_address: str, vault_owner: str,
    ):
        """Batch set denominations via impersonation, verify all work for deposits."""
        amounts = [
            10**17,      # 0.1 ETH
            10**18,      # 1 ETH (already set, but idempotent)
            10 * 10**18, # 10 ETH
        ]
        data = vault.contract.encode_abi(
            "setAllowedDenominations",
            [Web3.to_checksum_address(token_address), amounts, True],
        )
        receipt = _send_impersonated_tx(w3, vault_owner, vault.address, data)
        assert receipt["status"] == 1, "Batch denomination set should succeed"

        # Verify 0.1 ETH deposit works
        commitment = random_commitment(750)
        pis = deposit_public_inputs()
        receipt = vault.deposit(
            commitment, 10**17, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )
        assert receipt["status"] == 1, "0.1 ETH deposit should succeed after batch set"

    def test_denomination_event_emitted(
        self, w3: Web3, vault: VaultClient, pm: PMClient, token: ERC20Client,
        token_address: str, vault_owner: str,
    ):
        """Setting a denomination emits a DenominationUpdated event."""
        data = vault.contract.encode_abi(
            "setAllowedDenomination",
            [Web3.to_checksum_address(token_address), 5 * 10**18, True],
        )
        receipt = _send_impersonated_tx(w3, vault_owner, vault.address, data)
        assert receipt["status"] == 1

        events = vault.get_events("DenominationUpdated", from_block=receipt["blockNumber"])
        assert len(events) >= 1, "DenominationUpdated event should be emitted"
        assert events[-1]["args"]["amount"] == 5 * 10**18
        assert events[-1]["args"]["allowed"] is True

    def test_deposit_count_increments(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Deposit counter increments on each deposit."""
        count_before = vault.get_deposit_count(token_address, DEPOSIT_AMOUNT)

        _deposit(vault, pm, token, token_address, seed=760)
        count_after_1 = vault.get_deposit_count(token_address, DEPOSIT_AMOUNT)
        assert count_after_1 == count_before + 1

        _deposit(vault, pm, token, token_address, seed=761)
        count_after_2 = vault.get_deposit_count(token_address, DEPOSIT_AMOUNT)
        assert count_after_2 == count_before + 2
