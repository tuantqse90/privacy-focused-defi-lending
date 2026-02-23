// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title IZKVerifier
/// @notice Interface for Zero-Knowledge proof verification used by the privacy middleware.
/// @dev Each circuit (deposit, borrow, repay, withdraw, liquidate) is identified by a unique
///      circuitId and has its own verification key. Proofs are verified against the stored VK
///      and a set of public inputs.
interface IZKVerifier {
    // ──────────────────────────────────────────────────────────────────────────
    // Events
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Emitted when a verification key is set or updated for a circuit.
    /// @param circuitId The identifier of the circuit whose VK was updated.
    /// @param vkHash The keccak256 hash of the new verification key bytes.
    event VerificationKeyUpdated(uint256 indexed circuitId, bytes32 vkHash);

    /// @notice Emitted after a proof verification attempt.
    /// @param circuitId The identifier of the circuit the proof was verified against.
    /// @param result Whether the proof was valid (`true`) or invalid (`false`).
    event ProofVerified(uint256 indexed circuitId, bool result);

    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Thrown when no verification key has been set for the given circuit.
    /// @param circuitId The circuit identifier that lacks a verification key.
    error VerificationKeyNotSet(uint256 circuitId);

    /// @notice Thrown when the provided circuit identifier is not recognized.
    /// @param circuitId The invalid circuit identifier.
    error InvalidCircuitId(uint256 circuitId);

    /// @notice Thrown when a ZK proof fails verification.
    error ProofVerificationFailed();

    // ──────────────────────────────────────────────────────────────────────────
    // Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Verifies a ZK proof for the specified circuit against the provided public inputs.
    /// @dev Reverts with `VerificationKeyNotSet` if no VK is registered for `circuitId`.
    ///      Reverts with `InvalidCircuitId` if the circuit identifier is out of range.
    /// @param circuitId The identifier of the circuit to verify the proof against.
    /// @param proof The serialized ZK proof bytes (Ultraplonk/Honk format).
    /// @param publicInputs The array of public inputs to the circuit.
    /// @return True if the proof is valid, false otherwise.
    function verify(
        uint256 circuitId,
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) external view returns (bool);

    /// @notice Sets or updates the verification key for a given circuit.
    /// @dev Only callable by the contract admin. Should be protected by a timelock after
    ///      initial deployment per the project security rules.
    /// @param circuitId The identifier of the circuit to set the VK for.
    /// @param vk The serialized verification key bytes.
    function setVerificationKey(uint256 circuitId, bytes calldata vk) external;

    /// @notice Returns the verification key currently registered for a circuit.
    /// @dev Reverts with `VerificationKeyNotSet` if no VK exists for the given circuit.
    /// @param circuitId The identifier of the circuit to query.
    /// @return The serialized verification key bytes.
    function getVerificationKey(uint256 circuitId) external view returns (bytes memory);
}
