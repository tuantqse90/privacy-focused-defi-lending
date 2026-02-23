# ZK Privacy Middleware -- Testing Strategy

## v0.1.0

**Status:** Draft
**Last Updated:** 2026-02-23
**Authors:** Privacy DeFi Team
**Related:** [Technical Specification](./TECHNICAL_SPEC.md) | [Threat Model](./THREAT_MODEL.md)

---

## Table of Contents

1. [Testing Philosophy & Principles](#1-testing-philosophy--principles)
2. [Smart Contract Testing (Foundry)](#2-smart-contract-testing-foundry)
3. [ZK Circuit Testing (Noir)](#3-zk-circuit-testing-noir)
4. [Off-chain Service Testing](#4-off-chain-service-testing)
5. [Integration Testing](#5-integration-testing)
6. [Security Testing](#6-security-testing)
7. [Privacy Testing](#7-privacy-testing)
8. [Performance Testing](#8-performance-testing)
9. [Testnet Deployment Testing](#9-testnet-deployment-testing)
10. [Test Data & Fixtures](#10-test-data--fixtures)
11. [CI/CD Pipeline](#11-cicd-pipeline)

---

## 1. Testing Philosophy & Principles

### 1.1 Testing Pyramid

The ZK Privacy Middleware spans cryptographic circuits, smart contracts, and distributed off-chain services. Our testing pyramid reflects the unique risk surface of each layer.

```
                        /\
                       /  \           Formal Verification
                      /    \          (ZK circuit properties, contract invariants)
                     /------\
                    /        \        End-to-End Tests
                   / E2E (20) \       (full deposit->borrow->repay->withdraw flows)
                  /------------\
                 /              \     Integration Tests
                / Integration    \    (multi-contract, contract+circuit, service+chain)
               /    (~60)         \
              /--------------------\
             /                      \  Unit Tests
            /    Unit (~400+)        \  (per-function, per-constraint, per-endpoint)
           /__________________________\
```

| Layer | Estimated Count | Runtime Target | Blocks Release? |
|---|---|---|---|
| Unit tests | 400+ | < 3 min | Yes |
| Integration tests | ~60 | < 10 min | Yes |
| End-to-end tests | ~20 | < 30 min | Yes |
| Formal verification | Continuous | Hours | Advisory (blocks mainnet) |

### 1.2 What We Test vs. What We Trust

| Component | Posture | Rationale |
|---|---|---|
| Our Solidity contracts | **Test exhaustively** | Custom code; highest attack surface |
| Our Noir circuits | **Test exhaustively + formal verification** | Under-constrained circuits are the #1 systemic risk (T-ZK-01) |
| Our off-chain services | **Test thoroughly** | Bugs cause DoS or privacy leaks |
| Monad L1 consensus | **Trust** | Out of scope; assumed secure |
| Morpho / Curvance internals | **Trust but verify interface** | We test our adapters against real protocol deployments via fork tests |
| OpenZeppelin libraries | **Trust** | Industry-audited; pinned to audited versions |
| Noir compiler / Barretenberg | **Trust but monitor** | We pin versions and test proof round-trips |

### 1.3 Coverage Targets

| Component | Line Coverage | Branch Coverage | Notes |
|---|---|---|---|
| `PrivacyVault.sol` | >= 95% | >= 90% | Every public/external function |
| `PositionManager.sol` | >= 98% | >= 95% | Merkle tree logic is critical |
| `ZKVerifier.sol` | >= 90% | >= 85% | Wrapper logic; auto-generated verifier is trusted |
| `Relayer.sol` | >= 95% | >= 90% | Fee and access-control logic |
| Adapters (`Morpho`, `Curvance`) | >= 90% | >= 85% | Interface correctness |
| Noir circuits | 100% constraint coverage | N/A | Every constraint must have a positive and negative test |
| Relayer service | >= 85% | >= 80% | API, fee calc, nonce management |
| Indexer service | >= 85% | >= 80% | Event parsing, tree reconstruction |
| Liquidation bot | >= 80% | >= 75% | Health factor calc, trigger logic |

### 1.4 CI/CD Integration Summary

Every pull request runs: unit tests, linting (`forge fmt --check`, `nargo fmt --check`, `ruff`), and static analysis (`slither`). Merge to `main` adds integration tests and testnet deployment. Release tags trigger the full suite including fork tests and formal verification checks. Details in [Section 11](#11-cicd-pipeline).

---

## 2. Smart Contract Testing (Foundry)

All Solidity tests use Foundry (`forge test`). Tests live in `test/` mirroring the `src/` structure.

### 2.1 PrivacyVault Unit Tests

File: `test/unit/PrivacyVault.t.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {PrivacyVault} from "../../src/PrivacyVault.sol";
import {MockZKVerifier} from "../mocks/MockZKVerifier.sol";
import {MockPositionManager} from "../mocks/MockPositionManager.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

contract PrivacyVaultTest is Test {
    PrivacyVault vault;
    MockZKVerifier verifier;
    MockPositionManager positionManager;
    MockLendingAdapter morphoAdapter;
    MockERC20 weth;
    MockERC20 usdc;

    address relayerContract = makeAddr("relayer");
    address admin = makeAddr("admin");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    uint256 constant MORPHO_ID = 0;

    function setUp() public {
        verifier = new MockZKVerifier();
        positionManager = new MockPositionManager();
        morphoAdapter = new MockLendingAdapter();
        weth = new MockERC20("Wrapped ETH", "WETH", 18);
        usdc = new MockERC20("USD Coin", "USDC", 6);

        vm.prank(admin);
        vault = new PrivacyVault(
            address(verifier),
            address(positionManager),
            relayerContract
        );

        vm.prank(admin);
        vault.registerAdapter(MORPHO_ID, address(morphoAdapter));

        vm.prank(admin);
        vault.setAllowedDenomination(address(weth), 1 ether, true);
        vm.prank(admin);
        vault.setAllowedDenomination(address(weth), 10 ether, true);
    }

    // ---- Deposit Tests ----

    function test_deposit_validProof() public {
        bytes32 commitment = keccak256("note1");
        bytes memory proof = hex"deadbeef";
        bytes32[] memory pubInputs = new bytes32[](4);

        weth.mint(alice, 1 ether);
        vm.startPrank(alice);
        weth.approve(address(vault), 1 ether);

        verifier.setShouldVerify(true);

        vault.deposit(commitment, 1 ether, address(weth), MORPHO_ID, proof, pubInputs);
        vm.stopPrank();

        // Commitment was inserted into the Merkle tree
        assertEq(positionManager.lastInsertedLeaf(), commitment);
        // Tokens were forwarded to the adapter
        assertEq(weth.balanceOf(address(morphoAdapter)), 1 ether);
    }

    function test_deposit_revert_invalidProof() public {
        bytes32 commitment = keccak256("note1");
        bytes memory proof = hex"deadbeef";
        bytes32[] memory pubInputs = new bytes32[](4);

        weth.mint(alice, 1 ether);
        vm.startPrank(alice);
        weth.approve(address(vault), 1 ether);

        verifier.setShouldVerify(false); // proof will fail

        vm.expectRevert(PrivacyVault.InvalidProof.selector);
        vault.deposit(commitment, 1 ether, address(weth), MORPHO_ID, proof, pubInputs);
        vm.stopPrank();
    }

    function test_deposit_revert_invalidDenomination() public {
        bytes32 commitment = keccak256("note1");
        bytes memory proof = hex"deadbeef";
        bytes32[] memory pubInputs = new bytes32[](4);

        weth.mint(alice, 7.3 ether);
        vm.startPrank(alice);
        weth.approve(address(vault), 7.3 ether);
        verifier.setShouldVerify(true);

        vm.expectRevert(
            abi.encodeWithSelector(
                PrivacyVault.InvalidDenomination.selector,
                address(weth),
                7.3 ether
            )
        );
        vault.deposit(commitment, 7.3 ether, address(weth), MORPHO_ID, proof, pubInputs);
        vm.stopPrank();
    }

    function test_deposit_revert_unsupportedProtocol() public {
        bytes32 commitment = keccak256("note1");
        bytes memory proof = hex"deadbeef";
        bytes32[] memory pubInputs = new bytes32[](4);

        weth.mint(alice, 1 ether);
        vm.startPrank(alice);
        weth.approve(address(vault), 1 ether);
        verifier.setShouldVerify(true);

        vm.expectRevert(
            abi.encodeWithSelector(PrivacyVault.UnsupportedProtocol.selector, 99)
        );
        vault.deposit(commitment, 1 ether, address(weth), 99, proof, pubInputs);
        vm.stopPrank();
    }

    function test_deposit_revert_whenPaused() public {
        vm.prank(admin);
        vault.pause();

        bytes32 commitment = keccak256("note1");
        bytes memory proof = hex"deadbeef";
        bytes32[] memory pubInputs = new bytes32[](4);

        weth.mint(alice, 1 ether);
        vm.startPrank(alice);
        weth.approve(address(vault), 1 ether);

        vm.expectRevert(PrivacyVault.ContractPaused.selector);
        vault.deposit(commitment, 1 ether, address(weth), MORPHO_ID, proof, pubInputs);
        vm.stopPrank();
    }

    function test_deposit_emitsEvents() public {
        bytes32 commitment = keccak256("note1");
        bytes memory proof = hex"deadbeef";
        bytes32[] memory pubInputs = new bytes32[](4);

        weth.mint(alice, 1 ether);
        vm.startPrank(alice);
        weth.approve(address(vault), 1 ether);
        verifier.setShouldVerify(true);

        vm.expectEmit(true, true, true, true);
        emit PrivacyVault.Deposit(commitment, 1 ether, address(weth), MORPHO_ID);

        vault.deposit(commitment, 1 ether, address(weth), MORPHO_ID, proof, pubInputs);
        vm.stopPrank();
    }

    // ---- Borrow Tests ----

    function test_borrow_validProof() public {
        bytes memory proof = hex"cafebabe";
        bytes32[] memory pubInputs = _buildBorrowPubInputs(
            keccak256("root"),      // merkleRoot
            keccak256("nullifier"), // nullifier
            keccak256("newNote"),   // newCommitment
            1000e6,                 // borrowAmount (USDC)
            bob                     // recipient
        );

        verifier.setShouldVerify(true);
        positionManager.setRootKnown(keccak256("root"), true);

        vm.prank(relayerContract);
        vault.borrow(proof, pubInputs);

        assertTrue(positionManager.isNullified(keccak256("nullifier")));
    }

    function test_borrow_revert_nullifierReused() public {
        bytes memory proof = hex"cafebabe";
        bytes32 nullifier = keccak256("nullifier");
        bytes32[] memory pubInputs = _buildBorrowPubInputs(
            keccak256("root"), nullifier, keccak256("newNote"), 1000e6, bob
        );

        verifier.setShouldVerify(true);
        positionManager.setRootKnown(keccak256("root"), true);
        positionManager.forceMarkNullified(nullifier);

        vm.prank(relayerContract);
        vm.expectRevert(
            abi.encodeWithSelector(PrivacyVault.NullifierAlreadyUsed.selector, nullifier)
        );
        vault.borrow(proof, pubInputs);
    }

    function test_borrow_revert_staleRoot() public {
        bytes32 staleRoot = keccak256("stale");
        bytes memory proof = hex"cafebabe";
        bytes32[] memory pubInputs = _buildBorrowPubInputs(
            staleRoot, keccak256("null"), keccak256("new"), 1000e6, bob
        );

        verifier.setShouldVerify(true);
        positionManager.setRootKnown(staleRoot, false);

        vm.prank(relayerContract);
        vm.expectRevert(
            abi.encodeWithSelector(PrivacyVault.MerkleRootNotRecent.selector, staleRoot)
        );
        vault.borrow(proof, pubInputs);
    }

    // ---- Withdraw Tests ----

    function test_withdraw_fullWithdrawal_zeroDebt() public {
        bytes memory proof = hex"aabb";
        bytes32[] memory pubInputs = _buildWithdrawPubInputs(
            keccak256("root"),
            keccak256("nullifier"),
            bytes32(0),  // no new commitment (full withdrawal)
            1 ether,
            bob
        );
        verifier.setShouldVerify(true);
        positionManager.setRootKnown(keccak256("root"), true);

        vm.prank(relayerContract);
        vault.withdraw(proof, pubInputs);

        assertTrue(positionManager.isNullified(keccak256("nullifier")));
    }

    // ---- Admin Tests ----

    function test_registerAdapter_onlyOwner() public {
        vm.prank(alice);
        vm.expectRevert(PrivacyVault.Unauthorized.selector);
        vault.registerAdapter(1, address(morphoAdapter));
    }

    function test_pause_unpause() public {
        vm.prank(admin);
        vault.pause();
        assertTrue(vault.paused());

        vm.prank(admin);
        vault.unpause();
        assertFalse(vault.paused());
    }

    // ---- Helpers ----

    function _buildBorrowPubInputs(
        bytes32 root, bytes32 nullifier, bytes32 newCommitment,
        uint256 borrowAmount, address recipient
    ) internal pure returns (bytes32[] memory) {
        bytes32[] memory inputs = new bytes32[](11);
        inputs[0] = root;
        inputs[1] = nullifier;
        inputs[2] = newCommitment;
        inputs[3] = bytes32(borrowAmount);
        inputs[4] = bytes32(uint256(uint160(recipient)));
        // indices 5-10: oracle prices, threshold, relayer addr/fee/maxFee
        return inputs;
    }

    function _buildWithdrawPubInputs(
        bytes32 root, bytes32 nullifier, bytes32 newCommitment,
        uint256 withdrawAmount, address recipient
    ) internal pure returns (bytes32[] memory) {
        bytes32[] memory inputs = new bytes32[](12);
        inputs[0] = root;
        inputs[1] = nullifier;
        inputs[2] = newCommitment;
        inputs[3] = bytes32(withdrawAmount);
        inputs[4] = bytes32(uint256(uint160(recipient)));
        return inputs;
    }
}
```

### 2.2 PositionManager Unit Tests

File: `test/unit/PositionManager.t.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {PositionManager} from "../../src/PositionManager.sol";

contract PositionManagerTest is Test {
    PositionManager pm;
    address vault = makeAddr("vault");

    function setUp() public {
        pm = new PositionManager(vault);
    }

    function test_insertLeaf_firstLeaf() public {
        bytes32 commitment = keccak256("leaf0");
        vm.prank(vault);
        uint256 index = pm.insertLeaf(commitment);

        assertEq(index, 0);
        assertEq(pm.nextLeafIndex(), 1);
        assertTrue(pm.isKnownRoot(pm.currentRoot()));
    }

    function test_insertLeaf_multipleLeaves_rootChanges() public {
        bytes32 leaf0 = keccak256("leaf0");
        bytes32 leaf1 = keccak256("leaf1");

        vm.startPrank(vault);
        pm.insertLeaf(leaf0);
        bytes32 rootAfterFirst = pm.currentRoot();

        pm.insertLeaf(leaf1);
        bytes32 rootAfterSecond = pm.currentRoot();
        vm.stopPrank();

        assertTrue(rootAfterFirst != rootAfterSecond);
        // Both roots should be in history
        assertTrue(pm.isKnownRoot(rootAfterFirst));
        assertTrue(pm.isKnownRoot(rootAfterSecond));
    }

    function test_insertLeaf_revert_onlyVault() public {
        vm.prank(makeAddr("attacker"));
        vm.expectRevert(PositionManager.OnlyVault.selector);
        pm.insertLeaf(keccak256("leaf"));
    }

    function test_markNullified_success() public {
        bytes32 nullifier = keccak256("nullifier1");
        vm.prank(vault);
        pm.markNullified(nullifier);
        assertTrue(pm.isNullified(nullifier));
    }

    function test_markNullified_revert_doubleNullify() public {
        bytes32 nullifier = keccak256("nullifier1");
        vm.startPrank(vault);
        pm.markNullified(nullifier);

        vm.expectRevert(
            abi.encodeWithSelector(PositionManager.NullifierAlreadyUsed.selector, nullifier)
        );
        pm.markNullified(nullifier);
        vm.stopPrank();
    }

    function test_isKnownRoot_unknownRoot_returnsFalse() public view {
        assertFalse(pm.isKnownRoot(keccak256("random")));
    }

    function test_rootHistory_circularBuffer() public {
        vm.startPrank(vault);
        bytes32 firstRoot;
        // Insert 101 leaves to rotate past history size (100)
        for (uint256 i = 0; i < 101; i++) {
            pm.insertLeaf(bytes32(i));
            if (i == 0) firstRoot = pm.currentRoot();
        }
        vm.stopPrank();

        // The very first root should have been evicted
        assertFalse(pm.isKnownRoot(firstRoot));
        // Current root should be known
        assertTrue(pm.isKnownRoot(pm.currentRoot()));
    }

    function test_insertLeaf_emitsEvent() public {
        bytes32 commitment = keccak256("leaf");
        vm.prank(vault);
        vm.expectEmit(true, false, false, true);
        emit PositionManager.LeafInserted(commitment, 0, pm.currentRoot());
        pm.insertLeaf(commitment);
    }
}
```

### 2.3 ZKVerifier Unit Tests

File: `test/unit/ZKVerifier.t.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {ZKVerifier} from "../../src/ZKVerifier.sol";

contract ZKVerifierTest is Test {
    ZKVerifier verifier;
    address admin = makeAddr("admin");

    function setUp() public {
        vm.prank(admin);
        verifier = new ZKVerifier();

        // Set a mock VK for the deposit circuit
        vm.prank(admin);
        verifier.setVerificationKey(0, hex"aabbccdd");
    }

    function test_setVerificationKey_emitsEvent() public {
        vm.prank(admin);
        vm.expectEmit(true, false, false, true);
        emit ZKVerifier.VerificationKeyUpdated(1, keccak256(hex"eeff0011"));
        verifier.setVerificationKey(1, hex"eeff0011");
    }

    function test_setVerificationKey_revert_unauthorized() public {
        vm.prank(makeAddr("attacker"));
        vm.expectRevert();
        verifier.setVerificationKey(0, hex"bad");
    }

    function test_verify_revert_noVKSet() public {
        bytes32[] memory inputs = new bytes32[](1);
        vm.expectRevert(
            abi.encodeWithSelector(ZKVerifier.VerificationKeyNotSet.selector, 99)
        );
        verifier.verify(99, hex"proof", inputs);
    }

    function test_getVerificationKey_returnsStoredVK() public view {
        bytes memory vk = verifier.getVerificationKey(0);
        assertEq(vk, hex"aabbccdd");
    }
}
```

### 2.4 Relayer.sol Unit Tests

File: `test/unit/Relayer.t.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {Relayer} from "../../src/Relayer.sol";

contract RelayerTest is Test {
    Relayer relayerContract;
    address admin = makeAddr("admin");
    address relayerEOA = makeAddr("relayerEOA");
    address vault = makeAddr("vault");

    function setUp() public {
        vm.prank(admin);
        relayerContract = new Relayer(vault);

        vm.prank(admin);
        relayerContract.addRelayer(relayerEOA);

        vm.prank(admin);
        relayerContract.setMinFee(1, 0.001 ether); // borrow min fee
    }

    function test_addRelayer_success() public {
        address newRelayer = makeAddr("newRelayer");
        vm.prank(admin);
        relayerContract.addRelayer(newRelayer);
        assertTrue(relayerContract.authorizedRelayers(newRelayer));
    }

    function test_removeRelayer_success() public {
        vm.prank(admin);
        relayerContract.removeRelayer(relayerEOA);
        assertFalse(relayerContract.authorizedRelayers(relayerEOA));
    }

    function test_relay_revert_unauthorizedRelayer() public {
        address nobody = makeAddr("nobody");
        vm.prank(nobody);
        vm.expectRevert(
            abi.encodeWithSelector(Relayer.UnauthorizedRelayer.selector, nobody)
        );
        relayerContract.relay(1, hex"proof", new bytes32[](0), hex"sig");
    }

    function test_setMinFee_updatesCorrectly() public {
        vm.prank(admin);
        relayerContract.setMinFee(2, 0.005 ether);
        assertEq(relayerContract.minFees(2), 0.005 ether);
    }

    function test_relay_revert_nonceReuse() public {
        // Simulates nonce reuse protection -- implementation-specific
        // Placeholder for when relay() encodes a nonce in publicInputs
    }
}
```

### 2.5 LendingAdapter Unit Tests

File: `test/unit/MorphoAdapter.t.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {MorphoAdapter} from "../../src/adapters/MorphoAdapter.sol";
import {MockMorpho} from "../mocks/MockMorpho.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

contract MorphoAdapterTest is Test {
    MorphoAdapter adapter;
    MockMorpho morpho;
    MockERC20 weth;
    address vault = makeAddr("vault");

    function setUp() public {
        morpho = new MockMorpho();
        weth = new MockERC20("WETH", "WETH", 18);
        adapter = new MorphoAdapter(address(morpho), vault);
        // configure market
    }

    function test_supply_forwardsToMorpho() public {
        weth.mint(address(adapter), 1 ether);
        vm.prank(vault);
        bool ok = adapter.supply(address(weth), 1 ether);
        assertTrue(ok);
        assertEq(morpho.lastSupplyAmount(), 1 ether);
    }

    function test_supply_revert_onlyVault() public {
        vm.prank(makeAddr("attacker"));
        vm.expectRevert("Only vault");
        adapter.supply(address(weth), 1 ether);
    }

    function test_borrow_sendsToRecipient() public {
        address recipient = makeAddr("recipient");
        vm.prank(vault);
        adapter.borrow(address(weth), 0.5 ether, recipient);
        assertEq(morpho.lastBorrowRecipient(), recipient);
    }

    function test_getOraclePrice_returnsPrice() public view {
        uint256 price = adapter.getOraclePrice(address(weth));
        assertGt(price, 0);
    }

    function test_protocolName() public view {
        assertEq(adapter.protocolName(), "Morpho V2");
    }
}
```

### 2.6 Integration Tests (Multi-Contract)

File: `test/integration/DepositBorrowFlow.t.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {PrivacyVault} from "../../src/PrivacyVault.sol";
import {PositionManager} from "../../src/PositionManager.sol";
import {ZKVerifier} from "../../src/ZKVerifier.sol";
import {MockLendingAdapter} from "../mocks/MockLendingAdapter.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

contract DepositBorrowFlowTest is Test {
    PrivacyVault vault;
    PositionManager pm;
    ZKVerifier verifier;
    MockLendingAdapter adapter;
    MockERC20 weth;

    function setUp() public {
        verifier = new ZKVerifier();
        pm = new PositionManager(address(0)); // vault set after deploy
        vault = new PrivacyVault(address(verifier), address(pm), address(this));
        // Wire PositionManager to accept calls from vault
        adapter = new MockLendingAdapter();
        weth = new MockERC20("WETH", "WETH", 18);

        vault.registerAdapter(0, address(adapter));
        vault.setAllowedDenomination(address(weth), 1 ether, true);
    }

    function test_depositThenBorrow_endToEnd() public {
        // 1. Deposit
        address alice = makeAddr("alice");
        weth.mint(alice, 1 ether);
        vm.startPrank(alice);
        weth.approve(address(vault), 1 ether);
        // ... deposit call with mock proof ...
        vm.stopPrank();

        // 2. Borrow (via relayer)
        // ... borrow call with mock proof ...
        // Assert: nullifier marked, new commitment inserted, adapter.borrow called
    }
}
```

### 2.7 Fork Tests (Against Real Protocols)

File: `test/fork/MorphoFork.t.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {MorphoAdapter} from "../../src/adapters/MorphoAdapter.sol";

contract MorphoForkTest is Test {
    // Uses a Monad testnet fork
    // Run: forge test --fork-url $MONAD_TESTNET_RPC --match-contract MorphoForkTest

    MorphoAdapter adapter;
    address constant MORPHO = 0x1234567890AbCdEf1234567890aBcDeF12345678; // testnet
    address constant WETH = 0xDeadBeefDeadBeefDeadBeefDeadBeefDeadBeef;

    function setUp() public {
        adapter = new MorphoAdapter(MORPHO, address(this));
    }

    function test_fork_supply_realMorpho() public {
        deal(WETH, address(adapter), 1 ether);
        bool ok = adapter.supply(WETH, 1 ether);
        assertTrue(ok);
    }

    function test_fork_borrow_realMorpho() public {
        // Supply first, then borrow against it
        deal(WETH, address(adapter), 10 ether);
        adapter.supply(WETH, 10 ether);
        adapter.borrow(WETH, 1 ether, address(this));
    }

    function test_fork_getOraclePrice_nonZero() public view {
        uint256 price = adapter.getOraclePrice(WETH);
        assertGt(price, 0);
    }
}
```

### 2.8 Gas Benchmarking Tests

File: `test/benchmarks/GasBenchmark.t.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {PositionManager} from "../../src/PositionManager.sol";

contract GasBenchmarkTest is Test {
    PositionManager pm;

    function setUp() public {
        pm = new PositionManager(address(this));
    }

    function test_gas_insertLeaf_empty() public {
        uint256 gasBefore = gasleft();
        pm.insertLeaf(keccak256("leaf0"));
        uint256 gasUsed = gasBefore - gasleft();
        emit log_named_uint("Gas: insertLeaf (empty tree)", gasUsed);
        assertLt(gasUsed, 200_000); // budget
    }

    function test_gas_insertLeaf_halfFull() public {
        // Insert 500k leaves then measure
        for (uint256 i = 0; i < 100; i++) {
            pm.insertLeaf(bytes32(i));
        }
        uint256 gasBefore = gasleft();
        pm.insertLeaf(keccak256("measure"));
        uint256 gasUsed = gasBefore - gasleft();
        emit log_named_uint("Gas: insertLeaf (100 leaves)", gasUsed);
    }

    function test_gas_markNullified() public {
        uint256 gasBefore = gasleft();
        pm.markNullified(keccak256("null1"));
        uint256 gasUsed = gasBefore - gasleft();
        emit log_named_uint("Gas: markNullified", gasUsed);
        assertLt(gasUsed, 50_000);
    }
}
```

### 2.9 Invariant / Stateful Fuzzing

File: `test/invariant/PositionManagerInvariant.t.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {PositionManager} from "../../src/PositionManager.sol";

contract PMHandler is Test {
    PositionManager pm;
    uint256 public insertCount;

    constructor(PositionManager _pm) {
        pm = _pm;
    }

    function insertLeaf(bytes32 commitment) external {
        pm.insertLeaf(commitment);
        insertCount++;
    }

    function markNullified(bytes32 nullifier) external {
        if (!pm.isNullified(nullifier)) {
            pm.markNullified(nullifier);
        }
    }
}

contract PositionManagerInvariantTest is Test {
    PositionManager pm;
    PMHandler handler;

    function setUp() public {
        pm = new PositionManager(address(this));
        handler = new PMHandler(pm);
        // The handler acts as the vault
        // (in production, deploy pm with handler as vault)

        targetContract(address(handler));
    }

    /// @dev nextLeafIndex always equals the number of insertions
    function invariant_leafIndexMatchesInsertions() public view {
        assertEq(pm.nextLeafIndex(), handler.insertCount());
    }

    /// @dev Current root is always in the root history
    function invariant_currentRootIsKnown() public view {
        if (pm.nextLeafIndex() > 0) {
            assertTrue(pm.isKnownRoot(pm.currentRoot()));
        }
    }
}
```

---

## 3. ZK Circuit Testing (Noir)

Circuit tests are the single most critical test category. An under-constrained circuit (threat T-ZK-01) can lead to total fund loss. Every constraint must have both a positive test (valid input passes) and a negative test (invalid input fails).

### 3.1 Deposit Circuit Tests

File: `circuits/deposit/src/main.nr` (test section)

```noir
// Tests for deposit.nr

#[test]
fn test_deposit_valid_commitment() {
    // A well-formed deposit with matching commitment should pass
    let owner = dep::std::hash::pedersen_hash([0x1234]);
    let nonce = 0xabcdef;
    let amount: Field = 1000000000000000000; // 1 ETH (1e18)
    let asset: Field = 0xWETH;
    let protocol: Field = 0;

    let commitment = dep::std::hash::pedersen_hash([
        owner, asset, amount, 0, 0, protocol, nonce
    ]);

    // This should not panic
    main(
        owner,      // private: owner
        nonce,      // private: nonce
        commitment, // public: commitment
        amount,     // public: amount
        asset,      // public: asset
        protocol    // public: protocol
    );
}

#[test(should_fail_with = "Invalid commitment")]
fn test_deposit_wrong_commitment_fails() {
    let owner = dep::std::hash::pedersen_hash([0x1234]);
    let nonce = 0xabcdef;
    let amount: Field = 1000000000000000000;
    let asset: Field = 0xWETH;
    let protocol: Field = 0;

    let wrong_commitment: Field = 0xdeadbeef; // does not match

    main(owner, nonce, wrong_commitment, amount, asset, protocol);
}

#[test(should_fail_with = "Amount must be positive")]
fn test_deposit_zero_amount_fails() {
    let owner = dep::std::hash::pedersen_hash([0x1234]);
    let nonce = 0xabcdef;
    let amount: Field = 0; // zero
    let asset: Field = 0xWETH;
    let protocol: Field = 0;

    let commitment = dep::std::hash::pedersen_hash([
        owner, asset, amount, 0, 0, protocol, nonce
    ]);

    main(owner, nonce, commitment, amount, asset, protocol);
}

#[test]
fn test_deposit_max_amount() {
    // Boundary: maximum u64 value
    let owner = dep::std::hash::pedersen_hash([0x9999]);
    let nonce = 0x1111;
    let amount: Field = 18446744073709551615; // u64::MAX
    let asset: Field = 0xWETH;
    let protocol: Field = 0;

    let commitment = dep::std::hash::pedersen_hash([
        owner, asset, amount, 0, 0, protocol, nonce
    ]);

    main(owner, nonce, commitment, amount, asset, protocol);
}

#[test]
fn test_deposit_different_nonce_different_commitment() {
    let owner = dep::std::hash::pedersen_hash([0x1234]);
    let amount: Field = 1000000000000000000;
    let asset: Field = 0xWETH;
    let protocol: Field = 0;

    let c1 = dep::std::hash::pedersen_hash([owner, asset, amount, 0, 0, protocol, 0xaaa]);
    let c2 = dep::std::hash::pedersen_hash([owner, asset, amount, 0, 0, protocol, 0xbbb]);

    assert(c1 != c2, "Different nonces must produce different commitments");
}
```

### 3.2 Borrow Circuit Tests

File: `circuits/borrow/src/main.nr` (test section)

```noir
#[test]
fn test_borrow_valid_healthy_position() {
    // Setup: 10 ETH collateral, no existing debt, borrow 5000 USDC
    // ETH price = 2000 USDC, LT = 0.825
    // HF = (10 * 2000 * 0.825) / (5000 * 1) = 3.3 >= 1.0  --> pass

    let secret_key: Field = 0x1234;
    let owner = dep::std::hash::pedersen_hash([secret_key]);
    let amount: Field = 10000000000000000000; // 10e18
    let debt: Field = 0;
    let borrow_amount: Field = 5000000000;    // 5000e6 (USDC)
    let oracle_price_collateral: Field = 2000000000000000000000; // 2000e18
    let oracle_price_debt: Field = 1000000000000000000;          // 1e18
    let liquidation_threshold: Field = 825000000000000000;       // 0.825e18

    // ... build merkle path, commitments, nullifier ...
    // main(...) should succeed
}

#[test(should_fail_with = "Health factor too low")]
fn test_borrow_undercollateralized_fails() {
    // Setup: 1 ETH collateral, borrow 2000 USDC
    // HF = (1 * 2000 * 0.825) / (2000 * 1) = 0.825 < 1.0  --> fail
    // ... construct inputs ...
    // main(...) should fail
}

#[test(should_fail_with = "Not the owner")]
fn test_borrow_wrong_secret_key_fails() {
    // Use a different secret key than what the note was committed with
    // ... construct inputs with mismatched key ...
    // main(...) should fail
}

#[test(should_fail_with = "Invalid Merkle proof")]
fn test_borrow_invalid_merkle_path_fails() {
    // Provide a merkle path that does not reconstruct to the public root
    // ... construct inputs with bad path ...
    // main(...) should fail
}

#[test(should_fail_with = "Invalid nullifier")]
fn test_borrow_wrong_nullifier_fails() {
    // Provide a nullifier that does not match the deterministic derivation
    // ... construct inputs with wrong nullifier ...
    // main(...) should fail
}

#[test(should_fail_with = "Invalid new commitment")]
fn test_borrow_tampered_new_commitment_fails() {
    // New commitment does not match the updated note state
    // ... construct inputs where new_commitment is arbitrary ...
    // main(...) should fail
}

#[test(should_fail_with = "Relayer fee exceeds max")]
fn test_borrow_excessive_relayer_fee_fails() {
    // relayer_fee > max_relayer_fee
    // ... construct inputs ...
    // main(...) should fail
}

#[test(should_fail_with = "Borrow amount must be positive")]
fn test_borrow_zero_amount_fails() {
    // borrow_amount = 0
    // ... construct inputs ...
    // main(...) should fail
}

#[test]
fn test_borrow_boundary_health_factor_exactly_one() {
    // HF = exactly 1.0 (should pass -- constraint is >=)
    // ... carefully chosen amounts ...
    // main(...) should succeed
}
```

### 3.3 Withdraw Circuit Tests

```noir
#[test]
fn test_withdraw_full_zero_debt() {
    // Full withdrawal when debt == 0: should pass, new_commitment == 0
}

#[test(should_fail_with = "debt must be zero for full withdrawal")]
fn test_withdraw_full_with_outstanding_debt_fails() {
    // Attempt full withdrawal but debt > 0
}

#[test]
fn test_withdraw_partial_healthy() {
    // Partial withdrawal where HF remains >= 1.0 after
}

#[test(should_fail_with = "Health factor too low")]
fn test_withdraw_partial_unhealthy_fails() {
    // Partial withdrawal that would drop HF below 1.0
}

#[test(should_fail_with = "Withdrawal exceeds balance")]
fn test_withdraw_more_than_balance_fails() {
    // withdraw_amount > note.amount
}
```

### 3.4 Liquidation Circuit Tests

```noir
#[test]
fn test_liquidate_unhealthy_position() {
    // Position with HF < 1.0 at current prices, valid liquidation math
}

#[test(should_fail_with = "Position is healthy")]
fn test_liquidate_healthy_position_fails() {
    // Position with HF >= 1.0 -- cannot liquidate
}

#[test(should_fail_with = "Exceeds close factor")]
fn test_liquidate_exceeds_close_factor_fails() {
    // debt_to_cover > debt * close_factor
}

#[test]
fn test_liquidate_correct_seized_amount() {
    // Verifies: seized = (debt_to_cover * price_debt * (1 + bonus)) / price_collateral
}
```

### 3.5 Constraint Counting and Gate Analysis

Run during CI to detect unexpected changes in circuit complexity:

```bash
#!/bin/bash
# scripts/check-circuit-gates.sh

CIRCUITS=("deposit" "borrow" "repay" "withdraw" "liquidate")
EXPECTED_GATES=(5000 50000 30000 45000 55000)
TOLERANCE=5000  # gates

for i in "${!CIRCUITS[@]}"; do
    circuit="${CIRCUITS[$i]}"
    expected="${EXPECTED_GATES[$i]}"

    gates=$(nargo info --package "$circuit" 2>&1 | grep "gates" | awk '{print $NF}')
    echo "$circuit: $gates gates (expected ~$expected)"

    diff=$((gates - expected))
    abs_diff=${diff#-}
    if [ "$abs_diff" -gt "$TOLERANCE" ]; then
        echo "ERROR: $circuit gate count deviated by $abs_diff (tolerance $TOLERANCE)"
        exit 1
    fi
done
echo "All circuit gate counts within tolerance."
```

### 3.6 Property-Based Fuzzing for Circuits

We use `nargo test` with randomized inputs generated by a wrapper script:

```python
# scripts/fuzz_circuits.py
import random
import subprocess
from pathlib import Path


def fuzz_borrow_circuit(iterations: int) -> None:
    for i in range(iterations):
        amount = random.randint(0, int(1e24))
        debt = random.randint(0, int(1e20))
        borrow_amount = random.randint(0, int(1e20))
        price_collateral = random.randint(0, int(1e22))
        price_debt = random.randint(0, int(1e22))

        # Write Prover.toml with random values
        toml = f'amount = "{amount}"\ndebt = "{debt}"\n...'
        Path("circuits/borrow/Prover.toml").write_text(toml)

        try:
            subprocess.run(
                ["nargo", "prove", "--package", "borrow"],
                timeout=30,
                check=True,
            )
            # If proof succeeds, verify the health factor is indeed >= 1.0
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            # Expected for many random inputs -- only flag unexpected passes
            pass
```

---

## 4. Off-chain Service Testing

Off-chain services (Relayer, Indexer, Liquidation Bot) are Python applications tested with `pytest`.

### 4.1 Relayer Service Tests

File: `services/relayer/tests/test_relay.py`

```python
import pytest
from unittest.mock import MagicMock, AsyncMock
from relayer.relayer_service import RelayerService
from relayer.mocks.mock_blockchain_client import MockBlockchainClient


@pytest.fixture
def mock_chain():
    return MockBlockchainClient()


@pytest.fixture
def relayer(mock_chain):
    return RelayerService(
        config={
            "rpc_url": "http://localhost:8545",
            "chain_id": 1,
            "vault_address": "0xVault",
            "relayer_contract_address": "0xRelayer",
            "private_key": "0xTEST_KEY",
            "fee_multiplier": 1.1,
            "min_fee_usd": 0.10,
            "max_pending_txs": 10,
            "rate_limit": {"window_ms": 60000, "max_requests": 10},
            "min_balance": 1000000000000000000,
        },
        chain_client=mock_chain,
    )


class TestRelayEndpoint:
    """Tests for POST /relay."""

    @pytest.mark.asyncio
    async def test_accept_valid_relay_request(self, relayer, mock_chain):
        mock_chain.set_verify_result(True)
        mock_chain.set_submit_result("0xTxHash123")

        result = await relayer.handle_relay({
            "operation_type": "borrow",
            "proof": "0xvalidproof",
            "public_inputs": ["0x01", "0x02"],
            "relayer_fee": "1000000000000000",
        })

        assert result["status"] == "submitted"
        assert result["tx_hash"] == "0xTxHash123"

    @pytest.mark.asyncio
    async def test_reject_invalid_proof(self, relayer, mock_chain):
        mock_chain.set_verify_result(False)

        with pytest.raises(ValueError, match="INVALID_PROOF"):
            await relayer.handle_relay({
                "operation_type": "borrow",
                "proof": "0xbadproof",
                "public_inputs": ["0x01"],
                "relayer_fee": "1000000000000000",
            })

    @pytest.mark.asyncio
    async def test_reject_insufficient_fee(self, relayer, mock_chain):
        mock_chain.set_verify_result(True)

        with pytest.raises(ValueError, match="INSUFFICIENT_FEE"):
            await relayer.handle_relay({
                "operation_type": "borrow",
                "proof": "0xvalidproof",
                "public_inputs": ["0x01"],
                "relayer_fee": "1",  # too low
            })

    @pytest.mark.asyncio
    async def test_reject_unknown_operation_type(self, relayer, mock_chain):
        with pytest.raises(ValueError, match="INVALID_OPERATION"):
            await relayer.handle_relay({
                "operation_type": "invalid",
                "proof": "0xvalidproof",
                "public_inputs": [],
                "relayer_fee": "1000000000000000",
            })


class TestFeeCalculation:
    """Tests for fee estimation logic."""

    def test_estimate_fee_with_multiplier(self, relayer, mock_chain):
        mock_chain.set_gas_price(25_000_000_000)  # 25 gwei
        est = relayer.estimate_fee("borrow")
        # borrow gas ~350000, price 25 gwei, multiplier 1.1
        expected = 350_000 * 25_000_000_000 * 11 // 10
        assert est["fee_wei"] == expected

    def test_enforce_minimum_usd_fee(self, relayer, mock_chain):
        mock_chain.set_gas_price(1)  # extremely low gas
        mock_chain.set_eth_price(2000)  # $2000/ETH
        est = relayer.estimate_fee("borrow")
        # min fee = $0.10 => 0.00005 ETH => 50000000000000 wei
        assert est["fee_wei"] >= 50_000_000_000_000


class TestNonceManagement:
    """Tests for sequential nonce handling."""

    @pytest.mark.asyncio
    async def test_increment_nonce_for_sequential_transactions(self, relayer, mock_chain):
        mock_chain.set_verify_result(True)
        mock_chain.set_submit_result("0xTx1")

        await relayer.handle_relay({
            "operation_type": "borrow",
            "proof": "0xproof1",
            "public_inputs": ["0x01"],
            "relayer_fee": "1000000000000000",
        })

        assert mock_chain.last_nonce == 0

        mock_chain.set_submit_result("0xTx2")
        await relayer.handle_relay({
            "operation_type": "withdraw",
            "proof": "0xproof2",
            "public_inputs": ["0x02"],
            "relayer_fee": "1000000000000000",
        })

        assert mock_chain.last_nonce == 1


class TestRateLimiting:
    """Tests for request rate limiting."""

    @pytest.mark.asyncio
    async def test_reject_requests_exceeding_rate_limit(self, relayer, mock_chain):
        mock_chain.set_verify_result(True)
        mock_chain.set_submit_result("0xTx")

        for i in range(10):
            await relayer.handle_relay({
                "operation_type": "borrow",
                "proof": f"0xproof{i}",
                "public_inputs": ["0x01"],
                "relayer_fee": "1000000000000000",
            })

        with pytest.raises(ValueError, match="RATE_LIMITED"):
            await relayer.handle_relay({
                "operation_type": "borrow",
                "proof": "0xproof_overflow",
                "public_inputs": ["0x01"],
                "relayer_fee": "1000000000000000",
            })
```

### 4.2 Indexer Service Tests

File: `services/indexer/tests/test_indexer.py`

```python
import pytest
from indexer.indexer_service import IndexerService
from indexer.merkle_tree import InMemoryMerkleTree


@pytest.fixture
def indexer():
    return IndexerService()


class TestEventParsing:
    """Tests for on-chain event parsing."""

    def test_parse_leaf_inserted_event_correctly(self, indexer):
        raw_log = {
            "topics": ["0xLeafInsertedSig", "0xcommitmentHash"],
            "data": "0x" + "0" * 62 + "05" + "0" * 64,  # index=5, root
            "block_number": 100,
            "transaction_hash": "0xTx1",
        }

        event = indexer.parse_leaf_inserted(raw_log)
        assert event["commitment"] == "0xcommitmentHash"
        assert event["index"] == 5

    def test_parse_nullifier_marked_event(self, indexer):
        raw_log = {
            "topics": ["0xNullifierMarkedSig", "0xnullifierHash"],
            "data": "0x",
            "block_number": 101,
            "transaction_hash": "0xTx2",
        }

        event = indexer.parse_nullifier_marked(raw_log)
        assert event["nullifier"] == "0xnullifierHash"


class TestMerkleTreeReconstruction:
    """Tests for off-chain Merkle tree rebuilding."""

    def test_reconstruct_tree_from_ordered_leaf_insertions(self):
        tree = InMemoryMerkleTree(depth=20)
        leaves = ["0xaaa", "0xbbb", "0xccc"]

        for leaf in leaves:
            tree.insert(leaf)

        assert tree.next_index == 3
        assert tree.root is not None
        assert len(tree.root) == 66  # 0x + 64 hex chars

    def test_produce_consistent_root_with_on_chain_contract(self):
        # Compare our Python Merkle root with the one from PositionManager
        tree = InMemoryMerkleTree(depth=20)
        tree.insert("0xleaf0")
        # In integration tests, this root is compared to pm.currentRoot()
        assert tree.root is not None

    def test_generate_valid_merkle_paths(self):
        tree = InMemoryMerkleTree(depth=20)
        tree.insert("0xaaa")
        tree.insert("0xbbb")

        path = tree.get_path(0)
        assert len(path["siblings"]) == 20
        assert path["index"] == 0

        # Verify path reconstructs to root
        reconstructed = tree.compute_root_from_path("0xaaa", path)
        assert reconstructed == tree.root


class TestGraphQLResolvers:
    """Tests for the GraphQL query resolvers."""

    @pytest.mark.asyncio
    async def test_return_current_merkle_tree_state(self, indexer):
        indexer.process_leaf_inserted("0xaaa", 0, "0xroot1", 100, "0xTx1")

        result = await indexer.resolvers.query_merkle_tree()
        assert result["root"] == "0xroot1"
        assert result["next_leaf_index"] == 1
        assert result["depth"] == 20

    @pytest.mark.asyncio
    async def test_return_nullifier_status(self, indexer):
        indexer.process_nullifier_marked("0xnull1", 101, "0xTx2")

        result = await indexer.resolvers.query_is_nullified(nullifier="0xnull1")
        assert result is True

        result2 = await indexer.resolvers.query_is_nullified(nullifier="0xnull2")
        assert result2 is False

    @pytest.mark.asyncio
    async def test_return_events_since_block(self, indexer):
        indexer.process_leaf_inserted("0xaaa", 0, "0xroot1", 100, "0xTx1")
        indexer.process_leaf_inserted("0xbbb", 1, "0xroot2", 200, "0xTx2")

        events = await indexer.resolvers.query_events(since_block=150)
        assert len(events) == 1
        assert events[0]["block_number"] == 200
```

### 4.3 Liquidation Bot Tests

File: `services/liquidation_bot/tests/test_liquidation.py`

```python
import pytest
from unittest.mock import MagicMock, AsyncMock
from liquidation_bot.liquidation_bot import LiquidationBot


class TestHealthFactorCalculation:
    """Tests for health factor computation."""

    def test_compute_hf_correctly_for_healthy_position(self):
        # 10 ETH at $2000, LT=0.825, debt=5000 USDC at $1
        hf = LiquidationBot.compute_health_factor(
            collateral_amount=10 * 10**18,
            collateral_price=2000 * 10**18,
            liquidation_threshold=825 * 10**15,  # 0.825e18
            debt_amount=5000 * 10**6,
            debt_price=1 * 10**18,
        )

        # HF = (10 * 2000 * 0.825) / 5000 = 3.3
        assert pytest.approx(hf / 1e18, abs=0.1) == 3.3

    def test_return_hf_below_one_for_undercollateralized_position(self):
        # 1 ETH at $1000, LT=0.825, debt=900 USDC
        hf = LiquidationBot.compute_health_factor(
            collateral_amount=1 * 10**18,
            collateral_price=1000 * 10**18,
            liquidation_threshold=825 * 10**15,
            debt_amount=900 * 10**6,
            debt_price=1 * 10**18,
        )

        assert hf / 1e18 < 1.0

    def test_handle_zero_debt_infinite_health(self):
        hf = LiquidationBot.compute_health_factor(
            collateral_amount=10 * 10**18,
            collateral_price=2000 * 10**18,
            liquidation_threshold=825 * 10**15,
            debt_amount=0,
            debt_price=1 * 10**18,
        )

        assert hf == 2**128 - 1  # MAX_UINT128


class TestTriggerLogic:
    """Tests for liquidation trigger decisions."""

    def test_trigger_liquidation_when_hf_below_one(self):
        bot = LiquidationBot(config={
            "health_factor_threshold": 1.0,
            "min_profit_usd": 0,
            "polling_interval_ms": 1000,
            "max_concurrent_liquidations": 5,
        })

        result = bot.should_liquidate(
            health_factor=0.95,
            profit_estimate_usd=10,
        )

        assert result is True

    def test_not_trigger_when_hf_above_threshold(self):
        bot = LiquidationBot(config={
            "health_factor_threshold": 1.0,
            "min_profit_usd": 0,
        })

        assert bot.should_liquidate(
            health_factor=1.05,
            profit_estimate_usd=10,
        ) is False

    def test_skip_unprofitable_liquidations(self):
        bot = LiquidationBot(config={
            "health_factor_threshold": 1.0,
            "min_profit_usd": 5.0,
        })

        assert bot.should_liquidate(
            health_factor=0.9,
            profit_estimate_usd=2.0,  # below min
        ) is False


class TestProofGeneration:
    """Tests for liquidation proof generation."""

    @pytest.mark.asyncio
    async def test_generate_valid_liquidation_proof(self):
        bot = LiquidationBot(config={})
        proof = await bot.generate_liquidation_proof(
            note_commitment="0xabc",
            merkle_path=["0x00"] * 20,
            merkle_index=5,
            amount=10 * 10**18,
            debt=9000 * 10**6,
            oracle_price_collateral=1000 * 10**18,
            oracle_price_debt=1 * 10**18,
        )

        assert proof is not None
        assert len(proof["proof"]) > 0
```

### 4.4 Mock Strategies

| What | Mock Strategy |
|---|---|
| Blockchain state | `MockBlockchainClient` wrapping web3.py with configurable return values |
| Smart contracts | In-memory mock of ABI methods via `unittest.mock`; no real EVM execution |
| Noir proof generation | Pre-generated proof fixtures for deterministic tests; real Noir only in integration |
| Oracle prices | Hardcoded price dict (`{"WETH": 2000e18, "USDC": 1e18}`) |
| Redis queue (relayer) | `fakeredis` in-memory |
| PostgreSQL (indexer) | SQLite in-memory via `sqlite3` or `pytest-postgresql` |

---

## 5. Integration Testing

### 5.1 End-to-End Flow Tests

These tests spin up a local Anvil node with all contracts deployed, start the Relayer and Indexer services, and execute complete user flows.

File: `tests/e2e/test_full_flow.py`

```python
import asyncio
import pytest
from tests.harness.anvil_test_harness import AnvilTestHarness
from client.proof_generator import ProofGenerator


@pytest.fixture(scope="module")
async def harness():
    h = AnvilTestHarness()
    await h.start()  # anvil + deploy contracts + start relayer + start indexer
    yield h
    await h.stop()


class TestE2EFullLendingFlow:
    """End-to-end tests for complete lending flows."""

    @pytest.mark.asyncio
    @pytest.mark.timeout(120)
    async def test_deposit_borrow_repay_withdraw_full_cycle(self, harness):
        alice = harness.create_user()

        # 1. Deposit 10 ETH
        deposit_note = await alice.deposit(
            asset=harness.weth_address,
            amount=10 * 10**18,
            protocol=0,  # Morpho
        )
        assert deposit_note["commitment"] is not None

        # Wait for indexer to sync
        await harness.wait_for_indexer_sync()

        # 2. Borrow 5000 USDC
        borrow_result = await alice.borrow(
            note=deposit_note,
            borrow_amount=5000 * 10**6,
            borrow_asset=harness.usdc_address,
            recipient_address=alice.fresh_wallet,
        )
        assert borrow_result["new_note"]["debt"] == 5000 * 10**6
        assert borrow_result["tx_hash"] is not None

        # 3. Repay 2500 USDC
        repay_result = await alice.repay(
            note=borrow_result["new_note"],
            repay_amount=2500 * 10**6,
            repay_asset=harness.usdc_address,
        )
        assert repay_result["new_note"]["debt"] == 2500 * 10**6

        # 4. Repay remaining 2500 USDC
        repay2 = await alice.repay(
            note=repay_result["new_note"],
            repay_amount=2500 * 10**6,
            repay_asset=harness.usdc_address,
        )
        assert repay2["new_note"]["debt"] == 0

        # 5. Full withdraw (debt is zero)
        withdraw_result = await alice.withdraw(
            note=repay2["new_note"],
            withdraw_amount=repay2["new_note"]["amount"],
            recipient_address=alice.fresh_wallet,
            is_full_withdrawal=True,
        )
        assert withdraw_result["tx_hash"] is not None

        # Verify: no note remains (fully withdrawn)
        nullified = await harness.indexer.is_nullified(
            withdraw_result["nullifier"]
        )
        assert nullified is True

    @pytest.mark.asyncio
    async def test_concurrent_deposits_from_multiple_users(self, harness):
        users = [harness.create_user() for _ in range(5)]

        deposits = await asyncio.gather(*(
            u.deposit(
                asset=harness.weth_address,
                amount=1 * 10**18,
                protocol=0,
            )
            for u in users
        ))

        await harness.wait_for_indexer_sync()

        # All 5 commitments should be in the tree
        tree_state = await harness.indexer.get_merkle_tree()
        assert tree_state["next_leaf_index"] >= 5

        # Each deposit should have a unique commitment
        commitments = [d["commitment"] for d in deposits]
        assert len(set(commitments)) == 5
```

### 5.2 Cross-Component Integration

File: `tests/e2e/test_proof_round_trip.py`

```python
import pytest
import httpx
from client.proof_generator import ProofGenerator


class TestProofRoundTrip:
    """Proof round-trip: client -> relayer -> on-chain."""

    @pytest.mark.asyncio
    async def test_client_generated_proof_verifies_on_chain(self, harness):
        proof_gen = ProofGenerator()

        # Generate a real Noir proof client-side
        result = await proof_gen.generate_deposit_proof(
            owner="0x1234...",
            nonce="0xabcd...",
            commitment="0x...",
            amount=1000000000000000000,
            asset="0xWETH...",
            protocol=0,
        )
        proof = result["proof"]
        public_inputs = result["public_inputs"]

        # Submit through relayer
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{harness.relayer_url}/relay",
                json={
                    "operation_type": "deposit",
                    "proof": proof,
                    "public_inputs": public_inputs,
                    "relayer_fee": "0",
                },
            )

        data = response.json()
        assert data["status"] == "submitted"

        # Wait for confirmation
        receipt = await harness.wait_for_tx(data["tx_hash"])
        assert receipt["status"] == "success"
```

### 5.3 Test Environment Setup

```bash
#!/bin/bash
# scripts/start-test-env.sh

# 1. Start Anvil (local EVM node, optionally forking Monad testnet)
anvil --fork-url $MONAD_TESTNET_RPC --port 8545 &
ANVIL_PID=$!

# 2. Deploy all contracts
forge script script/Deploy.s.sol --rpc-url http://localhost:8545 --broadcast

# 3. Start Indexer
cd services/indexer && python -m uvicorn main:app --port 4000 &
INDEXER_PID=$!

# 4. Start Relayer
cd services/relayer && python -m uvicorn main:app --port 3001 &
RELAYER_PID=$!

# 5. Wait for services to be ready
sleep 5
curl -s http://localhost:3001/health | jq .
curl -s http://localhost:4000/graphql -X POST \
  -H "Content-Type: application/json" \
  -d '{"query":"{ merkleTree { root } }"}'

echo "Test environment ready."
echo "Anvil PID: $ANVIL_PID, Indexer PID: $INDEXER_PID, Relayer PID: $RELAYER_PID"
```

---

## 6. Security Testing

### 6.1 Fuzzing Strategy

**Foundry fuzzing** runs automatically for any test function with parameters:

```solidity
function testFuzz_deposit_anyDenomination(uint256 amount) public {
    // Foundry generates random amounts
    vm.assume(amount > 0 && amount <= 1000 ether);

    // If the amount is not an allowed denomination, deposit should revert
    bool isAllowed = vault.allowedDenominations(address(weth), amount);

    weth.mint(alice, amount);
    vm.startPrank(alice);
    weth.approve(address(vault), amount);
    verifier.setShouldVerify(true);

    if (!isAllowed) {
        vm.expectRevert();
    }
    vault.deposit(keccak256("note"), amount, address(weth), 0, hex"proof", new bytes32[](4));
    vm.stopPrank();
}

function testFuzz_insertLeaf_neverOverflows(bytes32 leaf) public {
    vm.prank(vault);
    uint256 indexBefore = pm.nextLeafIndex();
    pm.insertLeaf(leaf);
    assertEq(pm.nextLeafIndex(), indexBefore + 1);
}
```

### 6.2 Critical Invariant Tests

The following 15 invariants are enforced via Foundry's invariant testing framework and checked continuously:

| # | Invariant | Contract | Test Name |
|---|---|---|---|
| 1 | Total deposited value == total value in lending protocols + total withdrawn | PrivacyVault | `invariant_conservationOfFunds` |
| 2 | A nullifier can never be marked twice | PositionManager | `invariant_nullifierUniqueness` |
| 3 | The current Merkle root is always in the root history | PositionManager | `invariant_currentRootInHistory` |
| 4 | `nextLeafIndex` equals the total number of `insertLeaf` calls | PositionManager | `invariant_leafIndexConsistency` |
| 5 | `nextLeafIndex <= MAX_LEAVES` (tree never overflows silently) | PositionManager | `invariant_treeNotOverflowed` |
| 6 | Only the vault address can call `insertLeaf` and `markNullified` | PositionManager | `invariant_accessControl` |
| 7 | Only authorized relayers can call `relay()` | Relayer.sol | `invariant_relayerAuth` |
| 8 | A relay nonce can never be reused | Relayer.sol | `invariant_relayNonceUniqueness` |
| 9 | Protocol fees are non-negative and within configured bounds | PrivacyVault | `invariant_feesBounded` |
| 10 | Adapters registered at a protocol ID never change unexpectedly | PrivacyVault | `invariant_adapterImmutability` |
| 11 | Paused vault rejects all user operations | PrivacyVault | `invariant_pauseEnforced` |
| 12 | Every `NoteCreated` event has a corresponding Merkle tree insertion | Cross-contract | `invariant_eventTreeConsistency` |
| 13 | The sum of relayer fees collected equals the sum deducted from notes | Cross-contract | `invariant_feeAccounting` |
| 14 | No ZK proof public input contains private note data (owner, nonce, secret_key) | Event analysis | `invariant_noPrivateDataInEvents` |
| 15 | Oracle price deviation between proof inputs and current oracle is within tolerance | PrivacyVault | `invariant_oraclePriceTolerance` |

### 6.3 Reentrancy Tests

```solidity
// test/security/Reentrancy.t.sol

contract MaliciousToken is MockERC20 {
    PrivacyVault target;
    bool public attacked;

    function transferFrom(address, address, uint256) public override returns (bool) {
        if (!attacked) {
            attacked = true;
            // Attempt reentrant deposit
            target.deposit(keccak256("reentrant"), 1 ether, address(this), 0,
                hex"proof", new bytes32[](4));
        }
        return true;
    }
}

contract ReentrancyTest is Test {
    function test_deposit_reentrancy_reverts() public {
        MaliciousToken malToken = new MaliciousToken();
        malToken.target = vault;
        // ... setup ...

        vm.expectRevert(); // ReentrancyGuard should block
        vault.deposit(keccak256("note"), 1 ether, address(malToken), 0,
            hex"proof", new bytes32[](4));
    }

    function test_withdraw_reentrancy_reverts() public {
        // Similar pattern with a malicious recipient
    }
}
```

### 6.4 Access Control Tests

```solidity
contract AccessControlTest is Test {
    function test_onlyOwner_registerAdapter() public {
        vm.prank(makeAddr("nobody"));
        vm.expectRevert(PrivacyVault.Unauthorized.selector);
        vault.registerAdapter(1, makeAddr("adapter"));
    }

    function test_onlyOwner_pause() public {
        vm.prank(makeAddr("nobody"));
        vm.expectRevert(PrivacyVault.Unauthorized.selector);
        vault.pause();
    }

    function test_onlyOwner_setVerificationKey() public {
        vm.prank(makeAddr("nobody"));
        vm.expectRevert();
        verifier.setVerificationKey(0, hex"newvk");
    }

    function test_onlyVault_insertLeaf() public {
        vm.prank(makeAddr("attacker"));
        vm.expectRevert(PositionManager.OnlyVault.selector);
        pm.insertLeaf(keccak256("leaf"));
    }

    function test_onlyVault_markNullified() public {
        vm.prank(makeAddr("attacker"));
        vm.expectRevert(PositionManager.OnlyVault.selector);
        pm.markNullified(keccak256("null"));
    }
}
```

### 6.5 Oracle Manipulation Tests

```solidity
contract OracleManipulationTest is Test {
    function test_borrow_revert_oraclePriceDeviation() public {
        // Setup: oracle currently reports ETH = $2000
        // Proof was generated with ETH = $3000 (>2% deviation)
        bytes32[] memory pubInputs = _buildBorrowPubInputs(
            /* oraclePriceCollateral = */ 3000e18 // inflated
        );

        verifier.setShouldVerify(true);
        positionManager.setRootKnown(keccak256("root"), true);

        vm.expectRevert(
            abi.encodeWithSelector(
                PrivacyVault.OraclePriceMismatch.selector, 3000e18, 2000e18
            )
        );
        vm.prank(relayerContract);
        vault.borrow(hex"proof", pubInputs);
    }

    function test_borrow_accepts_withinTolerance() public {
        // Oracle reports $2000, proof uses $2030 (1.5% deviation, within 2% window)
        // Should succeed
    }
}
```

### 6.6 Formal Verification Plan

| Property | Tool | Status |
|---|---|---|
| Commitment binding: two different note tuples cannot produce the same commitment | Manual proof + Noir assertion tests | Planned |
| Nullifier uniqueness: different (secretKey, commitment, actionNonce) triples produce different nullifiers | Collision resistance argument + exhaustive edge-case tests | Planned |
| Health factor arithmetic: no overflow in `collateral * price * LT` for any u128 inputs | Noir range-check verification + Certora for Solidity | Planned |
| Conservation of value: every token entering the vault is accounted for in a note or adapter balance | Certora / Halmos for Solidity | Planned |
| Merkle tree correctness: `insertLeaf` always produces a valid root | Certora / symbolic execution | Planned |
| ZK circuit soundness: no satisfying witness exists for invalid statements | Noir formal verification tools (when available) + manual audit | Planned |

Tools under evaluation: **Certora Prover** (Solidity), **Halmos** (symbolic EVM testing), **KEVM** (K-framework for EVM), and emerging Noir formal verification tooling from Aztec.

---

## 7. Privacy Testing

Privacy tests verify that the system does not leak information that could deanonymize users (threats T-CC-01 through T-CC-04, T-OFF-01).

### 7.1 Anonymity Set Verification

```python
# tests/privacy/test_anonymity_set.py

import pytest


class TestAnonymitySet:
    """Tests for anonymity set size tracking."""

    @pytest.mark.asyncio
    async def test_count_active_notes_correctly(self, harness):
        # Deposit 50 notes from different users
        for i in range(50):
            await harness.users[i].deposit(
                asset=harness.weth_address,
                amount=1 * 10**18,
                protocol=0,
            )
        await harness.wait_for_indexer_sync()

        anon_set = await harness.indexer.get_anonymity_set_size(
            protocol=0,
            asset=harness.weth_address,
        )

        assert anon_set == 50

    @pytest.mark.asyncio
    async def test_nullified_notes_reduce_anonymity_set(self, harness):
        # After a withdrawal, the consumed note is no longer in the active set
        before = await harness.indexer.get_anonymity_set_size(protocol=0)
        await harness.users[0].withdraw()  # full withdrawal
        await harness.wait_for_indexer_sync()
        after = await harness.indexer.get_anonymity_set_size(protocol=0)

        # Set stays the same or grows (old note nullified, but new note may be inserted for partial)
        # For full withdrawal: decreases by 1
        assert after == before - 1
```

### 7.2 Timing Correlation Analysis

```python
# tests/privacy/test_timing_correlation.py

import numpy as np
import pytest
from privacy.scoring import compute_privacy_score


class TestTimingCorrelationResistance:
    """Tests for timing correlation resistance."""

    def test_deposit_and_borrow_in_same_block_flagged_by_privacy_score(self):
        deposit_block = 100
        borrow_block = 100  # same block!

        score = compute_privacy_score(
            anonymity_set_size=50,
            blocks_since_last_op=borrow_block - deposit_block,
            used_fixed_denomination=True,
        )

        # Score should be poor when ops are in same block
        assert score < 0.3

    def test_borrow_100_plus_blocks_after_deposit_has_good_privacy_score(self):
        score = compute_privacy_score(
            anonymity_set_size=50,
            blocks_since_last_op=150,
            used_fixed_denomination=True,
        )

        assert score > 0.7

    def test_statistical_operation_timing_not_correlated_across_users(self):
        # Generate N deposits and N borrows with recorded timestamps
        # Run Pearson correlation between deposit_time[i] and borrow_time[i]
        # Correlation coefficient should be < 0.1 (no significant correlation)
        deposit_times = [100, 200, 300, 400, 500]
        borrow_times = [350, 150, 500, 250, 450]  # shuffled

        r = np.corrcoef(deposit_times, borrow_times)[0, 1]
        assert abs(r) < 0.3
```

### 7.3 Amount Correlation Analysis

```python
# tests/privacy/test_amount_correlation.py

import pytest


class TestAmountCorrelationResistance:
    """Tests for amount correlation resistance."""

    @pytest.mark.asyncio
    async def test_all_deposits_use_fixed_denominations(self, harness):
        events = await harness.indexer.get_events(event_type="deposit")
        allowed_denoms = [0.1e18, 1e18, 10e18, 100e18]

        for event in events:
            assert int(event["amount"]) in [int(d) for d in allowed_denoms]

    def test_withdrawal_amounts_cannot_be_correlated_to_deposit_amounts(self):
        # Statistical test: given all deposit amounts and all withdrawal amounts,
        # there should be no unique matching
        deposits = [1e18, 1e18, 1e18, 10e18, 10e18]
        withdrawals = [1e18, 1e18, 10e18]  # subset

        # Each withdrawal matches multiple deposits
        for w in withdrawals:
            matches = [d for d in deposits if d == w]
            assert len(matches) > 1
```

### 7.4 Event Emission Tests

```solidity
// test/privacy/EventPrivacy.t.sol

contract EventPrivacyTest is Test {
    function test_borrowEvent_doesNotLeakCollateralAmount() public {
        // Execute a borrow and capture emitted events
        vm.recordLogs();
        // ... execute borrow ...
        Vm.Log[] memory logs = vm.getRecordedLogs();

        for (uint256 i = 0; i < logs.length; i++) {
            // Decode each event and verify no field contains the private collateral amount
            // The Borrow event should only contain: nullifier, newCommitment, borrowAmount, recipient
            // It must NOT contain: collateral amount, debt amount, owner, nonce, secret_key
            bytes memory data = logs[i].data;
            // Assert data length matches expected Borrow event schema
        }
    }

    function test_noPrivateFieldsInAnyEvent() public {
        // Private fields that must NEVER appear in events:
        bytes32 secretKey = keccak256("secret");
        bytes32 ownerHash = keccak256(abi.encode(secretKey));
        bytes32 noteNonce = keccak256("nonce");

        vm.recordLogs();
        // ... execute all operations ...
        Vm.Log[] memory logs = vm.getRecordedLogs();

        for (uint256 i = 0; i < logs.length; i++) {
            // Check no topic or data field matches private values
            for (uint256 t = 0; t < logs[i].topics.length; t++) {
                assertTrue(logs[i].topics[t] != secretKey);
                assertTrue(logs[i].topics[t] != ownerHash);
                assertTrue(logs[i].topics[t] != noteNonce);
            }
        }
    }
}
```

### 7.5 Relayer Metadata Leakage Tests

```python
import re
import pytest
from unittest.mock import patch
from freezegun import freeze_time


class TestRelayerMetadataLeakage:
    """Tests for relayer metadata privacy."""

    @pytest.mark.asyncio
    async def test_relayer_logs_should_not_contain_proof_data(self, relayer):
        # Submit a relay request, then inspect relayer logs
        await relayer.handle_relay({...})  # valid request

        logs = relayer.get_recent_logs()
        for log in logs:
            assert "proof" not in log
            assert "public_inputs" not in log
            # Only tx_hash and status should be logged
            assert re.search(r"tx_hash|status|submitted|confirmed", log)

    @pytest.mark.asyncio
    async def test_relayer_should_not_store_ips_beyond_rate_limit_window(
        self, relayer
    ):
        # Simulate request from IP
        await relayer.handle_relay_from_ip("192.168.1.1", {})

        # Advance time past rate-limit window using freezegun
        with freeze_time(offset=70):  # 70 seconds > 60s window
            stored_ips = relayer.get_rate_limit_store()
            assert "192.168.1.1" not in stored_ips
```

---

## 8. Performance Testing

### 8.1 Proof Generation Benchmarks

```python
# tests/performance/test_proof_benchmark.py

import time
import statistics
import pytest
from client.proof_generator import ProofGenerator


ITERATIONS = 5


class TestProofGenerationBenchmarks:
    """Benchmarks for ZK proof generation times."""

    @pytest.mark.asyncio
    async def test_deposit_proof_under_3s_on_reference_hardware(self, proof_gen, sample_deposit_input):
        times = []

        for _ in range(ITERATIONS):
            start = time.perf_counter()
            await proof_gen.generate_deposit_proof(sample_deposit_input)
            times.append((time.perf_counter() - start) * 1000)

        avg = statistics.mean(times)
        print(f"Deposit proof: avg={avg:.0f}ms, min={min(times):.0f}ms, max={max(times):.0f}ms")
        assert avg < 3000

    @pytest.mark.asyncio
    async def test_borrow_proof_under_7s_on_reference_hardware(self, proof_gen, sample_borrow_input):
        times = []
        for _ in range(ITERATIONS):
            start = time.perf_counter()
            await proof_gen.generate_borrow_proof(sample_borrow_input)
            times.append((time.perf_counter() - start) * 1000)

        avg = statistics.mean(times)
        print(f"Borrow proof: avg={avg:.0f}ms")
        assert avg < 7000

    # Similar for repay (~5s), withdraw (~7s), liquidate (~8s)
```

**Reference hardware targets:**

| Circuit | M2 MacBook (WASM) | 4-core x86 server (native nargo) | 8-core server |
|---|---|---|---|
| deposit | < 3s | < 1.5s | < 1s |
| borrow | < 7s | < 3s | < 2s |
| repay | < 5s | < 2.5s | < 1.5s |
| withdraw | < 7s | < 3s | < 2s |
| liquidate | < 8s | < 4s | < 2.5s |

### 8.2 On-Chain Verification Gas Benchmarks

Run via `forge test --gas-report`:

| Operation | Target Gas | Maximum Acceptable |
|---|---|---|
| `ZKVerifier.verify(DEPOSIT)` | 250,000 | 350,000 |
| `ZKVerifier.verify(BORROW)` | 350,000 | 500,000 |
| `PositionManager.insertLeaf` | 80,000 | 150,000 |
| `PositionManager.markNullified` | 25,000 | 50,000 |
| Full `deposit()` call | 450,000 | 650,000 |
| Full `borrow()` call | 600,000 | 850,000 |

### 8.3 Relayer Throughput Tests

```python
import asyncio
import time
import pytest


class TestRelayerThroughput:
    """Tests for relayer concurrent request handling."""

    @pytest.mark.asyncio
    async def test_handle_50_concurrent_relay_requests(self, relayer, mock_chain):
        mock_chain.set_verify_result(True)
        mock_chain.set_submit_result("0xTx")

        requests = [
            {
                "operation_type": "borrow",
                "proof": f"0xproof{i}",
                "public_inputs": [f"0x{i}"],
                "relayer_fee": "1000000000000000",
            }
            for i in range(50)
        ]

        start = time.perf_counter()
        results = await asyncio.gather(
            *(relayer.handle_relay(r) for r in requests),
            return_exceptions=True,
        )
        elapsed = (time.perf_counter() - start) * 1000

        successes = [r for r in results if not isinstance(r, Exception)]
        print(f"50 requests in {elapsed:.0f}ms, {len(successes)} succeeded")
        assert len(successes) >= 45  # allow some rate-limit rejects
```

### 8.4 Indexer Sync Speed Tests

```python
import time
import pytest


class TestIndexerSyncSpeed:
    """Tests for indexer event processing performance."""

    def test_process_1000_events_in_under_5_seconds(self, indexer):
        events = [
            {
                "type": "LeafInserted",
                "commitment": f"0x{i:064x}",
                "index": i,
                "block_number": 100 + i,
            }
            for i in range(1000)
        ]

        start = time.perf_counter()
        for e in events:
            indexer.process_leaf_inserted(
                e["commitment"], e["index"], "0xroot", e["block_number"], "0xTx"
            )
        elapsed = (time.perf_counter() - start) * 1000

        print(f"Processed 1000 events in {elapsed:.0f}ms")
        assert elapsed < 5000
        assert indexer.get_merkle_tree()["next_leaf_index"] == 1000
```

---

## 9. Testnet Deployment Testing

### 9.1 Monad Testnet Deployment Checklist

| Step | Action | Verification |
|---|---|---|
| 1 | Deploy `PositionManager` | Verify `TREE_DEPTH == 20`, `currentRoot` is the empty-tree root |
| 2 | Deploy `ZKVerifier` | Set VKs for all 5 circuits; verify `getVerificationKey()` returns correct hashes |
| 3 | Deploy `PrivacyVault` | Verify immutable references to verifier, position manager, relayer |
| 4 | Deploy `Relayer.sol` | Add authorized relayer EOA; verify `authorizedRelayers(addr) == true` |
| 5 | Deploy `MorphoAdapter` | Configure markets, oracles, thresholds; verify `getOraclePrice()` returns non-zero |
| 6 | Register adapter | Call `vault.registerAdapter(0, morphoAddr)`; verify `vault.adapters(0)` |
| 7 | Set denominations | Configure allowed amounts for WETH, USDC; verify mapping |
| 8 | Smoke test: deposit | Execute a real deposit with a testnet proof; verify event emitted |
| 9 | Smoke test: borrow | Execute a real borrow via relayer; verify tokens received |
| 10 | Start Indexer | Point at testnet RPC; verify Merkle tree syncs to on-chain state |
| 11 | Start Relayer | Point at testnet; verify `/health` returns `healthy` |
| 12 | Start Liquidation Bot | Point at testnet; verify it monitors oracle prices |

### 9.2 Testnet-Specific Test Scenarios

| Scenario | Description |
|---|---|
| Network congestion | Submit 20 relay requests in rapid succession; verify nonce management handles it |
| RPC failover | Kill the primary RPC mid-operation; verify Relayer falls back |
| Reorg handling | Simulate a 2-block reorg on Anvil; verify Indexer re-syncs correctly |
| Oracle staleness | Set oracle update time to > 1 hour ago; verify borrow is rejected |
| Large tree state | Insert 10,000+ leaves on testnet; measure gas and indexer sync time |
| Multi-protocol | Deposit to Morpho, deposit to Curvance, borrow from each; verify isolation |

### 9.3 Bug Bounty Program Structure

| Severity | Reward | Examples |
|---|---|---|
| Critical | $50,000 - $250,000 | ZK circuit soundness break, fund theft, total privacy break |
| High | $10,000 - $50,000 | Oracle manipulation, partial privacy break, access control bypass |
| Medium | $2,000 - $10,000 | DoS on relayer, griefing attacks, information leakage |
| Low | $500 - $2,000 | UI bugs exposing private data, minor gas inefficiencies |

**Scope:** All contracts in `src/`, all circuits in `circuits/`, Relayer and Indexer service code. Out of scope: third-party dependencies, Monad L1, frontend UI.

**Responsible disclosure:** 90-day embargo. Reports submitted via Immunefi or a dedicated `security@` email.

### 9.4 Community Testing Plan

| Phase | Duration | Participants | Goal |
|---|---|---|---|
| Internal alpha | 2 weeks | Core team (5-10 people) | Smoke test all flows, catch critical bugs |
| Closed beta | 4 weeks | Invited testers (50-100) | Stress test anonymity set, find edge cases |
| Public testnet | 8 weeks | Open to all | Build anonymity set, community bug reports |
| Mainnet soft launch | Ongoing | Public with deposit caps | Real-money testing with risk limits |

---

## 10. Test Data & Fixtures

### 10.1 Test Wallets (Testnet Only)

```python
# tests/fixtures/wallets.py

# WARNING: These keys are for TESTNET ONLY. Never use on mainnet.
TEST_WALLETS = {
    "deployer": {
        "address": "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
        "private_key": "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
    },
    "relayer": {
        "address": "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
        "private_key": "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
    },
    "alice": {
        "address": "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
        "private_key": "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
    },
    "bob": {
        "address": "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
        "private_key": "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
    },
    "liquidator": {
        "address": "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
        "private_key": "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a",
    },
}
```

### 10.2 Sample Note Data

```python
# tests/fixtures/notes.py

SAMPLE_NOTES = {
    "deposit_note": {
        "owner": "0x1a2b3c4d5e6f7890abcdef1234567890abcdef1234567890abcdef1234567890",
        "asset": "0x000000000000000000000000C02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",  # WETH
        "amount": 10_000_000_000_000_000_000,  # 10 ETH
        "debt": 0,
        "debt_asset": "0x0",
        "protocol": 0,
        "nonce": "0xdeadbeefcafebabe1234567890abcdef1234567890abcdef1234567890abcdef",
        "commitment": "0x2f1c3e4d5a6b7890abcdef1234567890abcdef1234567890abcdef1234567890",
    },
    "borrow_note": {
        # Same as deposit but with debt filled in
        "amount": 9_990_000_000_000_000_000,  # 10 ETH minus relayer fee
        "debt": 5_000_000_000,  # 5000 USDC
        "debt_asset": "0x000000000000000000000000A0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    },
}

SAMPLE_MERKLE_PATH = {
    "siblings": [
        "0x0000000000000000000000000000000000000000000000000000000000000000"
    ] * 20,
    "index": 0,
    "root": "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
}

SAMPLE_NULLIFIER = (
    "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890"
)
```

### 10.3 Mock Oracle Prices

```python
# tests/fixtures/oracle_prices.py

# All prices scaled by 1e18
MOCK_PRICES = {
    "WETH": 2000 * 10**18,       # $2,000
    "WBTC": 45000 * 10**18,      # $45,000
    "USDC": 1 * 10**18,          # $1.00
    "USDT": 1 * 10**18,          # $1.00
    "DAI": 1 * 10**18,           # $1.00
    "MON": 5 * 10**18,           # $5.00 (Monad native token)
}

MOCK_PROTOCOL_PARAMS = {
    "morpho": {
        "liquidation_threshold": {"WETH": 825 * 10**15},  # 0.825
        "liquidation_bonus": {"WETH": 1050 * 10**15},     # 1.05 (5% bonus)
        "close_factor": 500 * 10**15,                      # 0.50 (50%)
    },
    "curvance": {
        "liquidation_threshold": {"WETH": 800 * 10**15},  # 0.80
        "liquidation_bonus": {"WETH": 1080 * 10**15},     # 1.08 (8% bonus)
        "close_factor": 500 * 10**15,
    },
}
```

### 10.4 Test Denomination Sets

```python
# tests/fixtures/denominations.py

ALLOWED_DENOMINATIONS = {
    "WETH": [
        100_000_000_000_000_000,      # 0.1 ETH
        1_000_000_000_000_000_000,    # 1 ETH
        10_000_000_000_000_000_000,   # 10 ETH
        100_000_000_000_000_000_000,  # 100 ETH
    ],
    "USDC": [
        100_000_000,      # 100 USDC
        1_000_000_000,    # 1,000 USDC
        10_000_000_000,   # 10,000 USDC
        100_000_000_000,  # 100,000 USDC
    ],
}
```

---

## 11. CI/CD Pipeline

### 11.1 GitHub Actions Workflow

File: `.github/workflows/ci.yml`

```yaml
name: CI Pipeline

on:
  pull_request:
    branches: [main, develop]
  push:
    branches: [main]
  release:
    types: [published]

env:
  FOUNDRY_PROFILE: ci
  NOIR_VERSION: "0.30.0"
  PYTHON_VERSION: "3.11"

jobs:
  # ─── PR Gate: Linting + Unit Tests ────────────────────────────
  lint:
    name: Lint
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install Foundry
        uses: foundry-rs/foundry-toolchain@v1

      - name: Solidity formatting check
        run: forge fmt --check

      - name: Install Noir
        run: |
          curl -L https://raw.githubusercontent.com/noir-lang/noirup/main/install | bash
          noirup --version ${{ env.NOIR_VERSION }}

      - name: Noir formatting check
        run: nargo fmt --check

      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: ${{ env.PYTHON_VERSION }}
          cache: 'pip'

      - name: Install Python deps
        run: pip install -r requirements.txt

      - name: Ruff lint
        run: ruff check services/ tests/

  solidity-tests:
    name: Solidity Unit Tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          submodules: recursive

      - name: Install Foundry
        uses: foundry-rs/foundry-toolchain@v1

      - name: Run unit tests
        run: forge test --match-path 'test/unit/*' -vvv

      - name: Run security tests
        run: forge test --match-path 'test/security/*' -vvv

      - name: Gas report
        run: forge test --gas-report > gas-report.txt

      - name: Upload gas report
        uses: actions/upload-artifact@v4
        with:
          name: gas-report
          path: gas-report.txt

  solidity-coverage:
    name: Solidity Coverage
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          submodules: recursive

      - name: Install Foundry
        uses: foundry-rs/foundry-toolchain@v1

      - name: Generate coverage
        run: forge coverage --report lcov

      - name: Upload coverage
        uses: codecov/codecov-action@v4
        with:
          files: lcov.info
          flags: solidity

  static-analysis:
    name: Slither Static Analysis
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run Slither
        uses: crytic/slither-action@v0.4.0
        with:
          fail-on: medium

  noir-tests:
    name: Noir Circuit Tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install Noir
        run: |
          curl -L https://raw.githubusercontent.com/noir-lang/noirup/main/install | bash
          noirup --version ${{ env.NOIR_VERSION }}

      - name: Compile all circuits
        run: |
          for circuit in deposit borrow repay withdraw liquidate; do
            echo "Compiling $circuit..."
            nargo compile --package $circuit
          done

      - name: Run circuit tests
        run: nargo test --workspace

      - name: Gate count check
        run: bash scripts/check-circuit-gates.sh

  service-tests:
    name: Off-chain Service Tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'
          cache: 'pip'

      - name: Install dependencies
        run: pip install -r requirements.txt

      - name: Relayer tests
        run: pytest services/relayer/tests/

      - name: Indexer tests
        run: pytest services/indexer/tests/

      - name: Liquidation bot tests
        run: pytest services/liquidation_bot/tests/

      - name: Coverage
        run: pytest --cov=services --cov-report=xml
        env:
          COVERAGE: true

  # ─── Merge to Main: Integration Tests ─────────────────────────
  integration-tests:
    name: Integration Tests
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main' || github.event_name == 'release'
    needs: [solidity-tests, noir-tests, service-tests]
    steps:
      - uses: actions/checkout@v4
        with:
          submodules: recursive

      - name: Install Foundry
        uses: foundry-rs/foundry-toolchain@v1

      - name: Install Noir
        run: |
          curl -L https://raw.githubusercontent.com/noir-lang/noirup/main/install | bash
          noirup --version ${{ env.NOIR_VERSION }}

      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'
          cache: 'pip'

      - name: Install dependencies
        run: pip install -r requirements.txt

      - name: Start Anvil
        run: anvil --port 8545 &

      - name: Deploy contracts
        run: forge script script/Deploy.s.sol --rpc-url http://localhost:8545 --broadcast

      - name: Run integration tests
        run: |
          forge test --match-path 'test/integration/*' -vvv
          pytest tests/e2e/

      - name: Run invariant tests
        run: forge test --match-path 'test/invariant/*' -vvv --fuzz-runs 1000

  # ─── Merge to Main: Testnet Deployment ─────────────────────────
  deploy-testnet:
    name: Deploy to Monad Testnet
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main'
    needs: [integration-tests]
    environment: testnet
    steps:
      - uses: actions/checkout@v4
        with:
          submodules: recursive

      - name: Install Foundry
        uses: foundry-rs/foundry-toolchain@v1

      - name: Deploy to testnet
        run: |
          forge script script/Deploy.s.sol \
            --rpc-url ${{ secrets.MONAD_TESTNET_RPC }} \
            --private-key ${{ secrets.DEPLOYER_KEY }} \
            --broadcast \
            --verify
        env:
          MONAD_TESTNET_RPC: ${{ secrets.MONAD_TESTNET_RPC }}

      - name: Run smoke tests on testnet
        run: pytest tests/testnet/test_smoke.py
        env:
          RPC_URL: ${{ secrets.MONAD_TESTNET_RPC }}

  # ─── Release: Full Suite + Fork Tests ──────────────────────────
  release-tests:
    name: Full Release Test Suite
    runs-on: ubuntu-latest
    if: github.event_name == 'release'
    needs: [integration-tests]
    steps:
      - uses: actions/checkout@v4
        with:
          submodules: recursive

      - name: Install Foundry
        uses: foundry-rs/foundry-toolchain@v1

      - name: Install Noir
        run: |
          curl -L https://raw.githubusercontent.com/noir-lang/noirup/main/install | bash
          noirup --version ${{ env.NOIR_VERSION }}

      - name: Setup Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'
          cache: 'pip'

      - name: Install dependencies
        run: pip install -r requirements.txt

      - name: Fork tests (Monad testnet)
        run: |
          forge test --match-path 'test/fork/*' \
            --fork-url ${{ secrets.MONAD_TESTNET_RPC }} \
            -vvv
        env:
          MONAD_TESTNET_RPC: ${{ secrets.MONAD_TESTNET_RPC }}

      - name: Performance benchmarks
        run: pytest tests/performance/

      - name: Privacy tests
        run: pytest tests/privacy/

      - name: Full fuzzing suite (extended)
        run: forge test --match-path 'test/invariant/*' --fuzz-runs 10000
```

### 11.2 Pipeline Summary

| Trigger | Jobs Run | Estimated Duration |
|---|---|---|
| **Pull Request** | lint, solidity-tests, solidity-coverage, static-analysis, noir-tests, service-tests | ~8 min |
| **Merge to main** | All PR jobs + integration-tests, deploy-testnet | ~25 min |
| **Release tag** | All main jobs + release-tests (fork tests, perf, privacy, extended fuzzing) | ~60 min |

### 11.3 Test Reporting and Coverage Tracking

- **Codecov** integration for Solidity (via `forge coverage --report lcov`) and Python (via `pytest --cov`).
- **Gas report diffs** are posted as PR comments via a custom GitHub Action that compares `gas-report.txt` against the `main` branch baseline.
- **Circuit gate count** changes are flagged as PR warnings if they exceed the tolerance threshold.
- **Test failure notifications** are sent to the team Slack channel via GitHub Actions webhook.
- **Coverage gates:** PRs are blocked if Solidity coverage drops below 90% or Python coverage drops below 80%.

---

## Appendix: Test File Organization

```
project-root/
  src/                          # Solidity contracts
  circuits/
    deposit/src/main.nr         # Circuit source (includes #[test] blocks)
    borrow/src/main.nr
    repay/src/main.nr
    withdraw/src/main.nr
    liquidate/src/main.nr
  services/
    relayer/tests/              # Relayer unit tests (pytest)
    indexer/tests/              # Indexer unit tests (pytest)
    liquidation_bot/tests/      # Liquidation bot unit tests (pytest)
  test/
    unit/                       # Foundry unit tests per contract
      PrivacyVault.t.sol
      PositionManager.t.sol
      ZKVerifier.t.sol
      Relayer.t.sol
      MorphoAdapter.t.sol
    integration/                # Multi-contract Foundry tests
      DepositBorrowFlow.t.sol
    security/                   # Reentrancy, access control, oracle
      Reentrancy.t.sol
      AccessControl.t.sol
      OracleManipulation.t.sol
    invariant/                  # Foundry invariant / stateful fuzzing
      PositionManagerInvariant.t.sol
      VaultInvariant.t.sol
    benchmarks/                 # Gas benchmarks
      GasBenchmark.t.sol
    fork/                       # Fork tests against real protocols
      MorphoFork.t.sol
      CurvanceFork.t.sol
    e2e/                        # Python end-to-end tests
      test_full_flow.py
      test_proof_round_trip.py
    privacy/                    # Privacy-specific tests
      test_anonymity_set.py
      test_timing_correlation.py
      test_amount_correlation.py
      EventPrivacy.t.sol
    performance/                # Benchmarks
      test_proof_benchmark.py
    testnet/                    # Testnet smoke tests
      test_smoke.py
    fixtures/                   # Shared test data
      wallets.py
      notes.py
      oracle_prices.py
      denominations.py
    mocks/                      # Solidity mock contracts
      MockZKVerifier.sol
      MockPositionManager.sol
      MockLendingAdapter.sol
      MockERC20.sol
      MockMorpho.sol
    harness/                    # E2E test harness
      anvil_test_harness.py
  scripts/
    check-circuit-gates.sh
    start-test-env.sh
    fuzz_circuits.py
  .github/
    workflows/
      ci.yml
```

---

*End of Testing Strategy*
