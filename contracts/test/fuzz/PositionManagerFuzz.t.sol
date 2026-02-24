// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {MockPositionManager} from "../mocks/MockPositionManager.sol";
import {IPositionManager} from "../../src/interfaces/IPositionManager.sol";

/// @title PositionManagerFuzz
/// @notice Fuzz tests for MockPositionManager (used to verify interface invariants).
contract PositionManagerFuzz is Test {
    MockPositionManager pm;

    function setUp() public {
        pm = new MockPositionManager();
    }

    /// @notice Inserting any commitment should always succeed and return monotonic indices.
    function testFuzz_insertLeaf_anyCommitment(bytes32 commitment) public {
        uint256 indexBefore = pm.nextIndex();
        uint256 returnedIndex = pm.insertLeaf(commitment);

        assertEq(returnedIndex, indexBefore);
        assertEq(pm.nextIndex(), indexBefore + 1);
        assertEq(pm.commitments(indexBefore), commitment);
    }

    /// @notice Duplicate nullifier must always revert.
    function testFuzz_duplicateNullifier_reverts(bytes32 nullifier) public {
        pm.markNullified(nullifier);
        assertTrue(pm.nullifiers(nullifier));

        vm.expectRevert(
            abi.encodeWithSelector(IPositionManager.NullifierAlreadyUsed.selector, nullifier)
        );
        pm.markNullified(nullifier);
    }

    /// @notice Random roots should always be "known" in the mock (it always returns true).
    function testFuzz_isKnownRoot_mock(bytes32 root) public view {
        assertTrue(pm.isKnownRoot(root));
    }
}
