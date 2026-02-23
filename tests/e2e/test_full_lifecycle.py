"""Full lifecycle E2E tests — deposit, borrow, repay, withdraw against real contracts on Anvil.

These tests deploy real contracts (not mocks) and exercise the complete flow:
PrivacyVault → ZKVerifier → PositionManager, with actual ERC20 transfers.
"""

from web3 import Web3

from fixtures.notes import (
    MOCK_PROOF,
    borrow_public_inputs,
    deposit_public_inputs,
    random_commitment,
    random_nullifier,
    repay_public_inputs,
    withdraw_public_inputs,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE, DEPLOYER
from helpers.contract_client import ERC20Client, PMClient, VaultClient

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _do_deposit(
    vault: VaultClient,
    pm: PMClient,
    token: ERC20Client,
    token_address: str,
    commitment: bytes,
    sender=ALICE,
) -> dict:
    """Execute a deposit and return the receipt."""
    pis = deposit_public_inputs()
    return vault.deposit(
        commitment=commitment,
        amount=DEPOSIT_AMOUNT,
        asset=token_address,
        protocol_id=MORPHO_PROTOCOL_ID,
        proof=MOCK_PROOF,
        public_inputs=pis,
        sender=sender.address,
        sender_key=sender.private_key,
    )


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


class TestDepositCreatesLeaf:
    def test_deposit_creates_leaf(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Deposit inserts a leaf into the Merkle tree and emits LeafInserted."""
        commitment = random_commitment(1)
        assert pm.next_leaf_index() == 0

        receipt = _do_deposit(vault, pm, token, token_address, commitment)
        assert receipt["status"] == 1

        # Leaf index should increment
        assert pm.next_leaf_index() == 1

        # LeafInserted event should be emitted by PositionManager
        events = pm.get_events("LeafInserted", from_block=0)
        assert len(events) >= 1
        assert events[-1]["args"]["commitment"] == commitment


class TestDepositThenBorrow:
    def test_deposit_then_borrow(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Deposit creates a note, borrow nullifies it and creates a new one."""
        commitment = random_commitment(10)
        _do_deposit(vault, pm, token, token_address, commitment)

        # Get current root for borrow proof
        root = pm.get_root()
        nullifier = random_nullifier(10)
        new_commitment = random_commitment(11)

        pis = borrow_public_inputs(
            merkle_root=root,
            nullifier=nullifier,
            new_commitment=new_commitment,
            borrow_amount=DEPOSIT_AMOUNT // 2,
            recipient=ALICE.address,
            protocol_id=MORPHO_PROTOCOL_ID,
        )

        receipt = vault.borrow(
            proof=MOCK_PROOF,
            public_inputs=pis,
            sender=ALICE.address,
            sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1

        # Nullifier should be marked
        assert pm.is_nullified(nullifier)
        # New commitment should be inserted (index=1: deposit was 0)
        assert pm.next_leaf_index() == 2


class TestDepositBorrowRepay:
    def test_deposit_borrow_repay(
        self,
        vault: VaultClient,
        pm: PMClient,
        token: ERC20Client,
        token_address: str,
        w3: Web3,
    ):
        """3-step lifecycle: deposit → borrow → repay."""
        commitment = random_commitment(20)
        _do_deposit(vault, pm, token, token_address, commitment)

        # Borrow
        root = pm.get_root()
        nul_borrow = random_nullifier(20)
        commit_after_borrow = random_commitment(21)
        pis_borrow = borrow_public_inputs(
            root, nul_borrow, commit_after_borrow, DEPOSIT_AMOUNT // 4, ALICE.address
        )
        vault.borrow(MOCK_PROOF, pis_borrow, ALICE.address, ALICE.private_key)
        assert pm.is_nullified(nul_borrow)

        # Repay (need tokens for repay + approval already set)
        root2 = pm.get_root()
        nul_repay = random_nullifier(21)
        commit_after_repay = random_commitment(22)
        pis_repay = repay_public_inputs(root2, nul_repay, commit_after_repay)

        # Mint tokens for the caller and approve
        token.mint(ALICE.address, DEPOSIT_AMOUNT, DEPLOYER.address, DEPLOYER.private_key)
        token.approve(
            vault.address, 2**256 - 1, ALICE.address, ALICE.private_key
        )

        receipt = vault.repay(
            MOCK_PROOF,
            pis_repay,
            DEPOSIT_AMOUNT // 4,
            token_address,
            ALICE.address,
            ALICE.private_key,
        )
        assert receipt["status"] == 1
        assert pm.is_nullified(nul_repay)
        assert pm.next_leaf_index() == 3  # deposit + borrow + repay


class TestFullCycle:
    def test_full_cycle(
        self,
        vault: VaultClient,
        pm: PMClient,
        token: ERC20Client,
        token_address: str,
    ):
        """4-step lifecycle: deposit → borrow → repay → withdraw."""
        commitment = random_commitment(30)
        _do_deposit(vault, pm, token, token_address, commitment)

        # Borrow
        root = pm.get_root()
        nul1 = random_nullifier(30)
        commit1 = random_commitment(31)
        vault.borrow(
            MOCK_PROOF,
            borrow_public_inputs(root, nul1, commit1, DEPOSIT_AMOUNT // 4, ALICE.address),
            ALICE.address, ALICE.private_key,
        )

        # Repay
        root2 = pm.get_root()
        nul2 = random_nullifier(31)
        commit2 = random_commitment(32)
        token.mint(ALICE.address, DEPOSIT_AMOUNT, DEPLOYER.address, DEPLOYER.private_key)
        token.approve(vault.address, 2**256 - 1, ALICE.address, ALICE.private_key)
        vault.repay(
            MOCK_PROOF,
            repay_public_inputs(root2, nul2, commit2),
            DEPOSIT_AMOUNT // 4, token_address,
            ALICE.address, ALICE.private_key,
        )

        # Withdraw (partial — non-zero newCommitment)
        root3 = pm.get_root()
        nul3 = random_nullifier(32)
        commit3 = random_commitment(33)
        receipt = vault.withdraw(
            MOCK_PROOF,
            withdraw_public_inputs(
                root3, nul3, commit3, DEPOSIT_AMOUNT // 2, ALICE.address
            ),
            ALICE.address, ALICE.private_key,
        )

        assert receipt["status"] == 1
        assert pm.next_leaf_index() == 4  # deposit + borrow + repay + withdraw
        assert pm.is_nullified(nul1)
        assert pm.is_nullified(nul2)
        assert pm.is_nullified(nul3)


class TestMultipleDeposits:
    def test_multiple_deposits(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """5 deposits should produce nextLeafIndex == 5."""
        for i in range(5):
            commitment = random_commitment(100 + i)
            _do_deposit(vault, pm, token, token_address, commitment)

        assert pm.next_leaf_index() == 5


class TestRootHistory:
    def test_root_history(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """10 inserts should all produce known roots (within the 100-root history)."""
        roots: list[bytes] = []
        for i in range(10):
            commitment = random_commitment(200 + i)
            _do_deposit(vault, pm, token, token_address, commitment)
            roots.append(pm.get_root())

        # All roots should be recognized
        for root in roots:
            assert pm.is_known_root(root), f"Root {root.hex()} should be known"
