// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IZKVerifier} from "../../src/interfaces/IZKVerifier.sol";

/// @title MockZKVerifier
/// @notice Mock implementation of IZKVerifier for testing purposes.
/// @dev Always returns true for verification. Stores and retrieves verification keys.
contract MockZKVerifier is IZKVerifier {
    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Mapping from circuit ID to its stored verification key bytes.
    mapping(uint256 => bytes) private _verificationKeys;

    /// @notice Tracks whether a verification key has been set for a given circuit ID.
    mapping(uint256 => bool) private _vkIsSet;

    // ──────────────────────────────────────────────────────────────────────────
    // Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @inheritdoc IZKVerifier
    /// @dev Always returns true regardless of proof content. For testing only.
    function verify(
        uint256 /* circuitId */,
        bytes calldata /* proof */,
        bytes32[] calldata /* publicInputs */
    ) external pure override returns (bool) {
        return true;
    }

    /// @inheritdoc IZKVerifier
    /// @dev Stores the verification key for the given circuit ID without access control.
    function setVerificationKey(uint256 circuitId, bytes calldata vk) external override {
        _verificationKeys[circuitId] = vk;
        _vkIsSet[circuitId] = true;

        emit VerificationKeyUpdated(circuitId, keccak256(vk));
    }

    /// @inheritdoc IZKVerifier
    /// @dev Reverts if no verification key has been set for the given circuit ID.
    function getVerificationKey(uint256 circuitId) external view override returns (bytes memory) {
        if (!_vkIsSet[circuitId]) revert VerificationKeyNotSet(circuitId);
        return _verificationKeys[circuitId];
    }
}
