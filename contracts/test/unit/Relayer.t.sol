// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import "../../src/Relayer.sol";

/// @dev Minimal mock vault that accepts any call without reverting.
contract MockVault {
    fallback() external payable {}
    receive() external payable {}
}

contract RelayerTest is Test {
    Relayer relayer;
    address owner = address(this);
    address relayerAddr = address(0x10);
    address nonRelayer = address(0x20);
    address mockVault;

    uint256 OP_BORROW;

    function setUp() public {
        mockVault = address(new MockVault());
        relayer = new Relayer(mockVault, owner);
        relayer.addRelayer(relayerAddr);

        // Cache constant to avoid external calls consuming vm.prank
        OP_BORROW = relayer.OP_BORROW();
    }

    // ──────────────────────────────────────────────────────────────────────────
    // addRelayer Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_addRelayer_success() public {
        address newRelayer = address(0x30);
        relayer.addRelayer(newRelayer);
        assertTrue(relayer.authorizedRelayers(newRelayer), "New relayer should be authorized");
    }

    // ──────────────────────────────────────────────────────────────────────────
    // relay Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_relay_revert_unauthorizedRelayer() public {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](6);
        bytes32 nonce = keccak256("nonce1");

        vm.expectRevert(Relayer.UnauthorizedRelayer.selector);
        vm.prank(nonRelayer);
        relayer.relay(OP_BORROW, proof, publicInputs, nonce);
    }

    function test_relay_revert_nonceReuse() public {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](6);
        bytes32 nonce = keccak256("nonce_replay");

        // First relay should succeed (MockVault accepts anything)
        vm.prank(relayerAddr);
        relayer.relay(OP_BORROW, proof, publicInputs, nonce);

        // Second relay with the same nonce should revert
        vm.expectRevert(Relayer.RelayNonceAlreadyUsed.selector);
        vm.prank(relayerAddr);
        relayer.relay(OP_BORROW, proof, publicInputs, nonce);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // setMinFee Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_setMinFee_updatesCorrectly() public {
        uint256 newFee = 0.01 ether;
        relayer.setMinFee(OP_BORROW, newFee);
        assertEq(relayer.minFees(OP_BORROW), newFee, "Min fee for OP_BORROW should be updated");
    }
}
