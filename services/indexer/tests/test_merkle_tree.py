"""Tests for the incremental Merkle tree (tree.py).

Verifies that the Python Merkle tree mirrors the on-chain PositionManager.sol
behavior: Poseidon hashing, depth-20, zero-hash chain, proof generation/verification,
and layer-cached path generation.
"""

import math
import time
from unittest.mock import patch

from web3 import Web3

from src.merkle.tree import (
    TREE_DEPTH,
    ZERO_HASHES,
    IncrementalMerkleTree,
    _hash_left_right,
)


def _random_commitment(seed: int) -> bytes:
    """Generate a deterministic 32-byte commitment from a seed."""
    return Web3.keccak(seed.to_bytes(32, "big"))


class TestEmptyTreeRoot:
    def test_empty_tree_root(self, fresh_tree: IncrementalMerkleTree):
        """Root of an empty tree is keccak256(zeroHashes[19] || zeroHashes[19])."""
        expected_root = _hash_left_right(
            ZERO_HASHES[TREE_DEPTH - 1], ZERO_HASHES[TREE_DEPTH - 1]
        )
        assert fresh_tree.get_root() == expected_root
        assert fresh_tree.next_leaf_index == 0
        assert len(fresh_tree.leaves) == 0


class TestSingleInsert:
    def test_single_insert(self, fresh_tree: IncrementalMerkleTree):
        """Inserting one leaf changes the root and advances next_leaf_index to 1."""
        initial_root = fresh_tree.get_root()
        commitment = _random_commitment(1)

        index = fresh_tree.insert_leaf(commitment)

        assert index == 0
        assert fresh_tree.next_leaf_index == 1
        assert fresh_tree.get_root() != initial_root
        assert len(fresh_tree.leaves) == 1
        assert fresh_tree.leaves[0] == commitment


class TestMultipleInserts:
    def test_multiple_inserts(self, fresh_tree: IncrementalMerkleTree):
        """Inserting 3 leaves produces unique roots and correct indices."""
        roots_seen: list[bytes] = [fresh_tree.get_root()]
        commitments = [_random_commitment(i) for i in range(3)]

        for i, c in enumerate(commitments):
            idx = fresh_tree.insert_leaf(c)
            assert idx == i
            new_root = fresh_tree.get_root()
            # Each insertion must produce a unique root
            assert new_root not in roots_seen, (
                f"Root after insert {i} duplicated a previous root"
            )
            roots_seen.append(new_root)

        assert fresh_tree.next_leaf_index == 3
        assert len(fresh_tree.leaves) == 3


class TestPathVerificationSingle:
    def test_path_verification_single(self, fresh_tree: IncrementalMerkleTree):
        """Insert one leaf, generate its Merkle path, and verify it against the root."""
        commitment = _random_commitment(42)
        fresh_tree.insert_leaf(commitment)

        siblings, path_indices = fresh_tree.get_merkle_path(0)
        root = fresh_tree.get_root()

        assert len(siblings) == TREE_DEPTH
        assert len(path_indices) == TREE_DEPTH

        # verify_proof should succeed with the correct root
        assert fresh_tree.verify_proof(commitment, 0, siblings, root) is True

        # Tampered leaf should fail
        tampered = _random_commitment(999)
        assert fresh_tree.verify_proof(tampered, 0, siblings, root) is False


class TestPathVerificationMultiple:
    def test_path_verification_multiple(self, fresh_tree: IncrementalMerkleTree):
        """Insert 5 leaves and verify Merkle paths for all of them."""
        commitments = [_random_commitment(i) for i in range(5)]
        for c in commitments:
            fresh_tree.insert_leaf(c)

        root = fresh_tree.get_root()

        for leaf_index, commitment in enumerate(commitments):
            siblings, path_indices = fresh_tree.get_merkle_path(leaf_index)
            assert fresh_tree.verify_proof(commitment, leaf_index, siblings, root) is True

        # Out-of-bounds index should raise
        try:
            fresh_tree.get_merkle_path(5)
            assert False, "Expected ValueError for index >= next_leaf_index"
        except ValueError:
            pass


class TestZeroHashChain:
    def test_zero_hash_chain(self):
        """Verify ZERO_HASHES[0] = keccak256(0x00*32 || 0x00*32) and the chain holds."""
        zero = b"\x00" * 32
        expected_first = _hash_left_right(zero, zero)
        assert ZERO_HASHES[0] == expected_first

        # Each subsequent zero hash should be the hash of the previous with itself
        for i in range(1, TREE_DEPTH):
            expected = _hash_left_right(ZERO_HASHES[i - 1], ZERO_HASHES[i - 1])
            assert ZERO_HASHES[i] == expected, (
                f"ZERO_HASHES[{i}] does not match keccak256(ZERO_HASHES[{i-1}] || ZERO_HASHES[{i-1}])"
            )

        assert len(ZERO_HASHES) == TREE_DEPTH


class TestDeterministicRoots:
    def test_deterministic_roots(self):
        """Two independent trees with the same inserts produce identical roots."""
        tree_a = IncrementalMerkleTree()
        tree_b = IncrementalMerkleTree()

        commitments = [_random_commitment(i) for i in range(7)]

        for c in commitments:
            tree_a.insert_leaf(c)
            tree_b.insert_leaf(c)

        assert tree_a.get_root() == tree_b.get_root()
        assert tree_a.next_leaf_index == tree_b.next_leaf_index


class TestTreeFullRaises:
    def test_tree_full_raises(self):
        """Verify that inserting beyond MAX_LEAVES raises ValueError.

        Patches MAX_LEAVES to a small value (4) for test speed.
        """
        with patch("src.merkle.tree.MAX_LEAVES", 4):
            tree = IncrementalMerkleTree()
            for i in range(4):
                tree.insert_leaf(_random_commitment(i))

            try:
                tree.insert_leaf(_random_commitment(99))
                assert False, "Expected ValueError when tree is full"
            except ValueError as e:
                assert "full" in str(e).lower()


# ══════════════════════════════════════════════════════════════════════════════
# Layer Cache Tests (B3)
# ══════════════════════════════════════════════════════════════════════════════


class TestCachedPathMatchesRebuilt:
    def test_cached_path_matches_rebuilt(self, fresh_tree: IncrementalMerkleTree):
        """Insert 10 leaves, compare cached paths vs O(n) rebuild paths."""
        commitments = [_random_commitment(i) for i in range(10)]
        for c in commitments:
            fresh_tree.insert_leaf(c)

        for leaf_index in range(10):
            cached_siblings, cached_indices = fresh_tree.get_merkle_path(leaf_index)
            rebuilt_siblings, rebuilt_indices = fresh_tree.get_merkle_path_rebuild(leaf_index)

            assert cached_siblings == rebuilt_siblings, (
                f"Sibling mismatch at leaf {leaf_index}"
            )
            assert cached_indices == rebuilt_indices, (
                f"Path index mismatch at leaf {leaf_index}"
            )


class TestCachedPathsVerifyAgainstRoot:
    def test_cached_paths_verify_against_root(self, fresh_tree: IncrementalMerkleTree):
        """Insert 20 leaves, verify every cached path against the root."""
        commitments = [_random_commitment(i) for i in range(20)]
        for c in commitments:
            fresh_tree.insert_leaf(c)

        root = fresh_tree.get_root()
        for leaf_index, commitment in enumerate(commitments):
            siblings, _ = fresh_tree.get_merkle_path(leaf_index)
            assert fresh_tree.verify_proof(commitment, leaf_index, siblings, root) is True


class TestCachedTreeDeterministic:
    def test_cached_tree_deterministic(self):
        """Two trees with same inserts produce same roots and cache."""
        tree_a = IncrementalMerkleTree()
        tree_b = IncrementalMerkleTree()

        commitments = [_random_commitment(i) for i in range(7)]
        for c in commitments:
            tree_a.insert_leaf(c)
            tree_b.insert_leaf(c)

        assert tree_a.get_root() == tree_b.get_root()
        # Layer caches should also match
        for level in range(TREE_DEPTH + 1):
            assert tree_a._layers[level] == tree_b._layers[level], (
                f"Layer {level} mismatch"
            )


class TestLayerCacheLengths:
    def test_layer_cache_lengths(self, fresh_tree: IncrementalMerkleTree):
        """Verify layer cache sizes: _layers[0]=N, _layers[1]=ceil(N/2), etc."""
        n = 8
        for i in range(n):
            fresh_tree.insert_leaf(_random_commitment(i))

        assert len(fresh_tree._layers[0]) == n
        # Each subsequent level has ceil(previous / 2) entries
        for level in range(1, TREE_DEPTH + 1):
            expected = math.ceil(n / (2 ** level))
            actual = len(fresh_tree._layers[level])
            assert actual == expected, (
                f"Layer {level}: expected {expected} entries, got {actual}"
            )


class TestBatchInsertLeaves:
    def test_batch_insert_leaves(self, fresh_tree: IncrementalMerkleTree):
        """Batch insert convenience method produces same result as individual inserts."""
        tree_individual = IncrementalMerkleTree()
        commitments = [_random_commitment(i) for i in range(5)]

        # Batch insert
        indices = fresh_tree.insert_leaves(commitments)

        # Individual insert
        for c in commitments:
            tree_individual.insert_leaf(c)

        assert indices == [0, 1, 2, 3, 4]
        assert fresh_tree.get_root() == tree_individual.get_root()
        assert fresh_tree.next_leaf_index == tree_individual.next_leaf_index


class TestCachedPathPerformance:
    def test_cached_path_performance(self):
        """1000 leaves: cached path >10x faster than rebuild."""
        tree = IncrementalMerkleTree()
        for i in range(1000):
            tree.insert_leaf(_random_commitment(i))

        # Measure cached path
        start = time.monotonic()
        for _ in range(10):
            tree.get_merkle_path(500)
        cached_time = time.monotonic() - start

        # Measure rebuilt path
        start = time.monotonic()
        for _ in range(10):
            tree.get_merkle_path_rebuild(500)
        rebuilt_time = time.monotonic() - start

        speedup = rebuilt_time / cached_time if cached_time > 0 else float("inf")
        assert speedup > 10, (
            f"Expected >10x speedup but got {speedup:.1f}x "
            f"(cached: {cached_time:.4f}s, rebuild: {rebuilt_time:.4f}s)"
        )
