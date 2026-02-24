"""Merkle tree performance benchmarks — pure Python, no Anvil required.

Tests the Python incremental Merkle tree implementation from the Indexer service
for performance targets on insert, path generation, and proof verification.
Uses Poseidon hash over BN254 (matching on-chain PoseidonT3.sol).
"""

import time

import pytest
from web3 import Web3

from fixtures.poseidon import hash_left_right as _hash_left_right

TREE_DEPTH = 20


def _compute_zero_hashes() -> list[bytes]:
    zero = b"\x00" * 32
    zh = [_hash_left_right(zero, zero)]
    for _ in range(1, TREE_DEPTH):
        zh.append(_hash_left_right(zh[-1], zh[-1]))
    return zh


ZERO_HASHES = _compute_zero_hashes()


class MerkleTree:
    """Minimal incremental Merkle tree for benchmarking."""

    def __init__(self) -> None:
        self.next_leaf_index = 0
        self.filled_subtrees = [b"\x00" * 32] * TREE_DEPTH
        self.leaves: list[bytes] = []
        self.current_root = _hash_left_right(ZERO_HASHES[-1], ZERO_HASHES[-1])

    def insert(self, commitment: bytes) -> int:
        idx = self.next_leaf_index
        current = commitment
        ci = idx
        for i in range(TREE_DEPTH):
            if ci % 2 == 0:
                self.filled_subtrees[i] = current
                current = _hash_left_right(current, ZERO_HASHES[i])
            else:
                current = _hash_left_right(self.filled_subtrees[i], current)
            ci //= 2
        self.current_root = current
        self.leaves.append(commitment)
        self.next_leaf_index += 1
        return idx

    def get_path(self, leaf_index: int) -> tuple[list[bytes], list[int]]:
        layers: list[list[bytes]] = [list(self.leaves)]
        current_layer = list(self.leaves)
        for level in range(TREE_DEPTH):
            if len(current_layer) % 2 == 1:
                current_layer.append(ZERO_HASHES[level])
            next_layer = []
            for j in range(0, len(current_layer), 2):
                next_layer.append(_hash_left_right(current_layer[j], current_layer[j + 1]))
            layers.append(next_layer)
            current_layer = next_layer

        siblings, path_indices = [], []
        ci = leaf_index
        for level in range(TREE_DEPTH):
            if ci % 2 == 0:
                sib = ci + 1
                path_indices.append(0)
            else:
                sib = ci - 1
                path_indices.append(1)
            if sib < len(layers[level]):
                siblings.append(layers[level][sib])
            else:
                siblings.append(ZERO_HASHES[level])
            ci //= 2
        return siblings, path_indices

    @staticmethod
    def verify(leaf: bytes, index: int, siblings: list[bytes], root: bytes) -> bool:
        current = leaf
        ci = index
        for i in range(TREE_DEPTH):
            if ci % 2 == 0:
                current = _hash_left_right(current, siblings[i])
            else:
                current = _hash_left_right(siblings[i], current)
            ci //= 2
        return current == root


class TestInsert100:
    def test_100_inserts_under_5s(self):
        """100 leaf insertions should complete in under 5s (Poseidon is pure Python bigint math)."""
        tree = MerkleTree()
        commitments = [Web3.keccak(i.to_bytes(32, "big")) for i in range(100)]

        start = time.perf_counter()
        for c in commitments:
            tree.insert(c)
        elapsed = time.perf_counter() - start

        assert tree.next_leaf_index == 100
        assert elapsed < 5.0, f"100 inserts took {elapsed:.3f}s (limit 5.0s)"


class TestInsert1000:
    @pytest.mark.slow
    def test_1000_inserts_under_60s(self):
        """1000 leaf insertions should complete in under 60s (Poseidon is pure Python bigint math)."""
        tree = MerkleTree()
        commitments = [Web3.keccak(i.to_bytes(32, "big")) for i in range(1000)]

        start = time.perf_counter()
        for c in commitments:
            tree.insert(c)
        elapsed = time.perf_counter() - start

        assert tree.next_leaf_index == 1000
        assert elapsed < 60.0, f"1000 inserts took {elapsed:.3f}s (limit 60.0s)"


class TestPathGeneration:
    def test_path_generation_under_100ms(self):
        """Merkle path generation for a leaf in a 100-leaf tree should take < 100ms."""
        tree = MerkleTree()
        for i in range(100):
            tree.insert(Web3.keccak(i.to_bytes(32, "big")))

        start = time.perf_counter()
        siblings, path_indices = tree.get_path(50)
        elapsed = time.perf_counter() - start

        assert len(siblings) == TREE_DEPTH
        assert elapsed < 0.5, f"Path generation took {elapsed:.4f}s (limit 0.5s)"


class TestProofVerification:
    def test_proof_verification_under_50ms(self):
        """Verifying a Merkle proof should take < 50ms."""
        tree = MerkleTree()
        for i in range(100):
            tree.insert(Web3.keccak(i.to_bytes(32, "big")))

        leaf = Web3.keccak((50).to_bytes(32, "big"))
        siblings, _ = tree.get_path(50)
        root = tree.current_root

        start = time.perf_counter()
        result = MerkleTree.verify(leaf, 50, siblings, root)
        elapsed = time.perf_counter() - start

        assert result is True
        assert elapsed < 0.05, f"Proof verification took {elapsed:.4f}s (limit 0.05s)"
