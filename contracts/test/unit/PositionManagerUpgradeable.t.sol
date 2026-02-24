// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {PositionManagerUpgradeable} from "../../src/PositionManagerUpgradeable.sol";
import {PositionManagerV2Mock} from "../mocks/PositionManagerV2Mock.sol";
import {IPositionManager} from "../../src/interfaces/IPositionManager.sol";

contract PositionManagerUpgradeableTest is Test {
    PositionManagerUpgradeable pm;
    PositionManagerUpgradeable pmImpl;
    address owner = address(this);
    address vaultAddr; // vault = this test contract (to call insertLeaf/markNullified)

    function setUp() public {
        // Deploy implementation
        pmImpl = new PositionManagerUpgradeable();

        // Deploy proxy — vault = address(this) so test can call insertLeaf/markNullified
        vaultAddr = address(this);
        bytes memory initData = abi.encodeCall(
            PositionManagerUpgradeable.initialize,
            (vaultAddr, owner)
        );
        ERC1967Proxy proxy = new ERC1967Proxy(address(pmImpl), initData);
        pm = PositionManagerUpgradeable(address(proxy));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Initialization Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_initialize_setsState() public view {
        assertEq(pm.vault(), vaultAddr);
        assertEq(pm.owner(), owner);
        assertEq(pm.nextLeafIndex(), 0);
        assertTrue(pm.currentRoot() != bytes32(0), "Root should be non-zero after init");
    }

    function test_initialize_revert_doubleInit() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        pm.initialize(address(0x1), address(0x2));
    }

    function test_implementation_locked() public {
        vm.expectRevert(Initializable.InvalidInitialization.selector);
        pmImpl.initialize(address(0x1), address(0x2));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Core Functionality Tests (via proxy)
    // ──────────────────────────────────────────────────────────────────────────

    function test_insertLeaf_firstLeaf() public {
        bytes32 commitment = bytes32(uint256(1));
        uint256 index = pm.insertLeaf(commitment);
        assertEq(index, 0);
        assertEq(pm.nextLeafIndex(), 1);
    }

    function test_insertLeaf_multipleLeaves_rootChanges() public {
        pm.insertLeaf(bytes32(uint256(1)));
        bytes32 rootAfterFirst = pm.currentRoot();

        pm.insertLeaf(bytes32(uint256(2)));
        bytes32 rootAfterSecond = pm.currentRoot();

        assertTrue(rootAfterFirst != rootAfterSecond);
    }

    function test_insertLeaf_revert_onlyVault() public {
        vm.prank(address(0x999));
        vm.expectRevert(IPositionManager.OnlyVault.selector);
        pm.insertLeaf(bytes32(uint256(1)));
    }

    function test_markNullified_success() public {
        bytes32 nullifier = bytes32(uint256(42));
        assertFalse(pm.isNullified(nullifier));
        pm.markNullified(nullifier);
        assertTrue(pm.isNullified(nullifier));
    }

    function test_markNullified_revert_doubleNullify() public {
        bytes32 nullifier = bytes32(uint256(42));
        pm.markNullified(nullifier);
        vm.expectRevert(abi.encodeWithSelector(IPositionManager.NullifierAlreadyUsed.selector, nullifier));
        pm.markNullified(nullifier);
    }

    function test_isKnownRoot_recentRoot_returnsTrue() public {
        pm.insertLeaf(bytes32(uint256(1)));
        bytes32 root = pm.currentRoot();
        assertTrue(pm.isKnownRoot(root));
    }

    function test_isKnownRoot_unknownRoot_returnsFalse() public {
        assertFalse(pm.isKnownRoot(bytes32(uint256(0xdead))));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Upgrade Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_upgrade_preservesMerkleState() public {
        // Insert leaves and mark a nullifier
        pm.insertLeaf(bytes32(uint256(1)));
        pm.insertLeaf(bytes32(uint256(2)));
        bytes32 rootBefore = pm.currentRoot();
        uint256 leafIndexBefore = pm.nextLeafIndex();

        bytes32 nullifier = bytes32(uint256(0xAA));
        pm.markNullified(nullifier);

        // Upgrade to V2
        PositionManagerV2Mock v2Impl = new PositionManagerV2Mock();
        pm.upgradeToAndCall(address(v2Impl), "");

        // State preserved
        PositionManagerV2Mock v2 = PositionManagerV2Mock(address(pm));
        assertEq(v2.currentRoot(), rootBefore);
        assertEq(v2.nextLeafIndex(), leafIndexBefore);
        assertTrue(v2.isNullified(nullifier));
        assertTrue(v2.isKnownRoot(rootBefore));
        assertEq(v2.version(), 2);
    }

    function test_upgrade_revert_unauthorized() public {
        PositionManagerV2Mock v2Impl = new PositionManagerV2Mock();

        address nonOwner = address(0xBAD);
        vm.prank(nonOwner);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                nonOwner
            )
        );
        pm.upgradeToAndCall(address(v2Impl), "");
    }

    function test_upgrade_newFunctionality() public {
        PositionManagerV2Mock v2Impl = new PositionManagerV2Mock();
        pm.upgradeToAndCall(address(v2Impl), "");

        PositionManagerV2Mock v2 = PositionManagerV2Mock(address(pm));
        v2.setNewV2Variable(99);
        assertEq(v2.newV2Variable(), 99);
    }

    function test_insertLeaf_afterUpgrade() public {
        // Insert before upgrade
        pm.insertLeaf(bytes32(uint256(1)));

        // Upgrade
        PositionManagerV2Mock v2Impl = new PositionManagerV2Mock();
        pm.upgradeToAndCall(address(v2Impl), "");

        // Insert after upgrade — tree continues from same state
        PositionManagerV2Mock v2 = PositionManagerV2Mock(address(pm));
        uint256 idx = v2.insertLeaf(bytes32(uint256(2)));
        assertEq(idx, 1, "Leaf index should continue at 1");
        assertEq(v2.nextLeafIndex(), 2);
    }
}
