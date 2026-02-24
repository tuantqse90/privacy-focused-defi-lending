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

    def insert_leaf(self, commitment: bytes) -> int:
        """Insert a leaf and return its index. Mirrors PositionManager.insertLeaf()."""
        if self.next_leaf_index >= MAX_LEAVES:
            raise ValueError("Tree is full")

        index = self.next_leaf_index
        current_hash = commitment

        current_index = index
        for i in range(TREE_DEPTH):
            if current_index % 2 == 0:
                self.filled_subtrees[i] = current_hash
                current_hash = _hash_left_right(current_hash, ZERO_HASHES[i])
            else:
                current_hash = _hash_left_right(self.filled_subtrees[i], current_hash)
            current_index //= 2

        self.current_root = current_hash
        self.next_leaf_index = index + 1
        self.leaves.append(commitment)

        return index

    def get_root(self) -> bytes:
        """Return the current Merkle root."""
        return self.current_root

    def get_merkle_path(self, leaf_index: int) -> tuple[list[bytes], list[int]]:
        """Compute the Merkle proof path for a given leaf index.

        Returns:
            (siblings, path_indices) where path_indices[i] is 0 if leaf is
            on the left, 1 if on the right at level i.
        """
        if leaf_index >= self.next_leaf_index:
            raise ValueError(f"Leaf index {leaf_index} not yet inserted")

        # Rebuild all layers from stored leaves
        layers: list[list[bytes]] = [list(self.leaves)]

        # Pad to full width at leaf level with zero-value leaves
        current_layer = list(self.leaves)
        for level in range(TREE_DEPTH):
            # Ensure even number of nodes
            if len(current_layer) % 2 == 1:
                # The "empty" sibling at this level is the zero hash
                # But we need to compute it based on the incremental pattern.
                # For a rebuild approach, use zero_hashes for missing nodes.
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
                # Leaf is on the left, sibling is on the right
                sibling_idx = idx + 1
                path_indices.append(0)
            else:
                # Leaf is on the right, sibling is on the left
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
