// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {PrivacyVaultUpgradeable} from "../../src/PrivacyVaultUpgradeable.sol";
import {PositionManagerUpgradeable} from "../../src/PositionManagerUpgradeable.sol";
import {PrivacyVaultV2Mock} from "../mocks/PrivacyVaultV2Mock.sol";
import {PositionManagerV2Mock} from "../mocks/PositionManagerV2Mock.sol";
import {MockZKVerifier} from "../mocks/MockZKVerifier.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

/// @title StorageLayoutTest
/// @notice Verifies storage slot positions and gap sizes for upgradeable contracts.
/// @dev Uses vm.load to read raw storage slots and verify layout matches expectations.
///      This prevents accidental storage collisions during upgrades.
///
///      PrivacyVaultUpgradeable storage layout (verified via `forge inspect`):
///        slot  0: adapters (mapping)
///        slot  1: adapterCount (uint256)
///        slot  2: allowedDenominations (mapping)
///        slot  3: protocolFeeBps (uint256)
///        slot  4: feeRecipient (address)
///        slot  5: zkVerifier (address)
///        slot  6: positionManager (IPositionManager)
///        slot  7: relayerContract (address)
///        slot  8: pauseGuardian (address)
///        slot  9: depositCount (mapping)
///        slot 10: encryptedDataMode (uint8)
///        slot 11-54: __gap[44]
///
///      PositionManagerUpgradeable storage layout:
///        slot   0: nextLeafIndex (uint256)
///        slot   1: currentRoot (bytes32)
///        slot   2: currentRootIndex (uint256)
///        slot   3-102: rootHistory (bytes32[100])
///        slot 103-122: filledSubtrees (bytes32[20])
///        slot 123-142: zeroHashes (bytes32[20])
///        slot 143: usedNullifiers (mapping)
///        slot 144: vault (address)
///        slot 145-193: __gap[49]
contract StorageLayoutTest is Test {
    PrivacyVaultUpgradeable vault;
    PositionManagerUpgradeable pm;
    MockZKVerifier mockVerifier;
    MockLendingAdapter mockAdapter;
    MockERC20 token;
    address owner = address(this);
    address user = address(0x1);

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockAdapter = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");

        // Deploy PM via proxy
        PositionManagerUpgradeable pmImpl = new PositionManagerUpgradeable();

        // Deploy Vault via proxy
        PrivacyVaultUpgradeable vaultImpl = new PrivacyVaultUpgradeable();

        uint256 nonce = vm.getNonce(address(this));
        // PM proxy at nonce, Vault proxy at nonce+1
        address predictedVaultProxy = vm.computeCreateAddress(address(this), nonce + 1);

        bytes memory pmInitData = abi.encodeCall(
            PositionManagerUpgradeable.initialize,
            (predictedVaultProxy, owner)
        );
        ERC1967Proxy pmProxy = new ERC1967Proxy(address(pmImpl), pmInitData);
        pm = PositionManagerUpgradeable(address(pmProxy));

        bytes memory vaultInitData = abi.encodeCall(
            PrivacyVaultUpgradeable.initialize,
            (address(mockVerifier), address(pm), address(0x99), owner)
        );
        ERC1967Proxy vaultProxy = new ERC1967Proxy(address(vaultImpl), vaultInitData);
        vault = PrivacyVaultUpgradeable(address(vaultProxy));

        require(address(vault) == predictedVaultProxy, "Vault proxy mismatch");

        vault.registerAdapter(0, address(mockAdapter));
        vault.setAllowedDenomination(address(token), 1 ether, true);

        token.mint(user, 100 ether);
        vm.prank(user);
        token.approve(address(vault), type(uint256).max);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Vault Storage Slot Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_vaultStorageSlots() public view {
        // Slot 1: adapterCount — should be 1 after setUp registers one adapter
        bytes32 adapterCountSlot = vm.load(address(vault), bytes32(uint256(1)));
        assertEq(uint256(adapterCountSlot), 1, "adapterCount at slot 1");

        // Slot 3: protocolFeeBps — default 0
        bytes32 feeSlot = vm.load(address(vault), bytes32(uint256(3)));
        assertEq(uint256(feeSlot), 0, "protocolFeeBps at slot 3");

        // Slot 5: zkVerifier
        bytes32 verifierSlot = vm.load(address(vault), bytes32(uint256(5)));
        assertEq(address(uint160(uint256(verifierSlot))), address(mockVerifier), "zkVerifier at slot 5");

        // Slot 6: positionManager
        bytes32 pmSlot = vm.load(address(vault), bytes32(uint256(6)));
        assertEq(address(uint160(uint256(pmSlot))), address(pm), "positionManager at slot 6");

        // Slot 7: relayerContract
        bytes32 relayerSlot = vm.load(address(vault), bytes32(uint256(7)));
        assertEq(address(uint160(uint256(relayerSlot))), address(0x99), "relayerContract at slot 7");

        // Slot 10: encryptedDataMode — default 0
        bytes32 modeSlot = vm.load(address(vault), bytes32(uint256(10)));
        assertEq(uint256(modeSlot), 0, "encryptedDataMode at slot 10");
    }

    function test_vaultGapSize() public view {
        // __gap starts at slot 11 and has 44 elements (slots 11-54)
        // All gap slots should be 0
        for (uint256 i = 11; i < 55; i++) {
            bytes32 gapSlot = vm.load(address(vault), bytes32(i));
            assertEq(uint256(gapSlot), 0, string.concat("Vault gap slot ", vm.toString(i), " should be 0"));
        }
        // Total slots: 11 (used) + 44 (gap) = 55 (well within the 50-slot convention per variable group)
    }

    // ──────────────────────────────────────────────────────────────────────────
    // PositionManager Storage Slot Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_pmStorageSlots() public view {
        // Slot 0: nextLeafIndex — 0 (no deposits yet)
        bytes32 leafSlot = vm.load(address(pm), bytes32(uint256(0)));
        assertEq(uint256(leafSlot), 0, "nextLeafIndex at slot 0");

        // Slot 1: currentRoot — non-zero (set during initialization)
        bytes32 rootSlot = vm.load(address(pm), bytes32(uint256(1)));
        assertTrue(uint256(rootSlot) != 0, "currentRoot at slot 1 should be non-zero");

        // Slot 2: currentRootIndex — 0
        bytes32 rootIndexSlot = vm.load(address(pm), bytes32(uint256(2)));
        assertEq(uint256(rootIndexSlot), 0, "currentRootIndex at slot 2");

        // Slot 144: vault address
        bytes32 vaultSlot = vm.load(address(pm), bytes32(uint256(144)));
        assertEq(address(uint160(uint256(vaultSlot))), address(vault), "vault at slot 144");
    }

    function test_pmGapSize() public view {
        // __gap starts at slot 145 and has 49 elements (slots 145-193)
        for (uint256 i = 145; i < 194; i++) {
            bytes32 gapSlot = vm.load(address(pm), bytes32(i));
            assertEq(uint256(gapSlot), 0, string.concat("PM gap slot ", vm.toString(i), " should be 0"));
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Upgrade Safety Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_storageLayout_noCollisionAfterUpgrade() public {
        // Deposit to populate state
        bytes memory proof = hex"1234";
        bytes32[] memory publicInputs = new bytes32[](4);
        publicInputs[0] = bytes32(uint256(1));
        publicInputs[1] = bytes32(uint256(2));
        publicInputs[2] = bytes32(uint256(3));
        publicInputs[3] = bytes32(uint256(4));
        bytes32 commitment = keccak256("storage_test");

        vm.prank(user);
        vault.deposit(commitment, 1 ether, address(token), 0, proof, publicInputs);

        // Capture pre-upgrade storage values
        bytes32 preAdapterCount = vm.load(address(vault), bytes32(uint256(1)));
        bytes32 preVerifier = vm.load(address(vault), bytes32(uint256(5)));
        bytes32 prePM = vm.load(address(vault), bytes32(uint256(6)));

        // Upgrade vault to V2
        PrivacyVaultV2Mock v2Impl = new PrivacyVaultV2Mock();
        vault.upgradeToAndCall(address(v2Impl), "");

        // Verify all critical slots are unchanged after upgrade
        bytes32 postAdapterCount = vm.load(address(vault), bytes32(uint256(1)));
        bytes32 postVerifier = vm.load(address(vault), bytes32(uint256(5)));
        bytes32 postPM = vm.load(address(vault), bytes32(uint256(6)));

        assertEq(preAdapterCount, postAdapterCount, "adapterCount should not change after upgrade");
        assertEq(preVerifier, postVerifier, "zkVerifier should not change after upgrade");
        assertEq(prePM, postPM, "positionManager should not change after upgrade");

        // Verify PM Merkle tree state is also intact
        assertEq(pm.nextLeafIndex(), 1, "PM nextLeafIndex should be 1 after one deposit");
        assertTrue(pm.isKnownRoot(pm.currentRoot()), "PM current root should still be known");
    }
}
