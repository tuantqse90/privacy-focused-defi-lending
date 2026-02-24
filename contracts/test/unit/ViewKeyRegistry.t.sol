// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../../src/ViewKeyRegistry.sol";

contract ViewKeyRegistryTest is Test {
    ViewKeyRegistry public registry;

    address public owner = address(0xAAA);
    address public alice = address(0xBBB);
    address public bob = address(0xCCC);
    address public auditor = address(0xDDD);

    bytes32 constant VIEW_KEY_1 = bytes32(uint256(1));
    bytes32 constant VIEW_KEY_2 = bytes32(uint256(2));
    bytes32 constant COMMITMENT_1 = keccak256("commitment-1");
    bytes32 constant COMMITMENT_2 = keccak256("commitment-2");
    bytes32 constant SCOPE_HASH = keccak256(abi.encodePacked(address(0x1234), uint256(100), uint256(200)));

    function setUp() public {
        registry = new ViewKeyRegistry(owner);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Depositor Registration
    // ──────────────────────────────────────────────────────────────────────────

    function test_registerDepositor() public {
        vm.prank(alice);
        registry.registerDepositor(COMMITMENT_1);

        assertEq(registry.noteDepositor(COMMITMENT_1), alice);
    }

    function test_registerDepositor_emitsEvent() public {
        vm.prank(alice);
        vm.expectEmit(true, true, false, false);
        emit ViewKeyRegistry.DepositorRegistered(COMMITMENT_1, alice);
        registry.registerDepositor(COMMITMENT_1);
    }

    function test_registerDepositor_revertIfAlreadyRegistered() public {
        vm.prank(alice);
        registry.registerDepositor(COMMITMENT_1);

        vm.prank(bob);
        vm.expectRevert(ViewKeyRegistry.DepositorAlreadyRegistered.selector);
        registry.registerDepositor(COMMITMENT_1);
    }

    function test_registerDepositor_differentCommitments() public {
        vm.prank(alice);
        registry.registerDepositor(COMMITMENT_1);

        vm.prank(bob);
        registry.registerDepositor(COMMITMENT_2);

        assertEq(registry.noteDepositor(COMMITMENT_1), alice);
        assertEq(registry.noteDepositor(COMMITMENT_2), bob);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // View Key Registration
    // ──────────────────────────────────────────────────────────────────────────

    function test_registerViewKey_full() public {
        vm.prank(alice);
        uint256 keyIndex = registry.registerViewKey(
            VIEW_KEY_1,
            ViewKeyRegistry.ViewKeyType.FULL,
            0,
            0,
            bytes32(0)
        );

        assertEq(keyIndex, 0);
        assertEq(registry.getViewKeyCount(alice), 1);

        ViewKeyRegistry.ViewKeyRegistration[] memory keys = registry.getViewKeys(alice);
        assertEq(keys.length, 1);
        assertEq(keys[0].viewKeyPublicKey, VIEW_KEY_1);
        assertTrue(keys[0].active);
        assertEq(uint256(keys[0].keyType), uint256(ViewKeyRegistry.ViewKeyType.FULL));
    }

    function test_registerViewKey_scoped() public {
        uint256 start = block.timestamp;
        uint256 end = start + 365 days;

        vm.prank(alice);
        uint256 keyIndex = registry.registerViewKey(
            VIEW_KEY_1,
            ViewKeyRegistry.ViewKeyType.SCOPED,
            start,
            end,
            SCOPE_HASH
        );

        assertEq(keyIndex, 0);
        ViewKeyRegistry.ViewKeyRegistration[] memory keys = registry.getViewKeys(alice);
        assertEq(keys[0].validFrom, start);
        assertEq(keys[0].validUntil, end);
        assertEq(keys[0].scopeHash, SCOPE_HASH);
        assertEq(uint256(keys[0].keyType), uint256(ViewKeyRegistry.ViewKeyType.SCOPED));
    }

    function test_registerViewKey_emitsEvent() public {
        vm.prank(alice);
        vm.expectEmit(true, true, false, true);
        emit ViewKeyRegistry.ViewKeyRegistered(alice, VIEW_KEY_1, ViewKeyRegistry.ViewKeyType.FULL, 0);
        registry.registerViewKey(VIEW_KEY_1, ViewKeyRegistry.ViewKeyType.FULL, 0, 0, bytes32(0));
    }

    function test_registerViewKey_revertOnEmptyKey() public {
        vm.prank(alice);
        vm.expectRevert(ViewKeyRegistry.EmptyViewKey.selector);
        registry.registerViewKey(bytes32(0), ViewKeyRegistry.ViewKeyType.FULL, 0, 0, bytes32(0));
    }

    function test_registerViewKey_revertOnInvalidTimeRange() public {
        vm.prank(alice);
        vm.expectRevert(ViewKeyRegistry.InvalidTimeRange.selector);
        registry.registerViewKey(VIEW_KEY_1, ViewKeyRegistry.ViewKeyType.SCOPED, 200, 100, bytes32(0));
    }

    function test_registerViewKey_multipleKeys() public {
        vm.startPrank(alice);
        registry.registerViewKey(VIEW_KEY_1, ViewKeyRegistry.ViewKeyType.FULL, 0, 0, bytes32(0));
        registry.registerViewKey(VIEW_KEY_2, ViewKeyRegistry.ViewKeyType.SCOPED, 0, 1000, SCOPE_HASH);
        vm.stopPrank();

        assertEq(registry.getViewKeyCount(alice), 2);
        ViewKeyRegistry.ViewKeyRegistration[] memory keys = registry.getViewKeys(alice);
        assertEq(keys[0].viewKeyPublicKey, VIEW_KEY_1);
        assertEq(keys[1].viewKeyPublicKey, VIEW_KEY_2);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // View Key Revocation
    // ──────────────────────────────────────────────────────────────────────────

    function test_revokeViewKey() public {
        vm.startPrank(alice);
        registry.registerViewKey(VIEW_KEY_1, ViewKeyRegistry.ViewKeyType.FULL, 0, 0, bytes32(0));
        registry.revokeViewKey(0);
        vm.stopPrank();

        ViewKeyRegistry.ViewKeyRegistration[] memory keys = registry.getViewKeys(alice);
        assertFalse(keys[0].active);
    }

    function test_revokeViewKey_emitsEvent() public {
        vm.startPrank(alice);
        registry.registerViewKey(VIEW_KEY_1, ViewKeyRegistry.ViewKeyType.FULL, 0, 0, bytes32(0));

        vm.expectEmit(true, true, false, false);
        emit ViewKeyRegistry.ViewKeyRevoked(alice, 0);
        registry.revokeViewKey(0);
        vm.stopPrank();
    }

    function test_revokeViewKey_revertOnNotFound() public {
        vm.prank(alice);
        vm.expectRevert(ViewKeyRegistry.ViewKeyNotFound.selector);
        registry.revokeViewKey(0);
    }

    function test_revokeViewKey_revertOnAlreadyRevoked() public {
        vm.startPrank(alice);
        registry.registerViewKey(VIEW_KEY_1, ViewKeyRegistry.ViewKeyType.FULL, 0, 0, bytes32(0));
        registry.revokeViewKey(0);

        vm.expectRevert(ViewKeyRegistry.ViewKeyAlreadyRevoked.selector);
        registry.revokeViewKey(0);
        vm.stopPrank();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Active View Keys Filter
    // ──────────────────────────────────────────────────────────────────────────

    function test_getActiveViewKeys() public {
        vm.startPrank(alice);
        registry.registerViewKey(VIEW_KEY_1, ViewKeyRegistry.ViewKeyType.FULL, 0, 0, bytes32(0));
        registry.registerViewKey(VIEW_KEY_2, ViewKeyRegistry.ViewKeyType.SCOPED, 0, 1000, SCOPE_HASH);
        registry.revokeViewKey(0); // Revoke first key
        vm.stopPrank();

        ViewKeyRegistry.ViewKeyRegistration[] memory activeKeys = registry.getActiveViewKeys(alice);
        assertEq(activeKeys.length, 1);
        assertEq(activeKeys[0].viewKeyPublicKey, VIEW_KEY_2);
    }

    function test_getActiveViewKeys_empty() public view {
        ViewKeyRegistry.ViewKeyRegistration[] memory activeKeys = registry.getActiveViewKeys(alice);
        assertEq(activeKeys.length, 0);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Delegation
    // ──────────────────────────────────────────────────────────────────────────

    function test_delegateViewKey() public {
        vm.prank(alice);
        uint256 delegationIndex = registry.delegateViewKey(auditor, VIEW_KEY_1, 0);

        assertEq(delegationIndex, 0);

        ViewKeyRegistry.ViewKeyDelegation[] memory delegations = registry.getDelegations(alice);
        assertEq(delegations.length, 1);
        assertEq(delegations[0].depositor, alice);
        assertEq(delegations[0].auditor, auditor);
        assertEq(delegations[0].viewKeyPublicKey, VIEW_KEY_1);
        assertTrue(delegations[0].active);
    }

    function test_delegateViewKey_emitsEvent() public {
        vm.prank(alice);
        vm.expectEmit(true, true, false, true);
        emit ViewKeyRegistry.ViewKeyDelegated(alice, auditor, VIEW_KEY_1, 0);
        registry.delegateViewKey(auditor, VIEW_KEY_1, 0);
    }

    function test_delegateViewKey_revertOnEmptyKey() public {
        vm.prank(alice);
        vm.expectRevert(ViewKeyRegistry.EmptyViewKey.selector);
        registry.delegateViewKey(auditor, bytes32(0), 0);
    }

    function test_getAuditorDelegations() public {
        vm.prank(alice);
        registry.delegateViewKey(auditor, VIEW_KEY_1, 0);

        vm.prank(bob);
        registry.delegateViewKey(auditor, VIEW_KEY_2, 0);

        ViewKeyRegistry.ViewKeyDelegation[] memory auditorDelegations = registry.getAuditorDelegations(auditor);
        assertEq(auditorDelegations.length, 2);
        assertEq(auditorDelegations[0].depositor, alice);
        assertEq(auditorDelegations[1].depositor, bob);
    }

    function test_delegateViewKey_withExpiry() public {
        uint256 expiry = block.timestamp + 30 days;

        vm.prank(alice);
        registry.delegateViewKey(auditor, VIEW_KEY_1, expiry);

        ViewKeyRegistry.ViewKeyDelegation[] memory delegations = registry.getDelegations(alice);
        assertEq(delegations[0].expiresAt, expiry);
    }
}
