"""E2E tests for batch deposit and batch relay operations.

Tests batch deposit (batchDeposit) and batch relay (batchRelay) against
real contracts on Anvil. Verifies gas savings, events, and error conditions.
"""

from web3 import Web3

from fixtures.notes import (
    MOCK_PROOF,
    borrow_public_inputs,
    deposit_public_inputs,
    random_commitment,
    random_nullifier,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE, BOB, DEPLOYER, RELAYER_OPERATOR
from helpers.contract_client import ERC20Client, PMClient, RelayerClient, VaultClient


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _do_single_deposit(
    vault: VaultClient,
    token_address: str,
    commitment: bytes,
    sender=ALICE,
) -> dict:
    """Execute a single deposit and return the receipt."""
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


def _do_batch_deposit(
    vault: VaultClient,
    token_address: str,
    count: int,
    seed_start: int = 100,
    sender=ALICE,
) -> tuple[dict, list[bytes]]:
    """Execute a batch deposit and return (receipt, commitments)."""
    commitments = [random_commitment(seed_start + i) for i in range(count)]
    amounts = [DEPOSIT_AMOUNT] * count
    assets = [token_address] * count
    protocol_ids = [MORPHO_PROTOCOL_ID] * count
    proofs = [MOCK_PROOF] * count
    pis = [deposit_public_inputs() for _ in range(count)]

    receipt = vault.batch_deposit(
        commitments=commitments,
        amounts=amounts,
        assets=assets,
        protocol_ids=protocol_ids,
        proofs=proofs,
        public_inputs=pis,
        sender=sender.address,
        sender_key=sender.private_key,
    )
    return receipt, commitments


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


class TestBatchDeposit3:
    def test_batch_deposit_3(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Batch deposit of 3 items inserts 3 leaves."""
        assert pm.next_leaf_index() == 0

        receipt, commitments = _do_batch_deposit(vault, token_address, 3)
        assert receipt["status"] == 1

        assert pm.next_leaf_index() == 3

        # Verify LeafInserted events
        events = pm.get_events("LeafInserted", from_block=0)
        assert len(events) >= 3
        for i, c in enumerate(commitments):
            assert events[i]["args"]["commitment"] == c
            assert events[i]["args"]["index"] == i


class TestBatchDepositSingle:
    def test_batch_deposit_single(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Single deposit via batch path works correctly."""
        receipt, commitments = _do_batch_deposit(vault, token_address, 1, seed_start=200)
        assert receipt["status"] == 1
        assert pm.next_leaf_index() == 1


class TestBatchDepositGasSavings:
    def test_batch_deposit_gas_savings(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Batch of 3 deposits uses less gas than 3 individual deposits."""
        # 3 individual deposits
        total_individual_gas = 0
        for i in range(3):
            receipt = _do_single_deposit(vault, token_address, random_commitment(300 + i))
            total_individual_gas += receipt["gasUsed"]

        # Reset state for batch (snapshot/revert is per-test, so we can compare)
        # Actually we can't reset — just compare absolute values.
        # The batch deposit runs after individual, starting at index 3.
        batch_receipt, _ = _do_batch_deposit(vault, token_address, 3, seed_start=400)
        batch_gas = batch_receipt["gasUsed"]

        # Batch should save gas (at least ~21k base tx overhead × 2 extra ops)
        # But since Merkle insertions dominate, the savings may be modest.
        # Assert batch < individual sum (batch saves base tx cost + warm storage)
        assert batch_gas < total_individual_gas, (
            f"Batch gas ({batch_gas}) should be less than "
            f"individual sum ({total_individual_gas})"
        )


class TestBatchDepositRevertBadDenomination:
    def test_batch_deposit_revert_bad_denomination(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Batch deposit with invalid denomination reverts."""
        commitments = [random_commitment(500)]
        amounts = [999]  # Not an allowed denomination
        assets = [token_address]
        protocol_ids = [MORPHO_PROTOCOL_ID]
        proofs = [MOCK_PROOF]
        pis = [deposit_public_inputs()]

        receipt = vault.batch_deposit(
            commitments=commitments,
            amounts=amounts,
            assets=assets,
            protocol_ids=protocol_ids,
            proofs=proofs,
            public_inputs=pis,
            sender=ALICE.address,
            sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 0, "Expected revert for invalid denomination"


class TestBatchRelayTwoBorrows:
    def test_batch_relay_two_borrows(
        self,
        vault: VaultClient,
        pm: PMClient,
        relayer_contract: RelayerClient,
        token: ERC20Client,
        token_address: str,
    ):
        """Deposit 2 notes, then batch relay 2 borrows."""
        # Deposit 2 notes
        _do_batch_deposit(vault, token_address, 2, seed_start=600)
        root = pm.get_root()

        null_1 = random_nullifier(601)
        null_2 = random_nullifier(602)
        new_commit_1 = random_commitment(701)
        new_commit_2 = random_commitment(702)

        pis_1 = borrow_public_inputs(
            merkle_root=root,
            nullifier=null_1,
            new_commitment=new_commit_1,
            borrow_amount=DEPOSIT_AMOUNT // 4,
            recipient=BOB.address,
            protocol_id=MORPHO_PROTOCOL_ID,
        )
        pis_2 = borrow_public_inputs(
            merkle_root=root,
            nullifier=null_2,
            new_commitment=new_commit_2,
            borrow_amount=DEPOSIT_AMOUNT // 4,
            recipient=BOB.address,
            protocol_id=MORPHO_PROTOCOL_ID,
        )

        op_borrow = 1  # OP_BORROW
        nonce_1 = Web3.keccak(b"batch_relay_nonce_1")
        nonce_2 = Web3.keccak(b"batch_relay_nonce_2")

        receipt = relayer_contract.batch_relay(
            op_types=[op_borrow, op_borrow],
            proofs=[MOCK_PROOF, MOCK_PROOF],
            public_inputs=[pis_1, pis_2],
            relay_nonces=[nonce_1, nonce_2],
            sender=RELAYER_OPERATOR.address,
            sender_key=RELAYER_OPERATOR.private_key,
        )
        assert receipt["status"] == 1

        # Both nullifiers should be consumed
        assert pm.is_nullified(null_1)
        assert pm.is_nullified(null_2)
        # 2 original + 2 new commitments = 4 leaves
        assert pm.next_leaf_index() == 4


class TestBatchRelayMixedOps:
    def test_batch_relay_mixed_ops(
        self,
        vault: VaultClient,
        pm: PMClient,
        relayer_contract: RelayerClient,
        token: ERC20Client,
        token_address: str,
    ):
        """Batch relay with borrow + withdraw in one call."""
        # Deposit 2 notes
        _do_batch_deposit(vault, token_address, 2, seed_start=800)
        root = pm.get_root()

        # Borrow against first note
        null_1 = random_nullifier(801)
        new_commit_1 = random_commitment(901)
        borrow_pis = borrow_public_inputs(
            merkle_root=root,
            nullifier=null_1,
            new_commitment=new_commit_1,
            borrow_amount=DEPOSIT_AMOUNT // 4,
            recipient=BOB.address,
            protocol_id=MORPHO_PROTOCOL_ID,
        )

        op_borrow = 1
        nonce_1 = Web3.keccak(b"mixed_nonce_1")

        # Execute single borrow first to get a new root
        relayer_contract.relay(
            op_type=op_borrow,
            proof=MOCK_PROOF,
            public_inputs=borrow_pis,
            relay_nonce=nonce_1,
            sender=RELAYER_OPERATOR.address,
            sender_key=RELAYER_OPERATOR.private_key,
        )

        # Now batch: borrow + withdraw against updated state
        root2 = pm.get_root()
        null_2 = random_nullifier(802)
        new_commit_2 = random_commitment(902)
        borrow_pis_2 = borrow_public_inputs(
            merkle_root=root2,
            nullifier=null_2,
            new_commitment=new_commit_2,
            borrow_amount=DEPOSIT_AMOUNT // 8,
            recipient=BOB.address,
            protocol_id=MORPHO_PROTOCOL_ID,
        )

        op_withdraw = 3
        null_3 = random_nullifier(803)
        new_commit_3 = random_commitment(903)
        from fixtures.notes import withdraw_public_inputs
        withdraw_pis = withdraw_public_inputs(
            merkle_root=root2,
            nullifier=null_3,
            new_commitment=new_commit_3,
            withdraw_amount=DEPOSIT_AMOUNT // 2,
            recipient=BOB.address,
            protocol_id=MORPHO_PROTOCOL_ID,
        )

        nonce_2 = Web3.keccak(b"mixed_nonce_2")
        nonce_3 = Web3.keccak(b"mixed_nonce_3")

        receipt = relayer_contract.batch_relay(
            op_types=[op_borrow, op_withdraw],
            proofs=[MOCK_PROOF, MOCK_PROOF],
            public_inputs=[borrow_pis_2, withdraw_pis],
            relay_nonces=[nonce_2, nonce_3],
            sender=RELAYER_OPERATOR.address,
            sender_key=RELAYER_OPERATOR.private_key,
        )
        assert receipt["status"] == 1


class TestBatchRelayNonceReplay:
    def test_batch_relay_nonce_replay(
        self,
        vault: VaultClient,
        pm: PMClient,
        relayer_contract: RelayerClient,
        token: ERC20Client,
        token_address: str,
    ):
        """Batch relay with duplicate nonce reverts."""
        _do_batch_deposit(vault, token_address, 2, seed_start=1000)
        root = pm.get_root()

        null_1 = random_nullifier(1001)
        null_2 = random_nullifier(1002)
        new_commit_1 = random_commitment(1101)
        new_commit_2 = random_commitment(1102)

        pis_1 = borrow_public_inputs(
            merkle_root=root,
            nullifier=null_1,
            new_commitment=new_commit_1,
            borrow_amount=DEPOSIT_AMOUNT // 4,
            recipient=BOB.address,
            protocol_id=MORPHO_PROTOCOL_ID,
        )
        pis_2 = borrow_public_inputs(
            merkle_root=root,
            nullifier=null_2,
            new_commitment=new_commit_2,
            borrow_amount=DEPOSIT_AMOUNT // 4,
            recipient=BOB.address,
            protocol_id=MORPHO_PROTOCOL_ID,
        )

        same_nonce = Web3.keccak(b"duplicate_nonce")

        receipt = relayer_contract.batch_relay(
            op_types=[1, 1],
            proofs=[MOCK_PROOF, MOCK_PROOF],
            public_inputs=[pis_1, pis_2],
            relay_nonces=[same_nonce, same_nonce],
            sender=RELAYER_OPERATOR.address,
            sender_key=RELAYER_OPERATOR.private_key,
        )
        # Duplicate nonce → revert → status 0
        assert receipt["status"] == 0, "Expected revert for duplicate nonce"


class TestBatchDepositMaxSize:
    def test_batch_deposit_max_size(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """5-deposit batch works correctly.

        Note: The contract supports MAX_BATCH_SIZE=10, but on Anvil's default 30M
        block gas limit, 10 Poseidon Merkle inserts (~2.5M each) exceeds the limit.
        On Monad (400M+ block gas), 10-deposit batches fit easily.
        """
        receipt, commitments = _do_batch_deposit(vault, token_address, 5, seed_start=1200)
        assert receipt["status"] == 1
        assert pm.next_leaf_index() == 5
