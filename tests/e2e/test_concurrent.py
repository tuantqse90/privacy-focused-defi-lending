"""Concurrent user tests — multiple accounts interacting with the privacy pool simultaneously."""

from web3 import Web3

from fixtures.notes import MOCK_PROOF, deposit_public_inputs, random_commitment
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE, ANVIL_ACCOUNTS, BOB, CHARLIE, DEPLOYER
from helpers.contract_client import ERC20Client, PMClient, VaultClient


def _hash_left_right(left: bytes, right: bytes) -> bytes:
    """Replicate PositionManager._hashLeftRight: keccak256(left || right)."""
    return Web3.keccak(left + right)


class TestFiveUsersDeposit:
    def test_five_users_deposit(
        self,
        vault: VaultClient,
        pm: PMClient,
        token: ERC20Client,
        token_address: str,
        w3: Web3,
        addresses,
    ):
        """5 different accounts each deposit — all succeed, tree has 5 leaves."""
        users = ANVIL_ACCOUNTS[2:7]  # alice, bob, charlie, + 2 more

        # Fund and approve all users
        for user in users:
            token.mint(user.address, 10 * DEPOSIT_AMOUNT, DEPLOYER.address, DEPLOYER.private_key)
            token.approve(
                addresses.privacy_vault, 2**256 - 1, user.address, user.private_key
            )

        pis = deposit_public_inputs()
        for i, user in enumerate(users):
            commitment = random_commitment(300 + i)
            receipt = vault.deposit(
                commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
                MOCK_PROOF, pis, user.address, user.private_key,
            )
            assert receipt["status"] == 1

        assert pm.next_leaf_index() == 5


class TestUniqueCommitments:
    def test_unique_commitments(
        self,
        vault: VaultClient,
        pm: PMClient,
        token: ERC20Client,
        token_address: str,
    ):
        """All commitments from different seeds are distinct in LeafInserted events."""
        commitments: list[bytes] = []
        pis = deposit_public_inputs()

        for i in range(5):
            commitment = random_commitment(400 + i)
            commitments.append(commitment)
            vault.deposit(
                commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
                MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
            )

        events = pm.get_events("LeafInserted", from_block=0)
        event_commitments = [e["args"]["commitment"] for e in events]

        # All commitments should be unique
        assert len(set(event_commitments)) == 5
        for c in commitments:
            assert c in event_commitments


class TestRootMatchesPythonTree:
    def test_root_matches_python_tree(
        self,
        vault: VaultClient,
        pm: PMClient,
        token: ERC20Client,
        token_address: str,
    ):
        """On-chain root after N inserts should match a Python Merkle tree computation."""
        # Build Python incremental Merkle tree (same algorithm as services/indexer/src/merkle/tree.py)
        tree_depth = 20

        # Compute zero hashes
        zero = b"\x00" * 32
        zero_hashes = [_hash_left_right(zero, zero)]
        for _ in range(1, tree_depth):
            zero_hashes.append(_hash_left_right(zero_hashes[-1], zero_hashes[-1]))

        # Initialize filled_subtrees (all zeros, matching Solidity default)
        filled_subtrees = [b"\x00" * 32] * tree_depth
        next_index = 0

        commitments = [random_commitment(500 + i) for i in range(5)]
        pis = deposit_public_inputs()

        # Insert into both on-chain and python tree
        for commitment in commitments:
            # On-chain deposit
            vault.deposit(
                commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
                MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
            )

            # Python insert (mirrors PositionManager.insertLeaf)
            current_hash = commitment
            current_index = next_index
            for level in range(tree_depth):
                if current_index % 2 == 0:
                    filled_subtrees[level] = current_hash
                    current_hash = _hash_left_right(current_hash, zero_hashes[level])
                else:
                    current_hash = _hash_left_right(filled_subtrees[level], current_hash)
                current_index //= 2
            python_root = current_hash
            next_index += 1

        # Compare final roots
        on_chain_root = pm.get_root()
        assert on_chain_root == python_root, (
            f"Root mismatch:\n"
            f"  on-chain: {on_chain_root.hex()}\n"
            f"  python:   {python_root.hex()}"
        )
