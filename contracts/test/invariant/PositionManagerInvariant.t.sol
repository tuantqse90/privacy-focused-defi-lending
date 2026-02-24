// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import "../../src/PositionManager.sol";

/// @title PMHandler
/// @notice Handler contract for PositionManager invariant testing. Routes insertLeaf calls through
///         the vault (test contract) since PositionManager enforces onlyVault access control.
contract PMHandler {
    PositionManager public pm;
    address public vault;
    uint256 public ghostInsertCount;

    constructor(PositionManager _pm, address _vault) {
        pm = _pm;
        vault = _vault;
    }

    /// @notice Inserts a leaf into the PositionManager by calling through the vault contract.
    /// @dev Only attempts insertion if the tree is not full. Increments ghostInsertCount on success.
    function insertLeaf(bytes32 commitment) external {
        if (pm.nextLeafIndex() < pm.MAX_LEAVES()) {
            (bool success,) = vault.call(abi.encodeWithSignature("insertLeaf(bytes32)", commitment));
            if (success) ghostInsertCount++;
        }
    }
}

/// @title PositionManagerInvariantTest
/// @notice Invariant tests for the PositionManager contract. Verifies core properties hold across
///         random sequences of insertions: leaf index tracking and root validity.
contract PositionManagerInvariantTest is Test {
    PositionManager pm;
    PMHandler handler;

    function setUp() public {
        pm = new PositionManager(address(this));
        handler = new PMHandler(pm, address(this));
        targetContract(address(handler));
    }

    /// @notice Forwards insertLeaf calls from the handler to the PositionManager.
    /// @dev This contract is the vault for the PositionManager, so it has the authority to insert.
    function insertLeaf(bytes32 commitment) external {
        pm.insertLeaf(commitment);
    }

    /// @notice Invariant: nextLeafIndex always equals the number of successful insertions tracked
    ///         by the handler's ghost variable.
    function invariant_leafIndex_matches_insertCount() public view {
        assertEq(pm.nextLeafIndex(), handler.ghostInsertCount());
    }

    /// @notice Invariant: the current Merkle root is always recognized as a known root.
    function invariant_currentRoot_isKnown() public view {
        assertTrue(pm.isKnownRoot(pm.currentRoot()));
    }
}
