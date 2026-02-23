// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../../src/ZKVerifier.sol";

contract ZKVerifierTest is Test {
    ZKVerifier verifier;
    address owner = address(this);

    function setUp() public {
        verifier = new ZKVerifier(owner);
    }

    /// @notice Setting a verification key for CIRCUIT_DEPOSIT should allow retrieving it.
    function test_setVerificationKey_success() public {
        bytes memory vk = hex"aabbccdd";
        verifier.setVerificationKey(0, vk);

        bytes memory retrieved = verifier.getVerificationKey(0);
        assertEq(keccak256(retrieved), keccak256(vk), "Retrieved VK should match the one that was set");
    }

    /// @notice A non-owner should not be able to set a verification key.
    function test_setVerificationKey_revert_unauthorized() public {
        address nonOwner = address(0x1234);
        bytes memory vk = hex"aabbccdd";

        vm.prank(nonOwner);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, nonOwner));
        verifier.setVerificationKey(0, vk);
    }

    /// @notice verify should return true when a VK is set and valid proof/inputs are provided.
    function test_verify_returnsTrue() public {
        // Set VK for deposit circuit (id=0)
        verifier.setVerificationKey(0, hex"aabbccdd");

        // Prepare dummy proof and public inputs (deposit requires 4 PIs)
        bytes memory proof = hex"1122334455";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bool result = verifier.verify(0, proof, publicInputs);
        assertTrue(result, "verify should return true with valid VK and non-empty proof/inputs");
    }

    /// @notice verify should revert with VerificationKeyNotSet when no VK is registered for the circuit.
    function test_verify_revert_noVK() public {
        bytes memory proof = hex"1122334455";
        bytes32[] memory publicInputs = new bytes32[](11);
        for (uint256 i = 0; i < 11; i++) {
            publicInputs[i] = bytes32(uint256(i + 1));
        }

        vm.expectRevert(abi.encodeWithSelector(ZKVerifier.VerificationKeyNotSet.selector, uint256(1)));
        verifier.verify(1, proof, publicInputs);
    }

    /// @notice Setting a VK for an invalid circuitId (>= NUM_CIRCUITS) should revert.
    function test_setVerificationKey_revert_invalidCircuitId() public {
        bytes memory vk = hex"aabbccdd";

        vm.expectRevert(abi.encodeWithSelector(ZKVerifier.InvalidCircuitId.selector, uint256(99)));
        verifier.setVerificationKey(99, vk);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Public Input Count Validation Tests
    // ──────────────────────────────────────────────────────────────────────────

    /// @notice Borrow circuit should revert with wrong public input count.
    function test_verify_wrongPublicInputCount_borrow() public {
        verifier.setVerificationKey(1, hex"aabbccdd");

        bytes memory proof = hex"1122334455";
        bytes32[] memory publicInputs = new bytes32[](3); // borrow expects 11
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));

        vm.expectRevert(abi.encodeWithSelector(ZKVerifier.InvalidPublicInputCount.selector, uint256(1), uint256(11), uint256(3)));
        verifier.verify(1, proof, publicInputs);
    }

    /// @notice Repay circuit should revert with wrong public input count.
    function test_verify_wrongPublicInputCount_repay() public {
        verifier.setVerificationKey(2, hex"aabbccdd");

        bytes memory proof = hex"1122334455";
        bytes32[] memory publicInputs = new bytes32[](4); // repay expects 7
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        vm.expectRevert(abi.encodeWithSelector(ZKVerifier.InvalidPublicInputCount.selector, uint256(2), uint256(7), uint256(4)));
        verifier.verify(2, proof, publicInputs);
    }

    /// @notice Withdraw circuit should revert with wrong public input count.
    function test_verify_wrongPublicInputCount_withdraw() public {
        verifier.setVerificationKey(3, hex"aabbccdd");

        bytes memory proof = hex"1122334455";
        bytes32[] memory publicInputs = new bytes32[](6); // withdraw expects 12
        for (uint256 i = 0; i < 6; i++) {
            publicInputs[i] = bytes32(uint256(i + 1));
        }

        vm.expectRevert(abi.encodeWithSelector(ZKVerifier.InvalidPublicInputCount.selector, uint256(3), uint256(12), uint256(6)));
        verifier.verify(3, proof, publicInputs);
    }

    /// @notice Liquidate circuit should revert with wrong public input count.
    function test_verify_wrongPublicInputCount_liquidate() public {
        verifier.setVerificationKey(4, hex"aabbccdd");

        bytes memory proof = hex"1122334455";
        bytes32[] memory publicInputs = new bytes32[](7); // liquidate expects 12
        for (uint256 i = 0; i < 7; i++) {
            publicInputs[i] = bytes32(uint256(i + 1));
        }

        vm.expectRevert(abi.encodeWithSelector(ZKVerifier.InvalidPublicInputCount.selector, uint256(4), uint256(12), uint256(7)));
        verifier.verify(4, proof, publicInputs);
    }
}
