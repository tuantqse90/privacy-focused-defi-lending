// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {PrivacyVaultUpgradeable} from "../../src/PrivacyVaultUpgradeable.sol";
import {PositionManagerUpgradeable} from "../../src/PositionManagerUpgradeable.sol";
import {Relayer} from "../../src/Relayer.sol";
import {MockZKVerifier} from "../mocks/MockZKVerifier.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";
import {IPositionManager} from "../../src/interfaces/IPositionManager.sol";

/// @title BatchOperations
/// @notice Tests for batch deposit, batch relay, and batch insertLeaves.
contract BatchOperationsTest is Test {
    PrivacyVaultUpgradeable vault;
    PositionManagerUpgradeable pm;
    MockZKVerifier mockVerifier;
    MockLendingAdapter mockAdapter;
    MockERC20 token;
    Relayer relayer;

    address owner = address(this);
    address user = address(0x1);
    address relayerAddr = address(0x3);
    address recipient = address(0x2);
    uint256 constant PROTOCOL_ID = 0;
    uint256 constant DEPOSIT_AMOUNT = 1 ether;

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockAdapter = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");

        // Deploy real PositionManagerUpgradeable via proxy
        PositionManagerUpgradeable pmImpl = new PositionManagerUpgradeable();
        PrivacyVaultUpgradeable vaultImpl = new PrivacyVaultUpgradeable();

        uint256 nonce = vm.getNonce(address(this));
        address predictedVaultProxy = vm.computeCreateAddress(address(this), nonce + 1);

        bytes memory pmInitData = abi.encodeCall(
            PositionManagerUpgradeable.initialize,
            (predictedVaultProxy, owner)
        );
        ERC1967Proxy pmProxy = new ERC1967Proxy(address(pmImpl), pmInitData);
        pm = PositionManagerUpgradeable(address(pmProxy));

        bytes memory vaultInitData = abi.encodeCall(
            PrivacyVaultUpgradeable.initialize,
            (address(mockVerifier), address(pm), address(0), owner)
        );
        ERC1967Proxy vaultProxy = new ERC1967Proxy(address(vaultImpl), vaultInitData);
        vault = PrivacyVaultUpgradeable(address(vaultProxy));

        assertEq(address(vault), predictedVaultProxy);

        // Deploy relayer
        relayer = new Relayer(address(vault), owner);
        relayer.addRelayer(relayerAddr);

        // Configure vault
        vault.registerAdapter(PROTOCOL_ID, address(mockAdapter));
        vault.setAllowedDenomination(address(token), DEPOSIT_AMOUNT, true);

        // Fund user
        token.mint(user, 1000 ether);
        vm.prank(user);
        token.approve(address(vault), type(uint256).max);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Helpers
    // ──────────────────────────────────────────────────────────────────────────

    function _depositPI() internal pure returns (bytes32[] memory) {
        bytes32[] memory pis = new bytes32[](4);
        pis[0] = bytes32(uint256(1));
        pis[1] = bytes32(uint256(2));
        pis[2] = bytes32(uint256(3));
        pis[3] = bytes32(uint256(4));
        return pis;
    }

    function _borrowPI(bytes32 root, bytes32 nullifier, bytes32 newCommitment) internal view returns (bytes32[] memory) {
        bytes32[] memory pis = new bytes32[](11);
        pis[0] = root;
        pis[1] = nullifier;
        pis[2] = newCommitment;
        pis[3] = bytes32(DEPOSIT_AMOUNT / 4);
        pis[4] = bytes32(uint256(uint160(recipient)));
        pis[5] = bytes32(PROTOCOL_ID);
        pis[6] = bytes32(uint256(uint160(address(token))));
        return pis;
    }

    function _doBatchDeposit(uint256 count) internal returns (bytes32[] memory commitments) {
        commitments = new bytes32[](count);
        uint256[] memory amounts = new uint256[](count);
        address[] memory assets = new address[](count);
        uint256[] memory protocolIds = new uint256[](count);
        bytes[] memory proofs = new bytes[](count);
        bytes32[][] memory pis = new bytes32[][](count);

        for (uint256 i = 0; i < count; i++) {
            commitments[i] = keccak256(abi.encodePacked("batch_", i));
            amounts[i] = DEPOSIT_AMOUNT;
            assets[i] = address(token);
            protocolIds[i] = PROTOCOL_ID;
            proofs[i] = hex"1234";
            pis[i] = _depositPI();
        }

        vm.prank(user);
        vault.batchDeposit(commitments, amounts, assets, protocolIds, proofs, pis);
    }

    // ══════════════════════════════════════════════════════════════════════════
    // insertLeaves (PositionManager)
    // ══════════════════════════════════════════════════════════════════════════

    function test_insertLeaves_basic() public {
        bytes32[] memory commitments = new bytes32[](3);
        commitments[0] = keccak256("leaf_a");
        commitments[1] = keccak256("leaf_b");
        commitments[2] = keccak256("leaf_c");

        // Call from vault (the authorized caller)
        vm.prank(address(vault));
        uint256[] memory indices = pm.insertLeaves(commitments);

        assertEq(indices.length, 3);
        assertEq(indices[0], 0);
        assertEq(indices[1], 1);
        assertEq(indices[2], 2);
        assertEq(pm.nextLeafIndex(), 3);
    }

    function test_insertLeaves_emitsEvents() public {
        bytes32[] memory commitments = new bytes32[](2);
        commitments[0] = keccak256("event_a");
        commitments[1] = keccak256("event_b");

        vm.prank(address(vault));
        vm.recordLogs();
        pm.insertLeaves(commitments);

        Vm.Log[] memory logs = vm.getRecordedLogs();
        // Should have 2 LeafInserted events
        uint256 leafInsertedCount = 0;
        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].topics[0] == keccak256("LeafInserted(bytes32,uint256,bytes32)")) {
                leafInsertedCount++;
            }
        }
        assertEq(leafInsertedCount, 2);
    }

    function test_insertLeaves_onlyFinalRootInHistory() public {
        // Insert a single leaf first to get a known root
        vm.prank(address(vault));
        pm.insertLeaf(keccak256("setup"));
        bytes32 rootAfterSetup = pm.currentRoot();
        assertTrue(pm.isKnownRoot(rootAfterSetup));

        // Now batch insert 3 leaves
        bytes32[] memory commitments = new bytes32[](3);
        commitments[0] = keccak256("batch_a");
        commitments[1] = keccak256("batch_b");
        commitments[2] = keccak256("batch_c");

        vm.prank(address(vault));
        pm.insertLeaves(commitments);

        // Final root should be known
        bytes32 finalRoot = pm.currentRoot();
        assertTrue(pm.isKnownRoot(finalRoot));

        // The setup root should still be known (only 2 entries in history)
        assertTrue(pm.isKnownRoot(rootAfterSetup));
    }

    function test_insertLeaves_revertEmptyBatch() public {
        bytes32[] memory empty = new bytes32[](0);

        vm.prank(address(vault));
        vm.expectRevert(IPositionManager.EmptyBatch.selector);
        pm.insertLeaves(empty);
    }

    function test_insertLeaves_revertOnlyVault() public {
        bytes32[] memory commitments = new bytes32[](1);
        commitments[0] = keccak256("unauthorized");

        vm.prank(address(0xdead));
        vm.expectRevert(IPositionManager.OnlyVault.selector);
        pm.insertLeaves(commitments);
    }

    // ══════════════════════════════════════════════════════════════════════════
    // batchDeposit (Vault)
    // ══════════════════════════════════════════════════════════════════════════

    function test_batchDeposit_single() public {
        _doBatchDeposit(1);
        assertEq(pm.nextLeafIndex(), 1);
    }

    function test_batchDeposit_three() public {
        _doBatchDeposit(3);
        assertEq(pm.nextLeafIndex(), 3);
    }

    function test_batchDeposit_events() public {
        vm.recordLogs();
        _doBatchDeposit(3);

        Vm.Log[] memory logs = vm.getRecordedLogs();
        uint256 noteCreatedCount = 0;
        uint256 depositCount = 0;
        uint256 batchDepositCount = 0;
        bytes32 noteCreatedSig = keccak256("NoteCreated(bytes32,uint256)");
        bytes32 depositSig = keccak256("Deposit(bytes32,address,uint256)");
        bytes32 batchDepositSig = keccak256("BatchDeposit(uint256)");

        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].topics[0] == noteCreatedSig) noteCreatedCount++;
            if (logs[i].topics[0] == depositSig) depositCount++;
            if (logs[i].topics[0] == batchDepositSig) batchDepositCount++;
        }

        assertEq(noteCreatedCount, 3, "Expected 3 NoteCreated events");
        assertEq(depositCount, 3, "Expected 3 Deposit events");
        assertEq(batchDepositCount, 1, "Expected 1 BatchDeposit event");
    }

    function test_batchDeposit_depositCountUpdated() public {
        _doBatchDeposit(3);
        assertEq(vault.depositCount(address(token), DEPOSIT_AMOUNT), 3);
    }

    function test_batchDeposit_revertEmpty() public {
        bytes32[] memory empty = new bytes32[](0);
        uint256[] memory emptyU = new uint256[](0);
        address[] memory emptyA = new address[](0);
        bytes[] memory emptyB = new bytes[](0);
        bytes32[][] memory emptyPI = new bytes32[][](0);

        vm.prank(user);
        vm.expectRevert(PrivacyVaultUpgradeable.BatchLengthMismatch.selector);
        vault.batchDeposit(empty, emptyU, emptyA, emptyU, emptyB, emptyPI);
    }

    function test_batchDeposit_revertTooLarge() public {
        uint256 count = 11;
        bytes32[] memory commitments = new bytes32[](count);
        uint256[] memory amounts = new uint256[](count);
        address[] memory assets = new address[](count);
        uint256[] memory protocolIds = new uint256[](count);
        bytes[] memory proofs = new bytes[](count);
        bytes32[][] memory pis = new bytes32[][](count);

        for (uint256 i = 0; i < count; i++) {
            commitments[i] = keccak256(abi.encodePacked("large_", i));
            amounts[i] = DEPOSIT_AMOUNT;
            assets[i] = address(token);
            protocolIds[i] = PROTOCOL_ID;
            proofs[i] = hex"1234";
            pis[i] = _depositPI();
        }

        vm.prank(user);
        vm.expectRevert(PrivacyVaultUpgradeable.BatchTooLarge.selector);
        vault.batchDeposit(commitments, amounts, assets, protocolIds, proofs, pis);
    }

    function test_batchDeposit_revertLengthMismatch() public {
        bytes32[] memory commitments = new bytes32[](2);
        commitments[0] = keccak256("a");
        commitments[1] = keccak256("b");

        uint256[] memory amounts = new uint256[](1);
        amounts[0] = DEPOSIT_AMOUNT;

        address[] memory assets = new address[](2);
        assets[0] = address(token);
        assets[1] = address(token);

        uint256[] memory protocolIds = new uint256[](2);
        bytes[] memory proofs = new bytes[](2);
        proofs[0] = hex"1234";
        proofs[1] = hex"1234";
        bytes32[][] memory pis = new bytes32[][](2);
        pis[0] = _depositPI();
        pis[1] = _depositPI();

        vm.prank(user);
        vm.expectRevert(PrivacyVaultUpgradeable.BatchLengthMismatch.selector);
        vault.batchDeposit(commitments, amounts, assets, protocolIds, proofs, pis);
    }

    function test_batchDeposit_revertInvalidDenomination() public {
        bytes32[] memory commitments = new bytes32[](1);
        commitments[0] = keccak256("bad_denom");

        uint256[] memory amounts = new uint256[](1);
        amounts[0] = 999; // Not an allowed denomination

        address[] memory assets = new address[](1);
        assets[0] = address(token);

        uint256[] memory protocolIds = new uint256[](1);
        protocolIds[0] = PROTOCOL_ID;

        bytes[] memory proofs = new bytes[](1);
        proofs[0] = hex"1234";

        bytes32[][] memory pis = new bytes32[][](1);
        pis[0] = _depositPI();

        vm.prank(user);
        vm.expectRevert(PrivacyVaultUpgradeable.InvalidDenomination.selector);
        vault.batchDeposit(commitments, amounts, assets, protocolIds, proofs, pis);
    }

    function test_batchDeposit_revertWhenPaused() public {
        vault.pause();

        bytes32[] memory commitments = new bytes32[](1);
        commitments[0] = keccak256("paused");

        uint256[] memory amounts = new uint256[](1);
        amounts[0] = DEPOSIT_AMOUNT;

        address[] memory assets = new address[](1);
        assets[0] = address(token);

        uint256[] memory protocolIds = new uint256[](1);
        protocolIds[0] = PROTOCOL_ID;

        bytes[] memory proofs = new bytes[](1);
        proofs[0] = hex"1234";

        bytes32[][] memory pis = new bytes32[][](1);
        pis[0] = _depositPI();

        vm.prank(user);
        vm.expectRevert();
        vault.batchDeposit(commitments, amounts, assets, protocolIds, proofs, pis);
    }

    function test_batchDeposit_maxSize() public {
        token.mint(user, 100 ether);
        _doBatchDeposit(10);
        assertEq(pm.nextLeafIndex(), 10);
    }

    // ══════════════════════════════════════════════════════════════════════════
    // batchRelay (Relayer)
    // ══════════════════════════════════════════════════════════════════════════

    function test_batchRelay_twoBorrows() public {
        // Deposit 2 notes first
        _doBatchDeposit(2);
        bytes32 root = pm.currentRoot();

        // Build batch relay for 2 borrows
        uint256[] memory opTypes = new uint256[](2);
        opTypes[0] = relayer.OP_BORROW();
        opTypes[1] = relayer.OP_BORROW();

        bytes[] memory proofs = new bytes[](2);
        proofs[0] = hex"1234";
        proofs[1] = hex"1234";

        bytes32[][] memory pis = new bytes32[][](2);
        pis[0] = _borrowPI(root, keccak256("null_1"), keccak256("new_1"));
        pis[1] = _borrowPI(root, keccak256("null_2"), keccak256("new_2"));

        bytes32[] memory nonces = new bytes32[](2);
        nonces[0] = keccak256("nonce_1");
        nonces[1] = keccak256("nonce_2");

        vm.prank(relayerAddr);
        relayer.batchRelay(opTypes, proofs, pis, nonces);

        // Verify nonces are used
        assertTrue(relayer.usedRelayNonces(nonces[0]));
        assertTrue(relayer.usedRelayNonces(nonces[1]));
    }

    function test_batchRelay_revertUnauthorized() public {
        uint256[] memory opTypes = new uint256[](1);
        opTypes[0] = 1;
        bytes[] memory proofs = new bytes[](1);
        proofs[0] = hex"1234";
        bytes32[][] memory pis = new bytes32[][](1);
        pis[0] = new bytes32[](1);
        bytes32[] memory nonces = new bytes32[](1);
        nonces[0] = keccak256("unauth");

        vm.prank(address(0xbad));
        vm.expectRevert(Relayer.UnauthorizedRelayer.selector);
        relayer.batchRelay(opTypes, proofs, pis, nonces);
    }

    function test_batchRelay_revertNonceReuse() public {
        _doBatchDeposit(2);
        bytes32 root = pm.currentRoot();

        uint256[] memory opTypes = new uint256[](2);
        opTypes[0] = relayer.OP_BORROW();
        opTypes[1] = relayer.OP_BORROW();

        bytes[] memory proofs = new bytes[](2);
        proofs[0] = hex"1234";
        proofs[1] = hex"1234";

        bytes32[][] memory pis = new bytes32[][](2);
        pis[0] = _borrowPI(root, keccak256("null_a"), keccak256("new_a"));
        pis[1] = _borrowPI(root, keccak256("null_b"), keccak256("new_b"));

        // Same nonce for both — should revert
        bytes32[] memory nonces = new bytes32[](2);
        nonces[0] = keccak256("same_nonce");
        nonces[1] = keccak256("same_nonce");

        vm.prank(relayerAddr);
        vm.expectRevert(Relayer.RelayNonceAlreadyUsed.selector);
        relayer.batchRelay(opTypes, proofs, pis, nonces);
    }

    function test_batchRelay_revertEmptyBatch() public {
        uint256[] memory empty = new uint256[](0);
        bytes[] memory emptyB = new bytes[](0);
        bytes32[][] memory emptyPI = new bytes32[][](0);
        bytes32[] memory emptyN = new bytes32[](0);

        vm.prank(relayerAddr);
        vm.expectRevert(Relayer.BatchRelayLengthMismatch.selector);
        relayer.batchRelay(empty, emptyB, emptyPI, emptyN);
    }

    function test_batchRelay_revertTooLarge() public {
        uint256 count = 11;
        uint256[] memory opTypes = new uint256[](count);
        bytes[] memory proofs = new bytes[](count);
        bytes32[][] memory pis = new bytes32[][](count);
        bytes32[] memory nonces = new bytes32[](count);

        for (uint256 i = 0; i < count; i++) {
            opTypes[i] = 1;
            proofs[i] = hex"1234";
            pis[i] = new bytes32[](1);
            nonces[i] = keccak256(abi.encodePacked("nonce_large_", i));
        }

        vm.prank(relayerAddr);
        vm.expectRevert(Relayer.BatchRelayTooLarge.selector);
        relayer.batchRelay(opTypes, proofs, pis, nonces);
    }

    function test_batchRelay_events() public {
        _doBatchDeposit(2);
        bytes32 root = pm.currentRoot();

        uint256[] memory opTypes = new uint256[](2);
        opTypes[0] = relayer.OP_BORROW();
        opTypes[1] = relayer.OP_BORROW();

        bytes[] memory proofs = new bytes[](2);
        proofs[0] = hex"1234";
        proofs[1] = hex"1234";

        bytes32[][] memory pis = new bytes32[][](2);
        pis[0] = _borrowPI(root, keccak256("ev_null_1"), keccak256("ev_new_1"));
        pis[1] = _borrowPI(root, keccak256("ev_null_2"), keccak256("ev_new_2"));

        bytes32[] memory nonces = new bytes32[](2);
        nonces[0] = keccak256("ev_nonce_1");
        nonces[1] = keccak256("ev_nonce_2");

        vm.prank(relayerAddr);
        vm.recordLogs();
        relayer.batchRelay(opTypes, proofs, pis, nonces);

        Vm.Log[] memory logs = vm.getRecordedLogs();
        uint256 relayedCount = 0;
        uint256 batchRelayedCount = 0;
        bytes32 relayedSig = keccak256("Relayed(address,uint256,bytes32)");
        bytes32 batchRelayedSig = keccak256("BatchRelayed(address,uint256)");

        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].topics[0] == relayedSig) relayedCount++;
            if (logs[i].topics[0] == batchRelayedSig) batchRelayedCount++;
        }

        assertEq(relayedCount, 2, "Expected 2 Relayed events");
        assertEq(batchRelayedCount, 1, "Expected 1 BatchRelayed event");
    }
}
