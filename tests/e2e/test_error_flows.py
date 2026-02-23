"""Error flow tests — verify that invalid operations revert (receipt status == 0)."""

from web3 import Web3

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
