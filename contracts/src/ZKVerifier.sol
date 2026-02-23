// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title ZKVerifier
/// @notice Manages verification keys and verifies Zero-Knowledge proofs for the privacy middleware.
/// @dev Each circuit (deposit, borrow, repay, withdraw, liquidate) is identified by a unique
///      circuitId constant. Currently uses a placeholder verification that returns true if a VK
///      is registered; the real Noir/Ultraplonk verifier will be integrated once circuit
///      compilation is finalized.
///
///      Note: The `verify` function is intentionally non-view so it can emit the `ProofVerified`
///      event. Callers should invoke it via a regular (non-static) CALL.
contract ZKVerifier is Ownable {
    // ──────────────────────────────────────────────────────────────────────────
    // Circuit ID Constants
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Circuit identifier for the deposit proof.
    uint256 public constant CIRCUIT_DEPOSIT = 0;

    /// @notice Circuit identifier for the borrow proof.
    uint256 public constant CIRCUIT_BORROW = 1;

    /// @notice Circuit identifier for the repay proof.
    uint256 public constant CIRCUIT_REPAY = 2;

    /// @notice Circuit identifier for the withdraw proof.
    uint256 public constant CIRCUIT_WITHDRAW = 3;

    /// @notice Circuit identifier for the liquidate proof.
    uint256 public constant CIRCUIT_LIQUIDATE = 4;

    /// @notice Total number of supported circuits.
    uint256 public constant NUM_CIRCUITS = 5;

    // ──────────────────────────────────────────────────────────────────────────
    // Events
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Emitted when a verification key is set or updated for a circuit.
    /// @param circuitId The identifier of the circuit whose VK was updated.
    /// @param vkHash The keccak256 hash of the new verification key bytes.
    event VerificationKeyUpdated(uint256 indexed circuitId, bytes32 vkHash);

    /// @notice Emitted after a proof is successfully verified.
    /// @param circuitId The identifier of the circuit the proof was verified against.
    /// @param result Whether the proof was valid (`true`) or invalid (`false`).
    event ProofVerified(uint256 indexed circuitId, bool result);

    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Thrown when no verification key has been set for the given circuit.
    /// @param circuitId The circuit identifier that lacks a verification key.
    error VerificationKeyNotSet(uint256 circuitId);

    /// @notice Thrown when the provided circuit identifier is not recognized (>= NUM_CIRCUITS).
    /// @param circuitId The invalid circuit identifier.
    error InvalidCircuitId(uint256 circuitId);

    /// @notice Thrown when a ZK proof fails verification.
    error ProofVerificationFailed();

    /// @notice Thrown when the number of public inputs does not match the expected count for a circuit.
    /// @param circuitId The circuit identifier.
    /// @param expected The expected number of public inputs.
    /// @param actual The actual number of public inputs provided.
    error InvalidPublicInputCount(uint256 circuitId, uint256 expected, uint256 actual);

    // ──────────────────────────────────────────────────────────────────────────
    // Public Input Count Constants
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Expected number of public inputs for the deposit circuit.
    uint256 internal constant DEPOSIT_PI_COUNT = 4;

    /// @notice Expected number of public inputs for the borrow circuit.
    uint256 internal constant BORROW_PI_COUNT = 11;

    /// @notice Expected number of public inputs for the repay circuit.
    uint256 internal constant REPAY_PI_COUNT = 7;

    /// @notice Expected number of public inputs for the withdraw circuit.
    uint256 internal constant WITHDRAW_PI_COUNT = 12;

    /// @notice Expected number of public inputs for the liquidate circuit.
    uint256 internal constant LIQUIDATE_PI_COUNT = 12;

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Mapping from circuit ID to the serialized verification key bytes.
    mapping(uint256 => bytes) public verificationKeys;

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Deploys the ZKVerifier and sets the initial owner.
    /// @param _owner The address that will own this contract and manage verification keys.
    constructor(address _owner) Ownable(_owner) {}

    // ──────────────────────────────────────────────────────────────────────────
    // External Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Verifies a ZK proof for the specified circuit against the provided public inputs.
    /// @dev PLACEHOLDER IMPLEMENTATION: Returns true if a verification key is registered for the
    ///      circuit. Will be replaced with actual Noir/Ultraplonk proof verification once the
    ///      verifier contracts are generated via `nargo codegen-verifier`.
    ///      This function is non-view to allow emitting the `ProofVerified` event.
    /// @param circuitId The identifier of the circuit to verify the proof against.
    /// @param proof The serialized ZK proof bytes (Ultraplonk/Honk format).
    /// @param publicInputs The array of public inputs to the circuit.
    /// @return True if the proof is valid, false otherwise.
    function verify(
        uint256 circuitId,
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) external returns (bool) {
        if (circuitId >= NUM_CIRCUITS) revert InvalidCircuitId(circuitId);
        if (verificationKeys[circuitId].length == 0) revert VerificationKeyNotSet(circuitId);

        // Validate public input count per circuit
        uint256 expectedCount = _expectedPublicInputCount(circuitId);
        if (publicInputs.length != expectedCount) {
            revert InvalidPublicInputCount(circuitId, expectedCount, publicInputs.length);
        }

        // PLACEHOLDER: Real verification logic will be integrated here.
        // The actual implementation will:
        //   1. Deserialize the proof
        //   2. Load the verification key
        //   3. Run the Ultraplonk/Honk pairing check with public inputs
        // For now, any non-empty proof with a registered VK passes.
        bool result = proof.length > 0 && publicInputs.length > 0;

        emit ProofVerified(circuitId, result);

        return result;
    }

    /// @notice Sets or updates the verification key for a given circuit.
    /// @dev Only callable by the contract owner. After initial deployment, this should be
    ///      protected by a timelock (7-day minimum) per the project security rules.
    /// @param circuitId The identifier of the circuit to set the VK for (must be < NUM_CIRCUITS).
    /// @param vk The serialized verification key bytes.
    function setVerificationKey(uint256 circuitId, bytes calldata vk) external onlyOwner {
        if (circuitId >= NUM_CIRCUITS) revert InvalidCircuitId(circuitId);

        verificationKeys[circuitId] = vk;

        emit VerificationKeyUpdated(circuitId, keccak256(vk));
    }

    /// @notice Returns the verification key currently registered for a circuit.
    /// @dev Reverts with `VerificationKeyNotSet` if no VK exists for the given circuit.
    /// @param circuitId The identifier of the circuit to query.
    /// @return The serialized verification key bytes.
    function getVerificationKey(uint256 circuitId) external view returns (bytes memory) {
        if (verificationKeys[circuitId].length == 0) revert VerificationKeyNotSet(circuitId);
        return verificationKeys[circuitId];
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Internal Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Returns the expected number of public inputs for a given circuit.
    /// @param circuitId The circuit identifier.
    /// @return The expected public input count.
    function _expectedPublicInputCount(uint256 circuitId) internal pure returns (uint256) {
        if (circuitId == CIRCUIT_DEPOSIT) return DEPOSIT_PI_COUNT;
        if (circuitId == CIRCUIT_BORROW) return BORROW_PI_COUNT;
        if (circuitId == CIRCUIT_REPAY) return REPAY_PI_COUNT;
        if (circuitId == CIRCUIT_WITHDRAW) return WITHDRAW_PI_COUNT;
        if (circuitId == CIRCUIT_LIQUIDATE) return LIQUIDATE_PI_COUNT;
        revert InvalidCircuitId(circuitId);
    }
}
