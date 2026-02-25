// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {PrivacyVaultUpgradeable} from "../../src/PrivacyVaultUpgradeable.sol";
import {PositionManagerUpgradeable} from "../../src/PositionManagerUpgradeable.sol";
import {MockZKVerifier} from "../mocks/MockZKVerifier.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

/// @title GasBenchmark
/// @notice Gas benchmarks for all 5 vault operations using real UUPS-proxied contracts.
/// @dev Uses real PositionManagerUpgradeable with Poseidon Merkle tree to capture actual gas.
///      MockZKVerifier and MockLendingAdapter are used for non-gas-critical components.
///      Run: forge snapshot --match-contract GasBenchmark
contract GasBenchmark is Test {
    PrivacyVaultUpgradeable vault;
    PositionManagerUpgradeable pm;
    MockZKVerifier mockVerifier;
    MockLendingAdapter mockAdapter;
    MockERC20 token;

    address owner = address(this);
    address user = address(0x1);
    address recipient = address(0x2);
    uint256 constant PROTOCOL_ID = 0;
    uint256 constant DEPOSIT_AMOUNT = 1 ether;

    function setUp() public {
        mockVerifier = new MockZKVerifier();
        mockAdapter = new MockLendingAdapter();
        token = new MockERC20("Test Token", "TT");

        // Deploy PositionManagerUpgradeable via ERC1967Proxy (real Poseidon Merkle tree)
        PositionManagerUpgradeable pmImpl = new PositionManagerUpgradeable();

        // Deploy PrivacyVaultUpgradeable implementation
        PrivacyVaultUpgradeable vaultImpl = new PrivacyVaultUpgradeable();

        // We need the vault proxy address for PM init, so predict it
        // Deploy PM proxy first with a placeholder vault, then update
        // Actually, deploy vault proxy first since PM needs vault address
        uint256 nonce = vm.getNonce(address(this));
        // Next deploy will be PM proxy (nonce), then vault proxy (nonce+1)
        // But PM init needs vault address... use computeCreateAddress
        address predictedVaultProxy = vm.computeCreateAddress(address(this), nonce + 1);

        // Deploy PM proxy with predicted vault address
        bytes memory pmInitData = abi.encodeCall(
            PositionManagerUpgradeable.initialize,
            (predictedVaultProxy, owner)
        );
        ERC1967Proxy pmProxy = new ERC1967Proxy(address(pmImpl), pmInitData);
        pm = PositionManagerUpgradeable(address(pmProxy));

        // Deploy Vault proxy
        bytes memory vaultInitData = abi.encodeCall(
            PrivacyVaultUpgradeable.initialize,
            (address(mockVerifier), address(pm), address(0), owner)
        );
        ERC1967Proxy vaultProxy = new ERC1967Proxy(address(vaultImpl), vaultInitData);
        vault = PrivacyVaultUpgradeable(address(vaultProxy));

        // Verify predicted address is correct
        assertEq(address(vault), predictedVaultProxy, "Vault proxy address mismatch");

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

    function _doDeposit(bytes32 commitment) internal {
        vm.prank(user);
        vault.deposit(commitment, DEPOSIT_AMOUNT, address(token), PROTOCOL_ID, hex"1234", _depositPI());
    }

    function _borrowPI(bytes32 root, bytes32 nullifier, bytes32 newCommitment) internal view returns (bytes32[] memory) {
        bytes32[] memory pis = new bytes32[](11);
        pis[0] = root;
        pis[1] = nullifier;
        pis[2] = newCommitment;
        pis[3] = bytes32(DEPOSIT_AMOUNT / 4); // amount
        pis[4] = bytes32(uint256(uint160(recipient))); // recipient
        pis[5] = bytes32(PROTOCOL_ID); // protocol
        pis[6] = bytes32(uint256(uint160(address(token)))); // borrow asset
        return pis;
    }

    function _repayPI(bytes32 root, bytes32 nullifier, bytes32 newCommitment) internal pure returns (bytes32[] memory) {
        bytes32[] memory pis = new bytes32[](7);
        pis[0] = root;
        pis[1] = nullifier;
        pis[2] = newCommitment;
        pis[3] = bytes32(PROTOCOL_ID); // protocol
        return pis;
    }

    function _withdrawPI(
        bytes32 root,
        bytes32 nullifier,
        bytes32 newCommitment,
        uint256 amount
    ) internal view returns (bytes32[] memory) {
        bytes32[] memory pis = new bytes32[](12);
        pis[0] = root;
        pis[1] = nullifier;
        pis[2] = newCommitment;
        pis[3] = bytes32(amount); // amount
        pis[4] = bytes32(uint256(uint160(recipient))); // recipient
        pis[5] = bytes32(PROTOCOL_ID); // protocol
        pis[6] = bytes32(uint256(uint160(address(token)))); // withdraw asset
        return pis;
    }

    function _liquidatePI(
        bytes32 root,
        bytes32 nullifier,
        bytes32 newCommitment
    ) internal view returns (bytes32[] memory) {
        bytes32[] memory pis = new bytes32[](12);
        pis[0] = root;
        pis[1] = nullifier;
        pis[2] = newCommitment;
        pis[3] = bytes32(DEPOSIT_AMOUNT); // collateral
        pis[4] = bytes32(DEPOSIT_AMOUNT / 2); // debt
        pis[5] = bytes32(PROTOCOL_ID); // protocol
        pis[6] = bytes32(uint256(uint160(recipient))); // liquidator
        pis[7] = bytes32(uint256(uint160(address(token)))); // collateral asset
        pis[8] = bytes32(uint256(uint160(address(token)))); // debt asset
        return pis;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Gas Benchmark Tests
    // ──────────────────────────────────────────────────────────────────────────

    function test_gasBench_deposit_cold() public {
        bytes32 commitment = keccak256("deposit_cold_1");

        vm.prank(user);
        vault.deposit(commitment, DEPOSIT_AMOUNT, address(token), PROTOCOL_ID, hex"1234", _depositPI());

        assertEq(pm.nextLeafIndex(), 1);
    }

    function test_gasBench_deposit_warm() public {
        // First deposit (cold) — not measured
        _doDeposit(keccak256("warm_setup"));

        // Second deposit (warm) — measured
        bytes32 commitment = keccak256("deposit_warm_2");

        vm.prank(user);
        vault.deposit(commitment, DEPOSIT_AMOUNT, address(token), PROTOCOL_ID, hex"1234", _depositPI());

        assertEq(pm.nextLeafIndex(), 2);
    }

    function test_gasBench_borrow() public {
        _doDeposit(keccak256("borrow_setup"));

        bytes32 root = pm.currentRoot();
        bytes32 nullifier = keccak256("borrow_nullifier");
        bytes32 newCommitment = keccak256("borrow_new_commitment");

        vault.borrow(hex"1234", _borrowPI(root, nullifier, newCommitment));

        assertTrue(pm.usedNullifiers(nullifier));
        assertEq(pm.nextLeafIndex(), 2);
    }

    function test_gasBench_repay() public {
        _doDeposit(keccak256("repay_setup_1"));

        // Borrow first (setup)
        bytes32 root1 = pm.currentRoot();
        bytes32 nullifier1 = keccak256("repay_borrow_null");
        bytes32 commitment2 = keccak256("repay_borrow_commit");
        vault.borrow(hex"1234", _borrowPI(root1, nullifier1, commitment2));

        // Mint tokens for repay
        token.mint(user, 10 ether);
        vm.prank(user);
        token.approve(address(vault), type(uint256).max);

        // Repay — measured
        bytes32 root2 = pm.currentRoot();
        bytes32 nullifier2 = keccak256("repay_nullifier");
        bytes32 newCommitment = keccak256("repay_new_commitment");

        vm.prank(user);
        vault.repay(hex"1234", _repayPI(root2, nullifier2, newCommitment), 0.5 ether, address(token));

        assertTrue(pm.usedNullifiers(nullifier2));
    }

    function test_gasBench_withdraw_partial() public {
        _doDeposit(keccak256("withdraw_partial_setup"));

        bytes32 root = pm.currentRoot();
        bytes32 nullifier = keccak256("withdraw_partial_null");
        bytes32 newCommitment = keccak256("withdraw_partial_new");

        vault.withdraw(hex"1234", _withdrawPI(root, nullifier, newCommitment, DEPOSIT_AMOUNT / 2));

        assertTrue(pm.usedNullifiers(nullifier));
        assertEq(pm.nextLeafIndex(), 2); // new commitment inserted
    }

    function test_gasBench_withdraw_full() public {
        _doDeposit(keccak256("withdraw_full_setup"));

        bytes32 root = pm.currentRoot();
        bytes32 nullifier = keccak256("withdraw_full_null");

        // Full withdraw: newCommitment == bytes32(0), no new leaf inserted
        vault.withdraw(hex"1234", _withdrawPI(root, nullifier, bytes32(0), DEPOSIT_AMOUNT));

        assertTrue(pm.usedNullifiers(nullifier));
        assertEq(pm.nextLeafIndex(), 1); // no new leaf
    }

    function test_gasBench_liquidate() public {
        _doDeposit(keccak256("liquidate_setup"));

        bytes32 root = pm.currentRoot();
        bytes32 nullifier = keccak256("liquidate_nullifier");
        bytes32 newCommitment = keccak256("liquidate_new_commitment");

        vault.liquidate(hex"1234", _liquidatePI(root, nullifier, newCommitment));

        assertTrue(pm.usedNullifiers(nullifier));
        assertEq(pm.nextLeafIndex(), 2);
    }

    function test_gasBench_insertLeaf_isolated() public {
        // Measure insertLeaf cost in isolation (called from vault)
        // Do a deposit which includes insertLeaf + other overhead
        // The delta between this and a minimal operation shows Merkle cost
        _doDeposit(keccak256("isolated_leaf_1"));
        _doDeposit(keccak256("isolated_leaf_2"));

        assertEq(pm.nextLeafIndex(), 2);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // Batch Deposit Gas Benchmarks
    // ──────────────────────────────────────────────────────────────────────────

    function _doBatchDeposit(uint256 count) internal {
        bytes32[] memory commitments = new bytes32[](count);
        uint256[] memory amounts = new uint256[](count);
        address[] memory assets = new address[](count);
        uint256[] memory protocolIds = new uint256[](count);
        bytes[] memory proofs = new bytes[](count);
        bytes32[][] memory pis = new bytes32[][](count);

        for (uint256 i = 0; i < count; i++) {
            commitments[i] = keccak256(abi.encodePacked("bench_batch_", i));
            amounts[i] = DEPOSIT_AMOUNT;
            assets[i] = address(token);
            protocolIds[i] = PROTOCOL_ID;
            proofs[i] = hex"1234";
            pis[i] = _depositPI();
        }

        vm.prank(user);
        vault.batchDeposit(commitments, amounts, assets, protocolIds, proofs, pis);
    }

    function test_gasBench_batchDeposit3() public {
        // Warm up storage (first deposit is cold)
        _doDeposit(keccak256("batch3_warmup"));

        // Batch of 3 deposits
        _doBatchDeposit(3);

        assertEq(pm.nextLeafIndex(), 4); // 1 warmup + 3 batch
    }

    function test_gasBench_batchDeposit5() public {
        // Warm up storage
        _doDeposit(keccak256("batch5_warmup"));

        // Batch of 5 deposits
        _doBatchDeposit(5);

        assertEq(pm.nextLeafIndex(), 6); // 1 warmup + 5 batch
    }
}
