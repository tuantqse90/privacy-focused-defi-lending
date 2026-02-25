// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/// @title IPositionManager
/// @notice Interface for the incremental Merkle tree that tracks note commitments and nullifiers.
/// @dev Implements a depth-20 append-only Merkle tree using Pedersen hashes. Notes follow a
///      UTXO model: they are inserted as commitments and consumed by marking their nullifier.
///      The last 100 roots are cached to support concurrent proof validation.
interface IPositionManager {
    // ──────────────────────────────────────────────────────────────────────────
    // Events
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Emitted when a new leaf (note commitment) is inserted into the Merkle tree.
    /// @param commitment The note commitment that was inserted.
    /// @param index The leaf index at which the commitment was inserted.
    /// @param newRoot The new Merkle root after insertion.
    event LeafInserted(bytes32 indexed commitment, uint256 index, bytes32 newRoot);

    /// @notice Emitted when a nullifier is marked as used, consuming the corresponding note.
    /// @param nullifier The nullifier that was marked.
    event NullifierMarked(bytes32 indexed nullifier);

    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Thrown when the Merkle tree has reached its maximum capacity (2^20 leaves).
    error TreeFull();

    /// @notice Thrown when an empty batch is passed to insertLeaves.
    error EmptyBatch();

    /// @notice Thrown when attempting to mark a nullifier that has already been used.
    /// @param nullifier The nullifier that was already consumed.
    error NullifierAlreadyUsed(bytes32 nullifier);

    /// @notice Thrown when a function restricted to the PrivacyVault is called by another address.
    error OnlyVault();

    /// @notice Thrown when a provided Merkle root is not among the cached known roots.
    /// @param root The unrecognized Merkle root.
    error RootNotKnown(bytes32 root);

    // ──────────────────────────────────────────────────────────────────────────
    // Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Inserts a new note commitment as a leaf in the Merkle tree.
    /// @dev Only callable by the PrivacyVault. Reverts with `TreeFull` if the tree has
    ///      reached its maximum capacity. Emits `LeafInserted` on success.
    /// @param commitment The note commitment to insert (hash of note data).
    /// @return index The leaf index at which the commitment was inserted.
    function insertLeaf(bytes32 commitment) external returns (uint256 index);

    /// @notice Inserts multiple note commitments as leaves in a single call.
    /// @dev Only callable by the PrivacyVault. Only the final Merkle root is stored in
    ///      root history (intermediate roots are transient). Emits `LeafInserted` per commitment.
    /// @param commitments Array of note commitments to insert.
    /// @return indices Array of leaf indices at which each commitment was inserted.
    function insertLeaves(bytes32[] calldata commitments) external returns (uint256[] memory indices);

    /// @notice Marks a nullifier as used, preventing the corresponding note from being spent again.
    /// @dev Only callable by the PrivacyVault. Reverts with `NullifierAlreadyUsed` if the
    ///      nullifier was previously consumed. Emits `NullifierMarked` on success.
    /// @param nullifier The nullifier to mark as consumed.
    function markNullified(bytes32 nullifier) external;

    /// @notice Checks whether a given Merkle root is among the cached known roots.
    /// @dev The contract caches the last 100 roots to allow concurrent proof validation.
    /// @param root The Merkle root to check.
    /// @return True if the root is recognized, false otherwise.
    function isKnownRoot(bytes32 root) external view returns (bool);

    /// @notice Checks whether a nullifier has already been marked as used.
    /// @param nullifier The nullifier to query.
    /// @return True if the nullifier has been consumed, false otherwise.
    function isNullified(bytes32 nullifier) external view returns (bool);

    /// @notice Returns the current Merkle root of the tree.
    /// @return The current root hash.
    function getRoot() external view returns (bytes32);

    /// @notice Returns the next available leaf index (i.e., the number of leaves inserted so far).
    /// @return The next leaf index.
    function getLeafIndex() external view returns (uint256);
}
