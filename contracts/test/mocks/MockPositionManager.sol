// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {IPositionManager} from "../../src/interfaces/IPositionManager.sol";

/// @title MockPositionManager
/// @notice Mock implementation of IPositionManager for testing purposes.
/// @dev Simplified version that stores commitments in an array, tracks nullifiers in a mapping,
///      and always returns true for root validation. Does not implement a real Merkle tree.
contract MockPositionManager is IPositionManager {
    // ──────────────────────────────────────────────────────────────────────────
    // Constants
    // ──────────────────────────────────────────────────────────────────────────

    /// @dev A fixed mock Merkle root returned by getRoot().
    bytes32 public constant MOCK_ROOT = keccak256("MOCK_MERKLE_ROOT");

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Array of all inserted note commitments.
    bytes32[] public commitments;

    /// @notice The next available leaf index (equal to the number of commitments inserted).
    uint256 public nextIndex;

    /// @notice Mapping that tracks which nullifiers have been consumed.
    mapping(bytes32 => bool) public nullifiers;

    // ──────────────────────────────────────────────────────────────────────────
    // Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc IPositionManager
    /// @dev Stores the commitment in an array and increments the index. No real Merkle tree logic.
    function insertLeaf(bytes32 commitment) external override returns (uint256 index) {
        index = nextIndex;
        commitments.push(commitment);
        nextIndex++;

        emit LeafInserted(commitment, index, MOCK_ROOT);
    }

    /// @inheritdoc IPositionManager
    /// @dev Stores each commitment and increments the index. No real Merkle tree logic.
    function insertLeaves(bytes32[] calldata _commitments) external override returns (uint256[] memory indices) {
        uint256 len = _commitments.length;
        if (len == 0) revert EmptyBatch();

        indices = new uint256[](len);
        for (uint256 i = 0; i < len; i++) {
            indices[i] = nextIndex;
            commitments.push(_commitments[i]);
            nextIndex++;
            emit LeafInserted(_commitments[i], indices[i], MOCK_ROOT);
        }
    }

    /// @inheritdoc IPositionManager
    /// @dev Marks the nullifier as consumed. Reverts if already nullified.
    function markNullified(bytes32 nullifier) external override {
        if (nullifiers[nullifier]) revert NullifierAlreadyUsed(nullifier);

        nullifiers[nullifier] = true;

        emit NullifierMarked(nullifier);
    }

    /// @inheritdoc IPositionManager
    /// @dev Always returns true for testing purposes.
    function isKnownRoot(bytes32 /* root */) external pure override returns (bool) {
        return true;
    }

    /// @inheritdoc IPositionManager
    /// @dev Checks the nullifiers mapping.
    function isNullified(bytes32 nullifier) external view override returns (bool) {
        return nullifiers[nullifier];
    }

    /// @inheritdoc IPositionManager
    /// @dev Returns a fixed constant mock root.
    function getRoot() external pure override returns (bytes32) {
        return MOCK_ROOT;
    }

    /// @inheritdoc IPositionManager
    /// @dev Returns the next available leaf index.
    function getLeafIndex() external view override returns (uint256) {
        return nextIndex;
    }
}
