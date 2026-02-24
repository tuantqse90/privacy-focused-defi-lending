// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {PositionManagerUpgradeable} from "../../src/PositionManagerUpgradeable.sol";

/// @title PositionManagerV2Mock
/// @notice Mock V2 implementation for upgrade testing. Adds a new storage variable and version getter.
contract PositionManagerV2Mock is PositionManagerUpgradeable {
    /// @notice New storage variable added in V2.
    uint256 public newV2Variable;

    /// @notice Returns the implementation version.
    function version() external pure returns (uint256) {
        return 2;
    }

    /// @notice Sets the new V2 variable.
    function setNewV2Variable(uint256 val) external onlyOwner {
        newV2Variable = val;
    }
}
