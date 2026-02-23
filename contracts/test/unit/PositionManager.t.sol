// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../../src/PositionManager.sol";

contract PositionManagerTest is Test {
    PositionManager pm;
    address vault = address(this); // test contract acts as vault

    function setUp() public {
        pm = new PositionManager(vault);
    }

    /// @notice Inserting the first leaf should return index 0 and advance nextLeafIndex to 1.
    function test_insertLeaf_firstLeaf() public {
        bytes32 commitment = bytes32(uint256(1));
        uint256 index = pm.insertLeaf(commitment);

        assertEq(index, 0, "First leaf index should be 0");
        assertEq(pm.nextLeafIndex(), 1, "nextLeafIndex should be 1 after one insertion");
    }

    /// @notice Inserting two different leaves should produce different Merkle roots.
    function test_insertLeaf_multipleLeaves_rootChanges() public {
        bytes32 leaf1 = bytes32(uint256(1));
        bytes32 leaf2 = bytes32(uint256(2));

        pm.insertLeaf(leaf1);
        bytes32 rootAfterFirst = pm.currentRoot();

        pm.insertLeaf(leaf2);
        bytes32 rootAfterSecond = pm.currentRoot();

        assertTrue(rootAfterFirst != rootAfterSecond, "Root should change after inserting a second leaf");
    }

    /// @notice insertLeaf should revert with OnlyVault when called by a non-vault address.
    function test_insertLeaf_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(IPositionManager.OnlyVault.selector);
        pm.insertLeaf(bytes32(uint256(1)));
    }

    /// @notice markNullified should mark a nullifier as used, queryable via isNullified.
    function test_markNullified_success() public {
        bytes32 nullifier = bytes32(uint256(42));

        assertFalse(pm.isNullified(nullifier), "Nullifier should not be used initially");

        pm.markNullified(nullifier);

        assertTrue(pm.isNullified(nullifier), "Nullifier should be marked as used");
    }

    /// @notice Marking the same nullifier twice should revert with NullifierAlreadyUsed.
    function test_markNullified_revert_doubleNullify() public {
        bytes32 nullifier = bytes32(uint256(42));

        pm.markNullified(nullifier);

        vm.expectRevert(abi.encodeWithSelector(IPositionManager.NullifierAlreadyUsed.selector, nullifier));
        pm.markNullified(nullifier);
    }

    /// @notice After inserting a leaf, the currentRoot should be recognized as a known root.
    function test_isKnownRoot_recentRoot_returnsTrue() public {
        pm.insertLeaf(bytes32(uint256(1)));
        bytes32 root = pm.currentRoot();

        assertTrue(pm.isKnownRoot(root), "Current root should be a known root");
    }

    /// @notice A random root that was never part of the tree should not be recognized.
    function test_isKnownRoot_unknownRoot_returnsFalse() public {
        bytes32 unknownRoot = bytes32(uint256(0xdead));

        assertFalse(pm.isKnownRoot(unknownRoot), "Random root should not be known");
    }

    /// @notice After 101 insertions, the initial root (stored at buffer index 0) should have been
    ///         overwritten by the circular buffer, so isKnownRoot returns false for it. The latest
    ///         root should still be known.
    function test_rootHistory_circularBuffer() public {
        // Save the initial root before any insertions.
        bytes32 initialRoot = pm.currentRoot();
        assertTrue(pm.isKnownRoot(initialRoot), "Initial root should be known before insertions");

        // Insert 101 leaves to wrap the circular buffer (size = 100).
        // The initial root occupies slot 0. After 100 insertions, slot 0 is overwritten.
        // After 101 insertions, we are well past the overwrite point.
        for (uint256 i = 1; i <= 101; i++) {
            pm.insertLeaf(bytes32(i));
        }

        assertFalse(pm.isKnownRoot(initialRoot), "Initial root should have been evicted from history");

        bytes32 latestRoot = pm.currentRoot();
        assertTrue(pm.isKnownRoot(latestRoot), "Latest root should still be known");
    }
}
