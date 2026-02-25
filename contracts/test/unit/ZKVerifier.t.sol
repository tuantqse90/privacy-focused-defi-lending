// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import "../../src/ZKVerifier.sol";
import "../../src/interfaces/ICircuitVerifier.sol";

/// @notice Mock circuit verifier that always returns true.
contract MockCircuitVerifier is ICircuitVerifier {
    function verify(bytes calldata, bytes32[] calldata) external pure returns (bool) {
        return true;
    }

    function getVerificationKeyHash() external pure returns (bytes32) {
        return keccak256("mock-vk");
    }
}

/// @notice Mock circuit verifier that always returns false.
contract RejectingCircuitVerifier is ICircuitVerifier {
    function verify(bytes calldata, bytes32[] calldata) external pure returns (bool) {
        return false;
    }

    function getVerificationKeyHash() external pure returns (bytes32) {
        return keccak256("rejecting-vk");
    }
}

contract ZKVerifierTest is Test {
    ZKVerifier verifier;
    MockCircuitVerifier mockDeposit;
    RejectingCircuitVerifier rejectingVerifier;
    address owner = address(this);

    function setUp() public {
        verifier = new ZKVerifier(owner);
        mockDeposit = new MockCircuitVerifier();
        rejectingVerifier = new RejectingCircuitVerifier();
    }

    // --------------------------------------------------------------------------
    // Legacy VK-based tests (backward compatibility)
    // --------------------------------------------------------------------------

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

    /// @notice Legacy: verify returns true when a VK is set and valid proof/inputs are provided.
    function test_verify_legacy_returnsTrue() public {
        verifier.setVerificationKey(0, hex"aabbccdd");

        bytes memory proof = hex"1122334455";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bool result = verifier.verify(0, proof, publicInputs);
        assertTrue(result, "Legacy verify should return true with valid VK and non-empty proof/inputs");
    }

    /// @notice verify should revert with VerificationKeyNotSet when no VK or circuit verifier is registered.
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

    // --------------------------------------------------------------------------
    // Public Input Count Validation Tests
    // --------------------------------------------------------------------------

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

    // --------------------------------------------------------------------------
    // Router Pattern Tests
    // --------------------------------------------------------------------------

    /// @notice setCircuitVerifier should store the verifier address and emit event.
    function test_setCircuitVerifier_success() public {
        vm.expectEmit(true, false, false, true);
        emit ZKVerifier.CircuitVerifierUpdated(0, address(mockDeposit));

        verifier.setCircuitVerifier(0, address(mockDeposit));

        assertEq(verifier.circuitVerifiers(0), address(mockDeposit));
    }

    /// @notice Non-owner cannot set circuit verifier.
    function test_setCircuitVerifier_revert_unauthorized() public {
        address nonOwner = address(0x1234);

        vm.prank(nonOwner);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, nonOwner));
        verifier.setCircuitVerifier(0, address(mockDeposit));
    }

    /// @notice setCircuitVerifier reverts for invalid circuit ID.
    function test_setCircuitVerifier_revert_invalidCircuitId() public {
        vm.expectRevert(abi.encodeWithSelector(ZKVerifier.InvalidCircuitId.selector, uint256(99)));
        verifier.setCircuitVerifier(99, address(mockDeposit));
    }

    /// @notice When circuit verifier is set, verify delegates to it (accepting mock).
    function test_verify_routesToCircuitVerifier() public {
        verifier.setCircuitVerifier(0, address(mockDeposit));

        bytes memory proof = hex"1122334455";
        bytes32[] memory publicInputs = new bytes32[](4);
        for (uint256 i = 0; i < 4; i++) {
            publicInputs[i] = bytes32(uint256(i + 1));
        }

        bool result = verifier.verify(0, proof, publicInputs);
        assertTrue(result, "Should route to mock and return true");
    }

    /// @notice When circuit verifier is set but rejects, verify returns false.
    function test_verify_routesToRejectingVerifier() public {
        verifier.setCircuitVerifier(0, address(rejectingVerifier));

        bytes memory proof = hex"1122334455";
        bytes32[] memory publicInputs = new bytes32[](4);
        for (uint256 i = 0; i < 4; i++) {
            publicInputs[i] = bytes32(uint256(i + 1));
        }

        bool result = verifier.verify(0, proof, publicInputs);
        assertFalse(result, "Should route to rejecting verifier and return false");
    }

    /// @notice Circuit verifier takes priority over legacy VK.
    function test_verify_circuitVerifierTakesPriority() public {
        // Set both VK and circuit verifier
        verifier.setVerificationKey(0, hex"aabbccdd");
        verifier.setCircuitVerifier(0, address(rejectingVerifier));

        bytes memory proof = hex"1122334455";
        bytes32[] memory publicInputs = new bytes32[](4);
        for (uint256 i = 0; i < 4; i++) {
            publicInputs[i] = bytes32(uint256(i + 1));
        }

        // Circuit verifier should take priority and reject
        bool result = verifier.verify(0, proof, publicInputs);
        assertFalse(result, "Circuit verifier should take priority over VK fallback");
    }

    /// @notice Can set circuit verifiers for all 5 circuits.
    function test_setCircuitVerifier_allCircuits() public {
        for (uint256 i = 0; i < 5; i++) {
            verifier.setCircuitVerifier(i, address(mockDeposit));
            assertEq(verifier.circuitVerifiers(i), address(mockDeposit));
        }
    }

    /// @notice Can replace a circuit verifier.
    function test_setCircuitVerifier_replace() public {
        verifier.setCircuitVerifier(0, address(mockDeposit));
        assertEq(verifier.circuitVerifiers(0), address(mockDeposit));

        verifier.setCircuitVerifier(0, address(rejectingVerifier));
        assertEq(verifier.circuitVerifiers(0), address(rejectingVerifier));
    }
}
