// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {Relayer} from "../../src/Relayer.sol";

/// @title RelayerFuzz
/// @notice Fuzz tests for Relayer access control and nonce replay protection.
contract RelayerFuzz is Test {
    Relayer relayer;
    address owner = address(this);
    address vault = address(0xCAFE);

    function setUp() public {
        relayer = new Relayer(vault, owner);
    }

    /// @notice Unauthorized addresses must always be rejected.
    function testFuzz_unauthorized_reverts(address caller) public {
        vm.assume(caller != address(0));
        vm.assume(!relayer.authorizedRelayers(caller));

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        bytes32 nonce = keccak256(abi.encodePacked(caller, block.timestamp));

        vm.prank(caller);
        vm.expectRevert(Relayer.UnauthorizedRelayer.selector);
        relayer.relay(1, proof, publicInputs, nonce);
    }

    /// @notice Reusing a nonce must always revert even for authorized relayers.
    function testFuzz_nonceReuse_reverts(bytes32 nonce) public {
        relayer.addRelayer(address(this));

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);

        // First relay — will fail at vault.call level but nonce is consumed
        // We can't easily make it succeed without a real vault, so we expect RelayFailed
        // But the nonce should be marked as used even if the vault call fails
        try relayer.relay(1, proof, publicInputs, nonce) {} catch {}

        // The nonce should be consumed regardless
        assertTrue(relayer.usedRelayNonces(nonce));

        // Second attempt with same nonce should revert
        vm.expectRevert(Relayer.RelayNonceAlreadyUsed.selector);
        relayer.relay(1, proof, publicInputs, nonce);
    }
}
