// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title LiquidationKeyRegistry
/// @notice On-chain registry for the liquidation public key used to encrypt position metadata.
/// @dev Single ECIES public key MVP, architected for N-of-M Shamir threshold upgrade.
///      Clients encrypt position metadata with the registered public key so the liquidation bot
///      can decrypt and monitor health factors.
contract LiquidationKeyRegistry is Ownable {
    // ──────────────────────────────────────────────────────────────────────────
    // Errors
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Thrown when an empty key is provided to setLiquidationKey.
    error EmptyKey();

    // ──────────────────────────────────────────────────────────────────────────
    // Events
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Emitted when the liquidation key is updated.
    /// @param newKey The new compressed secp256k1 public key.
    /// @param version The monotonically increasing key version.
    event LiquidationKeyUpdated(bytes newKey, uint256 version);

    // ──────────────────────────────────────────────────────────────────────────
    // State
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice The current liquidation public key (compressed secp256k1, 33 bytes).
    bytes public liquidationKey;

    /// @notice Monotonically increasing key version counter.
    uint256 public keyVersion;

    // ──────────────────────────────────────────────────────────────────────────
    // Constructor
    // ──────────────────────────────────────────────────────────────────────────

    /// @param _owner Address of the contract owner (multisig in production).
    constructor(address _owner) Ownable(_owner) {}

    // ──────────────────────────────────────────────────────────────────────────
    // Admin Functions
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Sets the liquidation public key.
    /// @dev Only callable by the contract owner. Increments keyVersion on each call.
    /// @param _key The new compressed secp256k1 public key (33 bytes).
    function setLiquidationKey(bytes calldata _key) external onlyOwner {
        if (_key.length == 0) revert EmptyKey();
        liquidationKey = _key;
        keyVersion++;
        emit LiquidationKeyUpdated(_key, keyVersion);
    }

    /// @notice Returns the current liquidation public key.
    /// @return The compressed secp256k1 public key bytes.
    function getLiquidationKey() external view returns (bytes memory) {
        return liquidationKey;
    }
}
