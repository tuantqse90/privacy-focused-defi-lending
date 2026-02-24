// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {TimelockController} from "@openzeppelin/contracts/governance/TimelockController.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {PrivacyVaultUpgradeable} from "../../src/PrivacyVaultUpgradeable.sol";
import {PositionManagerUpgradeable} from "../../src/PositionManagerUpgradeable.sol";
import {PrivacyVaultV2Mock} from "../mocks/PrivacyVaultV2Mock.sol";
import {PositionManagerV2Mock} from "../mocks/PositionManagerV2Mock.sol";
import {MockZKVerifier} from "../mocks/MockZKVerifier.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

/// @title UpgradeTest
/// @notice Full V1→V2 upgrade flow with TimelockController integration.
contract UpgradeTest is Test {
    PrivacyVaultUpgradeable vault;
    PositionManagerUpgradeable pm;
    TimelockController timelock;
    MockZKVerifier mockVerifier;
    MockLendingAdapter mockAdapter;
    MockERC20 token;

    address deployer = address(this);
    address user = address(0x1);
    uint256 constant TIMELOCK_DELAY = 172800; // 48 hours
    uint256 constant PROTOCOL_ID = 0;
    uint256 constant DEPOSIT_AMOUNT = 1 ether;

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockAdapter = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");

        // Deploy implementations
        PrivacyVaultUpgradeable vaultImpl = new PrivacyVaultUpgradeable();
        PositionManagerUpgradeable pmImpl = new PositionManagerUpgradeable();

        // Predict proxy addresses
        uint256 nonce = vm.getNonce(deployer);
        address predictedVaultProxy = vm.computeCreateAddress(deployer, nonce);
        address predictedPMProxy = vm.computeCreateAddress(deployer, nonce + 1);

        // Deploy vault proxy
        bytes memory vaultInitData = abi.encodeCall(
            PrivacyVaultUpgradeable.initialize,
            (address(mockVerifier), predictedPMProxy, deployer, deployer)
        );
        ERC1967Proxy vaultProxy = new ERC1967Proxy(address(vaultImpl), vaultInitData);
        require(address(vaultProxy) == predictedVaultProxy, "Vault proxy mismatch");

        // Deploy PM proxy
        bytes memory pmInitData = abi.encodeCall(
            PositionManagerUpgradeable.initialize,
            (address(vaultProxy), deployer)
        );
        ERC1967Proxy pmProxy = new ERC1967Proxy(address(pmImpl), pmInitData);
        require(address(pmProxy) == predictedPMProxy, "PM proxy mismatch");

        vault = PrivacyVaultUpgradeable(address(vaultProxy));
        pm = PositionManagerUpgradeable(address(pmProxy));

        // Setup protocol
        vault.registerAdapter(PROTOCOL_ID, address(mockAdapter));
        vault.setAllowedDenomination(address(token), DEPOSIT_AMOUNT, true);

        // Deploy timelock
        address[] memory proposers = new address[](1);
        proposers[0] = deployer;
        address[] memory executors = new address[](1);
        executors[0] = deployer;
        timelock = new TimelockController(TIMELOCK_DELAY, proposers, executors, address(0));

        // Transfer ownership to timelock
        vault.transferOwnership(address(timelock));
        pm.transferOwnership(address(timelock));

        // Fund user
        token.mint(user, 100 ether);
        vm.prank(user);
        token.approve(address(vault), type(uint256).max);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Helpers
    // ──────────────────────────────────────────────────────────────────────────

    function _doDeposit(bytes32 commitment) internal {
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));

        vm.prank(user);
        vault.deposit(
            commitment,
            DEPOSIT_AMOUNT,
            address(token),
            PROTOCOL_ID,
            proof,
            publicInputs
        );
    }

    function _scheduleAndExecuteUpgrade(
        address target,
        bytes memory data
    ) internal {
        bytes32 salt = keccak256("upgrade");
        timelock.schedule(target, 0, data, bytes32(0), salt, TIMELOCK_DELAY);
        vm.warp(block.timestamp + TIMELOCK_DELAY);
        timelock.execute(target, 0, data, bytes32(0), salt);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // V1→V2 Full Upgrade Flow
    // ──────────────────────────────────────────────────────────────────────────

    function test_fullUpgradeFlow_vault() public {
        // Step 1: Make deposits on V1
        _doDeposit(keccak256("deposit_1"));
        _doDeposit(keccak256("deposit_2"));
        assertEq(mockAdapter.supplyCallCount(), 2);

        bytes32 merkleRoot = pm.currentRoot();
        uint256 leafIndex = pm.nextLeafIndex();

        // Step 2: Upgrade vault via timelock
        PrivacyVaultV2Mock v2Impl = new PrivacyVaultV2Mock();
        bytes memory upgradeCall = abi.encodeCall(
            vault.upgradeToAndCall,
            (address(v2Impl), "")
        );
        _scheduleAndExecuteUpgrade(address(vault), upgradeCall);

        // Step 3: Verify state preservation
        PrivacyVaultV2Mock v2 = PrivacyVaultV2Mock(address(vault));
        assertEq(v2.version(), 2);
        assertEq(v2.zkVerifier(), address(mockVerifier));
        assertEq(address(v2.positionManager()), address(pm));
        assertEq(v2.owner(), address(timelock));

        // Step 4: Verify operations still work
        // Merkle tree still has the same root
        assertEq(pm.currentRoot(), merkleRoot);
        assertEq(pm.nextLeafIndex(), leafIndex);

        // Step 5: New deposit still works
        _doDeposit(keccak256("deposit_3"));
        assertEq(mockAdapter.supplyCallCount(), 3);
    }

    function test_fullUpgradeFlow_positionManager() public {
        // Insert leaves and mark nullifier on V1
        _doDeposit(keccak256("deposit_1"));
        bytes32 merkleRoot = pm.currentRoot();

        // Mark a nullifier (via vault) — use actual Merkle root
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = merkleRoot; // Use the real root
        publicInputs[1] = bytes32(uint256(0xDEAD)); // nullifier
        publicInputs[2] = bytes32(uint256(0xBEEF)); // newCommitment
        publicInputs[3] = bytes32(uint256(1e18)); // borrowAmount
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234)))); // recipient
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID)); // protocolId
        publicInputs[6] = bytes32(uint256(uint160(address(token)))); // borrowAsset
        vault.borrow(proof, publicInputs);

        bytes32 rootAfterBorrow = pm.currentRoot();
        uint256 leafIndexAfterBorrow = pm.nextLeafIndex();
        assertTrue(pm.isNullified(bytes32(uint256(0xDEAD))));

        // Upgrade PM via timelock
        PositionManagerV2Mock v2Impl = new PositionManagerV2Mock();
        bytes memory upgradeCall = abi.encodeCall(
            pm.upgradeToAndCall,
            (address(v2Impl), "")
        );
        _scheduleAndExecuteUpgrade(address(pm), upgradeCall);

        // Verify state preservation
        PositionManagerV2Mock v2 = PositionManagerV2Mock(address(pm));
        assertEq(v2.version(), 2);
        assertEq(v2.currentRoot(), rootAfterBorrow);
        assertEq(v2.nextLeafIndex(), leafIndexAfterBorrow);
        assertTrue(v2.isNullified(bytes32(uint256(0xDEAD))));
        assertTrue(v2.isKnownRoot(rootAfterBorrow));
        assertTrue(v2.isKnownRoot(merkleRoot));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Timelock Security Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_upgrade_revert_withoutTimelock() public {
        PrivacyVaultV2Mock v2Impl = new PrivacyVaultV2Mock();

        // Direct call from deployer should fail (owner is timelock)
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                deployer
            )
        );
        vault.upgradeToAndCall(address(v2Impl), "");
    }

    function test_upgrade_revert_beforeTimelockDelay() public {
        PrivacyVaultV2Mock v2Impl = new PrivacyVaultV2Mock();
        bytes memory upgradeCall = abi.encodeCall(
            vault.upgradeToAndCall,
            (address(v2Impl), "")
        );
        bytes32 salt = keccak256("upgrade_early");

        // Schedule the upgrade
        timelock.schedule(address(vault), 0, upgradeCall, bytes32(0), salt, TIMELOCK_DELAY);

        // Try to execute before delay (warp only half the delay)
        vm.warp(block.timestamp + TIMELOCK_DELAY / 2);
        vm.expectRevert();
        timelock.execute(address(vault), 0, upgradeCall, bytes32(0), salt);
    }

    function test_upgrade_bothProxies_simultaneous() public {
        // Deposit on V1
        _doDeposit(keccak256("deposit_before_dual_upgrade"));

        // Upgrade both proxies
        PrivacyVaultV2Mock vaultV2 = new PrivacyVaultV2Mock();
        PositionManagerV2Mock pmV2 = new PositionManagerV2Mock();

        bytes memory vaultUpgrade = abi.encodeCall(vault.upgradeToAndCall, (address(vaultV2), ""));
        bytes memory pmUpgrade = abi.encodeCall(pm.upgradeToAndCall, (address(pmV2), ""));

        bytes32 salt1 = keccak256("vault_upgrade");
        bytes32 salt2 = keccak256("pm_upgrade");

        timelock.schedule(address(vault), 0, vaultUpgrade, bytes32(0), salt1, TIMELOCK_DELAY);
        timelock.schedule(address(pm), 0, pmUpgrade, bytes32(0), salt2, TIMELOCK_DELAY);

        vm.warp(block.timestamp + TIMELOCK_DELAY);

        timelock.execute(address(vault), 0, vaultUpgrade, bytes32(0), salt1);
        timelock.execute(address(pm), 0, pmUpgrade, bytes32(0), salt2);

        // Both upgraded
        assertEq(PrivacyVaultV2Mock(address(vault)).version(), 2);
        assertEq(PositionManagerV2Mock(address(pm)).version(), 2);

        // Operations still work
        _doDeposit(keccak256("deposit_after_dual_upgrade"));
        assertEq(mockAdapter.supplyCallCount(), 2);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Storage Layout Validation
    // ──────────────────────────────────────────────────────────────────────────

    function test_storageLayout_vaultAdaptersPreserved() public {
        // Register adapter on V1
        // (adapter already registered in setUp via timelock-owned vault, but we used deployer as owner initially)
        // The registerAdapter was called before ownership transfer, so adapter 0 is already set.

        // Upgrade to V2
        PrivacyVaultV2Mock v2Impl = new PrivacyVaultV2Mock();
        bytes memory upgradeCall = abi.encodeCall(vault.upgradeToAndCall, (address(v2Impl), ""));
        _scheduleAndExecuteUpgrade(address(vault), upgradeCall);

        // Adapter mapping preserved at same slot
        PrivacyVaultV2Mock v2 = PrivacyVaultV2Mock(address(vault));
        assertEq(address(v2.adapters(PROTOCOL_ID)), address(mockAdapter));
        assertEq(v2.adapterCount(), 1);
    }

    function test_storageLayout_pmNullifiersPreserved() public {
        // Deposit first, then borrow with real root
        _doDeposit(keccak256("deposit_for_nullifier_test"));

        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](7);
        publicInputs[0] = pm.currentRoot(); // Use real root
        publicInputs[1] = bytes32(uint256(0xAAAA)); // nullifier
        publicInputs[2] = bytes32(uint256(0xBBBB)); // newCommitment
        publicInputs[3] = bytes32(uint256(1e18));
        publicInputs[4] = bytes32(uint256(uint160(address(0x1234))));
        publicInputs[5] = bytes32(uint256(PROTOCOL_ID));
        publicInputs[6] = bytes32(uint256(uint160(address(token)))); // borrowAsset

        vault.borrow(proof, publicInputs);
        assertTrue(pm.isNullified(bytes32(uint256(0xAAAA))));

        // Upgrade PM
        PositionManagerV2Mock v2Impl = new PositionManagerV2Mock();
        bytes memory upgradeCall = abi.encodeCall(pm.upgradeToAndCall, (address(v2Impl), ""));
        _scheduleAndExecuteUpgrade(address(pm), upgradeCall);

        // Nullifier still marked
        assertTrue(pm.isNullified(bytes32(uint256(0xAAAA))));
        assertFalse(pm.isNullified(bytes32(uint256(0xCCCC))));
    }
}
