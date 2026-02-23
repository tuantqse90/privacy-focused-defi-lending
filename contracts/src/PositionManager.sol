// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IPositionManager} from "./interfaces/IPositionManager.sol";

/// @title PositionManager
/// @notice Incremental Merkle tree (depth 20) with nullifier tracking for private note management.
/// @dev Implements a UTXO-style note system where commitments are inserted as leaves and consumed
///      by marking their nullifiers. Uses keccak256 as a placeholder hash function (will migrate
///      to Pedersen once Monad precompile is available). The last 100 roots are cached in a
///      circular buffer to support concurrent proof validation.
contract PositionManager is IPositionManager {
    // ──────────────────────────────────────────────────────────────────────────
    // Constants
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Depth of the incremental Merkle tree.
    uint256 public constant TREE_DEPTH = 20;

    /// @notice Maximum number of leaves the tree can hold (2^20 = 1,048,576).
    uint256 public constant MAX_LEAVES = 2 ** 20;

    /// @notice Number of recent roots to cache for concurrent proof validation.
    uint256 public constant ROOTS_HISTORY_SIZE = 100;

    // ──────────────────────────────────────────────────────────────────────────
    // Immutables
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Address of the PrivacyVault contract (sole caller for state-changing operations).
    address public immutable vault;

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Index of the next leaf to be inserted (also equals the total number of leaves).
    uint256 public nextLeafIndex;

    /// @notice Current Merkle root of the tree.
    bytes32 public currentRoot;

    /// @notice Current index into the circular root history buffer.
    uint256 public currentRootIndex;

    /// @notice Circular buffer of the last `ROOTS_HISTORY_SIZE` Merkle roots.
    bytes32[100] public rootHistory;

    /// @notice Intermediate subtree hashes used by the incremental insertion algorithm.
    bytes32[20] public filledSubtrees;

    /// @notice Precomputed zero hashes for each level of the tree.
    /// @dev zeroHashes[i] represents the hash of an empty subtree of height i.
    bytes32[20] public zeroHashes;

    /// @notice Mapping of nullifiers that have been consumed.
    mapping(bytes32 => bool) public usedNullifiers;

    // ──────────────────────────────────────────────────────────────────────────
    // Modifiers
    // ──────────────────────────────────────────────────────────────────────────

    /// @dev Restricts function access to the PrivacyVault contract.
    modifier onlyVault() {
        if (msg.sender != vault) revert OnlyVault();
        _;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Deploys the PositionManager and initializes the empty Merkle tree.
    /// @dev Precomputes zero hashes for all 20 levels and derives the initial root from an
    ///      all-zero tree. The vault address is set as immutable.
    /// @param _vault Address of the PrivacyVault contract that will call insertLeaf/markNullified.
    constructor(address _vault) {
        vault = _vault;

        // Precompute zero hashes: zeroHashes[0] = H(0, 0), zeroHashes[i] = H(zeroHashes[i-1], zeroHashes[i-1])
        // Using keccak256 as a placeholder for Pedersen (TODO-2).
        zeroHashes[0] = keccak256(abi.encodePacked(bytes32(0), bytes32(0)));
        for (uint256 i = 1; i < TREE_DEPTH; i++) {
            zeroHashes[i] = keccak256(abi.encodePacked(zeroHashes[i - 1], zeroHashes[i - 1]));
        }

        // Compute the initial root from an all-zero tree.
        // Starting from the leaf level (hash of two zero leaves = zeroHashes[0]),
        // each level hashes two copies of the previous level's zero hash.
        // The root of the empty tree is zeroHashes[TREE_DEPTH - 1] hashed with itself
        // at the final level, but actually the initial root is just the topmost zero hash.
        // More precisely: the root for depth D is zeroHashes[D-1] used as both children
        // at each step. Since zeroHashes already encodes the recursive structure, the
        // root of the empty tree equals the hash at the top level.
        currentRoot = keccak256(
            abi.encodePacked(zeroHashes[TREE_DEPTH - 1], zeroHashes[TREE_DEPTH - 1])
        );

        // Store the initial root in the history buffer.
        rootHistory[0] = currentRoot;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // External Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc IPositionManager
    function insertLeaf(bytes32 commitment) external onlyVault returns (uint256 index) {
        if (nextLeafIndex >= MAX_LEAVES) revert TreeFull();

        index = nextLeafIndex;
        bytes32 currentHash = commitment;

        // Incremental Merkle tree insertion (Tornado Cash algorithm).
        // Walk up the tree from leaf to root. At each level, if the current leaf index
        // is even, store the hash as the filled subtree for that level and pair it with
        // the zero hash. If odd, pair the stored filled subtree with the current hash.
        uint256 currentIndex = index;
        for (uint256 i = 0; i < TREE_DEPTH; i++) {
            if (currentIndex % 2 == 0) {
                filledSubtrees[i] = currentHash;
                currentHash = _hashLeftRight(currentHash, zeroHashes[i]);
            } else {
                currentHash = _hashLeftRight(filledSubtrees[i], currentHash);
            }
            currentIndex /= 2;
        }

        // Update root and root history circular buffer.
        currentRoot = currentHash;
        uint256 newRootIndex = (currentRootIndex + 1) % ROOTS_HISTORY_SIZE;
        currentRootIndex = newRootIndex;
        rootHistory[newRootIndex] = currentRoot;

        nextLeafIndex = index + 1;

        emit LeafInserted(commitment, index, currentRoot);
    }

    /// @inheritdoc IPositionManager
    function markNullified(bytes32 nullifier) external onlyVault {
        if (usedNullifiers[nullifier]) revert NullifierAlreadyUsed(nullifier);

        usedNullifiers[nullifier] = true;

        emit NullifierMarked(nullifier);
    }

    /// @inheritdoc IPositionManager
    function isKnownRoot(bytes32 root) external view returns (bool) {
        if (root == bytes32(0)) return false;

        // Check the circular buffer of recent roots.
        uint256 idx = currentRootIndex;
        for (uint256 i = 0; i < ROOTS_HISTORY_SIZE; i++) {
            if (rootHistory[idx] == root) return true;
            if (idx == 0) {
                idx = ROOTS_HISTORY_SIZE - 1;
            } else {
                idx--;
            }
        }
        return false;
    }

    /// @inheritdoc IPositionManager
    function isNullified(bytes32 nullifier) external view returns (bool) {
        return usedNullifiers[nullifier];
    }

    /// @inheritdoc IPositionManager
    function getRoot() external view returns (bytes32) {
        return currentRoot;
    }

    /// @inheritdoc IPositionManager
    function getLeafIndex() external view returns (uint256) {
        return nextLeafIndex;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Internal Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Hashes two child nodes to produce their parent in the Merkle tree.
    /// @dev Uses keccak256(abi.encodePacked(left, right)) as a placeholder for Pedersen hash.
    /// @param left The left child hash.
    /// @param right The right child hash.
    /// @return The parent hash.
    function _hashLeftRight(bytes32 left, bytes32 right) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(left, right));
    }
}
