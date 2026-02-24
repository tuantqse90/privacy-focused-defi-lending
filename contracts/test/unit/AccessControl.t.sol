// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {PrivacyVaultUpgradeable} from "../../src/PrivacyVaultUpgradeable.sol";
import {PositionManagerUpgradeable} from "../../src/PositionManagerUpgradeable.sol";
import {IPositionManager} from "../../src/interfaces/IPositionManager.sol";
import {MockZKVerifier} from "../mocks/MockZKVerifier.sol";
import {MockPositionManager} from "../mocks/MockPositionManager.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

/// @title AccessControlTest
/// @notice Tests access control invariants for vault, position manager, and admin functions.
contract AccessControlTest is Test {
    event AdapterRegistered(uint256 indexed protocolId, address adapter);
    event AdapterRemoved(uint256 indexed protocolId);

    PrivacyVaultUpgradeable vault;
    MockZKVerifier mockVerifier;
    MockPositionManager mockPM;
    MockLendingAdapter mockAdapter;
    MockLendingAdapter mockAdapter2;
    MockERC20 token;

    address owner = address(this);
    address user = address(0x1);
    address guardian = address(0x3);
    address nonOwner = address(0xBAD);
    uint256 constant PROTOCOL_ID = 0;
    uint256 constant DEPOSIT_AMOUNT = 1 ether;

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockPM = new MockPositionManager();
        mockAdapter = new MockLendingAdapter();
        mockAdapter2 = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");

        PrivacyVaultUpgradeable vaultImpl = new PrivacyVaultUpgradeable();
        bytes memory initData = abi.encodeCall(
            PrivacyVaultUpgradeable.initialize,
            (address(mockVerifier), address(mockPM), address(0x2), owner)
        );
        ERC1967Proxy proxy = new ERC1967Proxy(address(vaultImpl), initData);
        vault = PrivacyVaultUpgradeable(address(proxy));

        vault.registerAdapter(PROTOCOL_ID, address(mockAdapter));
        vault.setAllowedDenomination(address(token), DEPOSIT_AMOUNT, true);
        vault.setPauseGuardian(guardian);

        token.mint(user, 100 ether);
        vm.prank(user);
        token.approve(address(vault), type(uint256).max);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Fee Cap Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_setProtocolFee_revert_tooHigh() public {
        vm.expectRevert(PrivacyVaultUpgradeable.FeeTooHigh.selector);
        vault.setProtocolFee(1001, address(0xFEE));
    }

    function test_setProtocolFee_maxSucceeds() public {
        vault.setProtocolFee(1000, address(0xFEE));
        assertEq(vault.protocolFeeBps(), 1000);
        assertEq(vault.feeRecipient(), address(0xFEE));
    }

    function test_setProtocolFee_onlyOwner() public {
        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, nonOwner)
        );
        vault.setProtocolFee(100, address(0xFEE));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Remove Adapter Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_removeAdapter_success() public {
        // Register adapter at protocolId 1
        vault.registerAdapter(1, address(mockAdapter2));
        assertEq(vault.adapterCount(), 2);

        vm.expectEmit(true, false, false, false, address(vault));
        emit AdapterRemoved(1);

        vault.removeAdapter(1);
        assertEq(vault.adapterCount(), 1);
        assertEq(address(vault.adapters(1)), address(0));
    }

    function test_removeAdapter_revert_unregistered() public {
        vm.expectRevert(PrivacyVaultUpgradeable.UnsupportedProtocol.selector);
        vault.removeAdapter(99);
    }

    function test_removeAdapter_onlyOwner() public {
        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, nonOwner)
        );
        vault.removeAdapter(PROTOCOL_ID);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Pause Guardian Asymmetry Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_guardian_canPause() public {
        vm.prank(guardian);
        vault.pause();
        assertTrue(vault.paused());
    }

    function test_guardian_cannotUnpause() public {
        vm.prank(guardian);
        vault.pause();

        vm.prank(guardian);
        vm.expectRevert(
            abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, guardian)
        );
        vault.unpause();
    }

    function test_owner_canUnpause() public {
        vault.pause();
        assertTrue(vault.paused());
        vault.unpause();
        assertFalse(vault.paused());
    }

    // ──────────────────────────────────────────────────────────────────────────
    // PositionManager onlyVault Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_pm_insertLeaf_onlyVault() public {
        // Deploy PM initialized with a specific vault address (address(0xCAFE))
        PositionManagerUpgradeable pmImpl = new PositionManagerUpgradeable();
        bytes memory pmInitData = abi.encodeCall(
            PositionManagerUpgradeable.initialize,
            (address(0xCAFE), owner)
        );
        ERC1967Proxy pmProxy = new ERC1967Proxy(address(pmImpl), pmInitData);
        PositionManagerUpgradeable pm = PositionManagerUpgradeable(address(pmProxy));

        // Calling from non-vault address should revert with OnlyVault
        vm.prank(nonOwner);
        vm.expectRevert(IPositionManager.OnlyVault.selector);
        pm.insertLeaf(keccak256("test"));
    }

    function test_pm_markNullified_onlyVault() public {
        PositionManagerUpgradeable pmImpl = new PositionManagerUpgradeable();
        bytes memory pmInitData = abi.encodeCall(
            PositionManagerUpgradeable.initialize,
            (address(0xCAFE), owner)
        );
        ERC1967Proxy pmProxy = new ERC1967Proxy(address(pmImpl), pmInitData);
        PositionManagerUpgradeable pm = PositionManagerUpgradeable(address(pmProxy));

        vm.prank(nonOwner);
        vm.expectRevert(IPositionManager.OnlyVault.selector);
        pm.markNullified(keccak256("test_nullifier"));
    }
}
