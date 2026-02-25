// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ICircuitVerifier} from "./interfaces/ICircuitVerifier.sol";

/// @title ZKVerifier
/// @notice Routes ZK proof verification to per-circuit Noir-generated verifier contracts.
/// @dev Each circuit (deposit, borrow, repay, withdraw, liquidate) is identified by a unique
///      circuitId constant. When a circuit verifier is registered via `setCircuitVerifier()`,
///      proof verification is delegated to that contract via staticcall. If no circuit verifier
///      is set, falls back to the legacy VK-based placeholder (returns true for any non-empty
///      proof with a registered VK).
///
///      Architecture:
///        PrivacyVault -> ZKVerifier.verify(circuitId, proof, pis)
///                            | lookup circuitVerifiers[circuitId]
///                            | staticcall
///                        DepositVerifier.verify(proof, pis)  <- Noir-generated, VK in bytecode
contract ZKVerifier is Ownable {
    // --------------------------------------------------------------------------
    // Circuit ID Constants
    // --------------------------------------------------------------------------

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

    // --------------------------------------------------------------------------
    // Events
    // --------------------------------------------------------------------------

    /// @notice Emitted when a verification key is set or updated for a circuit.
    /// @param circuitId The identifier of the circuit whose VK was updated.
    /// @param vkHash The keccak256 hash of the new verification key bytes.
    event VerificationKeyUpdated(uint256 indexed circuitId, bytes32 vkHash);

    /// @notice Emitted after a proof is successfully verified.
    /// @param circuitId The identifier of the circuit the proof was verified against.
    /// @param result Whether the proof was valid (`true`) or invalid (`false`).
    event ProofVerified(uint256 indexed circuitId, bool result);

    /// @notice Emitted when a per-circuit verifier contract is set or updated.
    /// @param circuitId The circuit identifier.
    /// @param verifier The address of the new verifier contract.
    event CircuitVerifierUpdated(uint256 indexed circuitId, address verifier);

    // --------------------------------------------------------------------------
    // Errors
    // --------------------------------------------------------------------------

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

    /// @notice Thrown when no circuit verifier is set and no fallback VK exists.
    /// @param circuitId The circuit identifier.
    error CircuitVerifierNotSet(uint256 circuitId);

    // --------------------------------------------------------------------------
    // Public Input Count Constants
    // --------------------------------------------------------------------------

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

    // --------------------------------------------------------------------------
    // State
    // --------------------------------------------------------------------------

    /// @notice Mapping from circuit ID to the serialized verification key bytes (legacy fallback).
    mapping(uint256 => bytes) public verificationKeys;

    /// @notice Mapping from circuit ID to per-circuit Noir-generated verifier contract address.
    mapping(uint256 => address) public circuitVerifiers;

    // --------------------------------------------------------------------------
    // Constructor
    // --------------------------------------------------------------------------

    /// @notice Deploys the ZKVerifier and sets the initial owner.
    /// @param _owner The address that will own this contract and manage verification keys.
    constructor(address _owner) Ownable(_owner) {}

    // --------------------------------------------------------------------------
    // External Functions
    // --------------------------------------------------------------------------

    /// @notice Verifies a ZK proof for the specified circuit against the provided public inputs.
    /// @dev If a circuit verifier is registered, delegates via staticcall to the Noir-generated
    ///      verifier contract. Otherwise, falls back to the legacy placeholder (returns true if
    ///      a VK is registered and proof is non-empty).
    /// @param circuitId The identifier of the circuit to verify the proof against.
    /// @param proof The serialized ZK proof bytes (Ultraplonk format).
    /// @param publicInputs The array of public inputs to the circuit.
    /// @return True if the proof is valid, false otherwise.
    function verify(
        uint256 circuitId,
        bytes calldata proof,
        bytes32[] calldata publicInputs
    ) external returns (bool) {
        if (circuitId >= NUM_CIRCUITS) revert InvalidCircuitId(circuitId);

        // Validate public input count per circuit
        uint256 expectedCount = _expectedPublicInputCount(circuitId);
        if (publicInputs.length != expectedCount) {
            revert InvalidPublicInputCount(circuitId, expectedCount, publicInputs.length);
        }

        bool result;

        address verifier = circuitVerifiers[circuitId];
        if (verifier != address(0)) {
            // Route to Noir-generated per-circuit verifier
            result = ICircuitVerifier(verifier).verify(proof, publicInputs);
        } else {
            // Legacy fallback: placeholder verification (VK must be registered)
            if (verificationKeys[circuitId].length == 0) revert VerificationKeyNotSet(circuitId);
            result = proof.length > 0 && publicInputs.length > 0;
        }

        emit ProofVerified(circuitId, result);

        return result;
    }

    /// @notice Sets the per-circuit verifier contract address for a given circuit.
    /// @dev Only callable by the contract owner. The verifier contract must implement
    ///      ICircuitVerifier (i.e., have a verify(bytes,bytes32[]) function).
    /// @param circuitId The identifier of the circuit (must be < NUM_CIRCUITS).
    /// @param verifier The address of the Noir-generated verifier contract.
    function setCircuitVerifier(uint256 circuitId, address verifier) external onlyOwner {
        if (circuitId >= NUM_CIRCUITS) revert InvalidCircuitId(circuitId);

        circuitVerifiers[circuitId] = verifier;

        emit CircuitVerifierUpdated(circuitId, verifier);
    }

    /// @notice Sets or updates the verification key for a given circuit (legacy fallback).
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

    /// @notice Checks whether all circuit verifier contracts have been set.
    /// @dev Returns false if any circuitVerifiers[i] is address(0) for i in [0, NUM_CIRCUITS).
    ///      Used by mainnet deployment scripts to enforce real verifier deployment.
    /// @return True if all circuit verifiers are set, false otherwise.
    function allCircuitVerifiersSet() external view returns (bool) {
        for (uint256 i = 0; i < NUM_CIRCUITS; i++) {
            if (circuitVerifiers[i] == address(0)) return false;
        }
        return true;
    }

    // --------------------------------------------------------------------------
    // Internal Functions
    // --------------------------------------------------------------------------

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
