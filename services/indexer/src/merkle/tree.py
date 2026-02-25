"""Incremental Merkle tree mirroring PositionManager.sol.

Exactly replicates the on-chain Poseidon incremental Merkle tree with depth 20.
Hash function: Poseidon(left, right) over the BN254 scalar field,
where left and right are 32-byte big-endian field elements.
"""

from .poseidon import poseidon_hash

TREE_DEPTH = 20
MAX_LEAVES = 2**20


def _hash_left_right(left: bytes, right: bytes) -> bytes:
    """Hash two 32-byte children using Poseidon over BN254."""
    l = int.from_bytes(left, "big")
    r = int.from_bytes(right, "big")
    return poseidon_hash(l, r).to_bytes(32, "big")


def _compute_zero_hashes() -> list[bytes]:
    """Precompute zero hashes matching PositionManager constructor.

    zeroHashes[0] = Poseidon(bytes32(0), bytes32(0))
    zeroHashes[i] = Poseidon(zeroHashes[i-1], zeroHashes[i-1])
    """
    zero = b"\x00" * 32
    zero_hashes = [_hash_left_right(zero, zero)]
    for _ in range(1, TREE_DEPTH):
        zero_hashes.append(_hash_left_right(zero_hashes[-1], zero_hashes[-1]))
    return zero_hashes


# Module-level constant — computed once.
ZERO_HASHES = _compute_zero_hashes()


class IncrementalMerkleTree:
    """Incremental Merkle tree (depth 20) mirroring PositionManager.sol.

    IMPORTANT: filledSubtrees is initialized to [bytes(32)]*20 (all zeros),
    NOT to ZERO_HASHES. This matches the Solidity default for bytes32[20].

    Layer cache: ``_layers[level]`` stores computed hashes per tree level.
    ``_layers[0]`` = leaves, ``_layers[1]`` = level-1 parents, etc.
    ``get_merkle_path()`` reads siblings directly from the cache — **O(depth)**
    instead of the previous O(n × depth) full rebuild.
    """

    def __init__(self) -> None:
        self.next_leaf_index: int = 0
        # filledSubtrees defaults to 0x00..00, matching Solidity bytes32[20] default
        self.filled_subtrees: list[bytes] = [b"\x00" * 32] * TREE_DEPTH
        # Stored leaves for path reconstruction
        self.leaves: list[bytes] = []
        # Initial root: Poseidon(zeroHashes[19], zeroHashes[19])
        self.current_root: bytes = _hash_left_right(
            ZERO_HASHES[TREE_DEPTH - 1], ZERO_HASHES[TREE_DEPTH - 1]
        )
        # Layer cache for O(depth) path generation
        self._layers: list[list[bytes]] = [[] for _ in range(TREE_DEPTH + 1)]

    def insert_leaf(self, commitment: bytes) -> int:
        """Insert a leaf and return its index. Mirrors PositionManager.insertLeaf()."""
        if self.next_leaf_index >= MAX_LEAVES:
            raise ValueError("Tree is full")

        index = self.next_leaf_index
        current_hash = commitment

        # Update layer cache at leaf level
        self._layers[0].append(commitment)

        current_index = index
        for i in range(TREE_DEPTH):
            if current_index % 2 == 0:
                self.filled_subtrees[i] = current_hash
                current_hash = _hash_left_right(current_hash, ZERO_HASHES[i])
            else:
                current_hash = _hash_left_right(self.filled_subtrees[i], current_hash)
            current_index //= 2

            # Update layer cache: parent level is i+1
            parent_idx = index >> (i + 1)
            if parent_idx < len(self._layers[i + 1]):
                self._layers[i + 1][parent_idx] = current_hash
            else:
                self._layers[i + 1].append(current_hash)

        self.current_root = current_hash
        self.next_leaf_index = index + 1
        self.leaves.append(commitment)

        return index

    def insert_leaves(self, commitments: list[bytes]) -> list[int]:
        """Insert multiple leaves in a batch. Convenience wrapper."""
        return [self.insert_leaf(c) for c in commitments]

    def get_root(self) -> bytes:
        """Return the current Merkle root."""
        return self.current_root

    def get_merkle_path(self, leaf_index: int) -> tuple[list[bytes], list[int]]:
        """Compute the Merkle proof path for a given leaf index.

        Uses the layer cache for O(depth) lookups instead of rebuilding.

        Returns:
            (siblings, path_indices) where path_indices[i] is 0 if leaf is
            on the left, 1 if on the right at level i.
        """
        if leaf_index >= self.next_leaf_index:
            raise ValueError(f"Leaf index {leaf_index} not yet inserted")

        siblings: list[bytes] = []
        path_indices: list[int] = []
        idx = leaf_index
        for level in range(TREE_DEPTH):
            if idx % 2 == 0:
                sibling_idx = idx + 1
                path_indices.append(0)
            else:
                sibling_idx = idx - 1
                path_indices.append(1)

            if sibling_idx < len(self._layers[level]):
                siblings.append(self._layers[level][sibling_idx])
            else:
                siblings.append(ZERO_HASHES[level])
            idx //= 2

        return siblings, path_indices

    def get_merkle_path_rebuild(self, leaf_index: int) -> tuple[list[bytes], list[int]]:
        """Compute Merkle path via full O(n) rebuild (for testing/comparison)."""
        if leaf_index >= self.next_leaf_index:
            raise ValueError(f"Leaf index {leaf_index} not yet inserted")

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

        siblings: list[bytes] = []
        path_indices: list[int] = []
        idx = leaf_index
        for level in range(TREE_DEPTH):
            if idx % 2 == 0:
                sibling_idx = idx + 1
                path_indices.append(0)
            else:
                sibling_idx = idx - 1
                path_indices.append(1)

            if sibling_idx < len(layers[level]):
                siblings.append(layers[level][sibling_idx])
            else:
                siblings.append(ZERO_HASHES[level])
            idx //= 2

        return siblings, path_indices

    def verify_proof(
        self,
        leaf: bytes,
        index: int,
        siblings: list[bytes],
        root: bytes,
    ) -> bool:
        """Verify a Merkle proof against a given root."""
        current = leaf
        current_index = index
        for i in range(TREE_DEPTH):
            if current_index % 2 == 0:
                current = _hash_left_right(current, siblings[i])
            else:
                current = _hash_left_right(siblings[i], current)
            current_index //= 2
        return current == root
