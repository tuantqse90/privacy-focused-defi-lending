// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import "../../src/PrivacyVault.sol";
import "../mocks/MockZKVerifier.sol";
import "../mocks/MockPositionManager.sol";
import "../mocks/MockLendingAdapter.sol";
import "../mocks/MockERC20.sol";

contract DenominationsTest is Test {
    event DenominationUpdated(address indexed asset, uint256 indexed amount, bool allowed);

    PrivacyVault vault;
    MockZKVerifier mockVerifier;
    MockPositionManager mockPM;
    MockLendingAdapter mockAdapter;
    MockERC20 token;
    address owner = address(this);
    address user = address(0x1);
    uint256 constant PROTOCOL_ID = 0;
    uint256 constant DEPOSIT_AMOUNT = 1 ether;

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockPM = new MockPositionManager();
        mockAdapter = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");

        vault = new PrivacyVault(
            address(mockVerifier),
            address(mockPM),
            address(0x2),
            owner
        );

        vault.registerAdapter(PROTOCOL_ID, address(mockAdapter));

        // Fund user
        token.mint(user, 100 ether);
        vm.prank(user);
        token.approve(address(vault), type(uint256).max);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Helpers
    // ──────────────────────────────────────────────────────────────────────────

    function _doDeposit(uint256 amount, uint256 seed) internal {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        bytes32 commitment = keccak256(abi.encodePacked("denom_test", seed));

        vm.prank(user);
        vault.deposit(commitment, amount, address(token), PROTOCOL_ID, proof, publicInputs);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // setAllowedDenomination Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_setDenomination_emitsEvent() public {
        vm.expectEmit(true, true, false, true, address(vault));
        emit DenominationUpdated(address(token), 1 ether, true);

        vault.setAllowedDenomination(address(token), 1 ether, true);
    }

    function test_setDenomination_revert_zeroDenomination() public {
        vm.expectRevert(PrivacyVault.ZeroDenomination.selector);
        vault.setAllowedDenomination(address(token), 0, true);
    }

    function test_setDenomination_revert_nonOwner() public {
        address nonOwner = address(0xBAD);
        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(
                Ownable.OwnableUnauthorizedAccount.selector,
                nonOwner
            )
        );
        vault.setAllowedDenomination(address(token), 1 ether, true);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // setAllowedDenominations (batch) Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_setDenominations_batch() public {
        uint256[] memory amounts = new uint256[](4);
        amounts[0] = 0.1 ether;
        amounts[1] = 1 ether;
        amounts[2] = 10 ether;
        amounts[3] = 100 ether;

        vault.setAllowedDenominations(address(token), amounts, true);

        assertTrue(vault.allowedDenominations(address(token), 0.1 ether));
        assertTrue(vault.allowedDenominations(address(token), 1 ether));
        assertTrue(vault.allowedDenominations(address(token), 10 ether));
        assertTrue(vault.allowedDenominations(address(token), 100 ether));
        assertFalse(vault.allowedDenominations(address(token), 5 ether));
    }

    function test_setDenominations_batch_emitsEvents() public {
        uint256[] memory amounts = new uint256[](4);
        amounts[0] = 0.1 ether;
        amounts[1] = 1 ether;
        amounts[2] = 10 ether;
        amounts[3] = 100 ether;

        vm.expectEmit(true, true, false, true, address(vault));
        emit DenominationUpdated(address(token), 0.1 ether, true);
        vm.expectEmit(true, true, false, true, address(vault));
        emit DenominationUpdated(address(token), 1 ether, true);
        vm.expectEmit(true, true, false, true, address(vault));
        emit DenominationUpdated(address(token), 10 ether, true);
        vm.expectEmit(true, true, false, true, address(vault));
        emit DenominationUpdated(address(token), 100 ether, true);

        vault.setAllowedDenominations(address(token), amounts, true);
    }

    function test_setDenominations_batch_revert_nonOwner() public {
        uint256[] memory amounts = new uint256[](2);
        amounts[0] = 1 ether;
        amounts[1] = 10 ether;

        address nonOwner = address(0xBAD);
        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(
                Ownable.OwnableUnauthorizedAccount.selector,
                nonOwner
            )
        );
        vault.setAllowedDenominations(address(token), amounts, true);
    }

    function test_setDenominations_batch_revert_zeroDenomination() public {
        uint256[] memory amounts = new uint256[](3);
        amounts[0] = 1 ether;
        amounts[1] = 0; // zero!
        amounts[2] = 10 ether;

        vm.expectRevert(PrivacyVault.ZeroDenomination.selector);
        vault.setAllowedDenominations(address(token), amounts, true);
    }

    function test_setDenominations_batch_remove() public {
        // Enable denominations
        uint256[] memory amounts = new uint256[](3);
        amounts[0] = 0.1 ether;
        amounts[1] = 1 ether;
        amounts[2] = 10 ether;

        vault.setAllowedDenominations(address(token), amounts, true);
        assertTrue(vault.allowedDenominations(address(token), 1 ether));

        // Disable them
        vault.setAllowedDenominations(address(token), amounts, false);
        assertFalse(vault.allowedDenominations(address(token), 0.1 ether));
        assertFalse(vault.allowedDenominations(address(token), 1 ether));
        assertFalse(vault.allowedDenominations(address(token), 10 ether));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // depositCount Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_depositCount_increments() public {
        vault.setAllowedDenomination(address(token), DEPOSIT_AMOUNT, true);

        assertEq(vault.depositCount(address(token), DEPOSIT_AMOUNT), 0);

        _doDeposit(DEPOSIT_AMOUNT, 1);
        assertEq(vault.depositCount(address(token), DEPOSIT_AMOUNT), 1);

        _doDeposit(DEPOSIT_AMOUNT, 2);
        assertEq(vault.depositCount(address(token), DEPOSIT_AMOUNT), 2);

        _doDeposit(DEPOSIT_AMOUNT, 3);
        assertEq(vault.depositCount(address(token), DEPOSIT_AMOUNT), 3);
    }

    function test_depositCount_multipleAmounts() public {
        vault.setAllowedDenomination(address(token), 0.1 ether, true);
        vault.setAllowedDenomination(address(token), 1 ether, true);

        _doDeposit(0.1 ether, 10);
        _doDeposit(0.1 ether, 11);
        _doDeposit(1 ether, 12);

        assertEq(vault.depositCount(address(token), 0.1 ether), 2);
        assertEq(vault.depositCount(address(token), 1 ether), 1);
    }

    function test_deposit_revert_afterDenominationRemoved() public {
        vault.setAllowedDenomination(address(token), DEPOSIT_AMOUNT, true);

        // First deposit succeeds
        _doDeposit(DEPOSIT_AMOUNT, 20);
        assertEq(vault.depositCount(address(token), DEPOSIT_AMOUNT), 1);

        // Remove denomination
        vault.setAllowedDenomination(address(token), DEPOSIT_AMOUNT, false);

        // Next deposit should revert
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));
        bytes32 commitment = keccak256(abi.encodePacked("denom_test", uint256(21)));

        vm.prank(user);
        vm.expectRevert(PrivacyVault.InvalidDenomination.selector);
        vault.deposit(commitment, DEPOSIT_AMOUNT, address(token), PROTOCOL_ID, proof, publicInputs);
    }
}
