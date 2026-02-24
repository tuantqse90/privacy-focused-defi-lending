# Audit Scope — ShadowLend Privacy Middleware

**Prepared for:** External security auditors
**Date:** 2026-02-25
**Version:** 1.0
**Commit:** `main` branch HEAD

---

## 1. Executive Summary

**ShadowLend** is a non-custodial privacy middleware layer for DeFi lending on **Monad** (EVM-compatible L1). Users interact with underlying lending protocols (Morpho V2, Curvance, TownSquare) through this privacy layer, which hides their identity, collateral amounts, and loan positions using Zero-Knowledge proofs.

**Core design:**
- **UTXO note model** — notes are created and consumed (nullified), never modified in place
- **ZK proofs** — Noir circuits (Ultraplonk/Honk) prove operation validity without revealing amounts
- **Incremental Merkle tree** — depth 20, Poseidon hash (BN254), append-only, 100-root history cache
- **Gasless relayer** — meta-transactions with fee deduction encoded in the ZK proof
- **UUPS proxy pattern** — upgradeable vault and position manager behind 48-hour timelock

**Scope:** All Solidity smart contracts in `contracts/src/`. Off-chain components (Noir circuits, Python services, TypeScript SDK) are **out of scope**.

---

## 2. Contracts In Scope

| # | File | Path | nSLOC | Total Lines | Upgrade Status | Complexity |
|---|------|------|------:|------------:|----------------|------------|
| 1 | PrivacyVaultUpgradeable.sol | `src/PrivacyVaultUpgradeable.sol` | 369 | 557 | **UUPS Proxy** | High |
| 2 | PrivacyVault.sol | `src/PrivacyVault.sol` | 348 | 663 | Immutable (reference) | High |
| 3 | PoseidonT3.sol | `src/PoseidonT3.sol` | 256 | 286 | Library | **Critical** (assembly) |
| 4 | ViewKeyRegistry.sol | `src/ViewKeyRegistry.sol` | 133 | 257 | Immutable | Medium |
| 5 | MorphoAdapter.sol | `src/adapters/MorphoAdapter.sol` | 104 | 222 | Immutable | Medium |
| 6 | PositionManagerUpgradeable.sol | `src/PositionManagerUpgradeable.sol` | 96 | 174 | **UUPS Proxy** | High |
| 7 | PositionManager.sol | `src/PositionManager.sol` | 82 | 190 | Immutable (reference) | Medium |
| 8 | Relayer.sol | `src/Relayer.sol` | 80 | 209 | Immutable | Medium |
| 9 | ZKVerifier.sol | `src/ZKVerifier.sol` | 55 | 187 | Immutable | Low |
| 10 | IMorpho.sol | `src/interfaces/IMorpho.sol` | 33 | 71 | Interface | Low |
| 11 | ILendingAdapter.sol | `src/interfaces/ILendingAdapter.sol` | 18 | 91 | Interface | Low |
| 12 | LiquidationKeyRegistry.sol | `src/LiquidationKeyRegistry.sol` | 18 | 64 | Immutable | Low |
| 13 | IPositionManager.sol | `src/interfaces/IPositionManager.sol` | 15 | 77 | Interface | Low |
| 14 | IZKVerifier.sol | `src/interfaces/IZKVerifier.sol` | 15 | 68 | Interface | Low |

**Total nSLOC: ~1,622**

> **Note:** `PrivacyVault.sol` and `PositionManager.sol` are non-upgradeable reference implementations. The deployed contracts are their upgradeable counterparts. Both are included for completeness as they share core logic.

---

## 3. Out of Scope

| Component | Reason |
|-----------|--------|
| `contracts/test/` | Test files and mock contracts |
| `contracts/script/` | Deployment and upgrade scripts |
| `circuits/` (Noir ZK circuits) | Off-chain client-side proving; separate circuit audit recommended |
| `services/` (Python backend) | Relayer, indexer, liquidation bot — off-chain infrastructure |
| `packages/` (TypeScript SDK) | Client library — no on-chain impact |
| `frontend/` (React app) | UI layer |
| OpenZeppelin library contracts | Audited separately by OZ; pinned at v5.5.0 |
| `contracts/lib/` | Third-party dependencies (OpenZeppelin, forge-std) |

---

## 4. Architecture

### 4.1 UTXO Lifecycle

```
User creates note → ZK proof generated (client-side)
    → Proof submitted to PrivacyVault (directly or via Relayer)
        → ZKVerifier.verify(proof, publicInputs)
        → PositionManager.markNullified(oldNullifier)
        → Adapter.supply/borrow/repay/withdraw/liquidate(...)
        → PositionManager.insertLeaf(newCommitment)
        → Emit EncryptedNoteData (or EncryptedNoteDataHash)
```

### 4.2 Contract Dependency Graph

```
                    ┌──────────────────┐
                    │   TimelockController (48h)   │
                    │   Owner of proxies           │
                    └──────────┬───────┘
                               │ owns
              ┌────────────────┼────────────────┐
              ▼                ▼                 │
   ┌─────────────────┐  ┌──────────────────┐    │
   │  PrivacyVault    │  │ PositionManager  │    │
   │  (ERC1967 Proxy) │  │ (ERC1967 Proxy)  │    │
   │  UUPS upgradeable│  │ UUPS upgradeable │    │
   └───────┬──────────┘  └──────────────────┘    │
           │ calls                ▲               │
           ├──────────────────────┘ insertLeaf    │
           │                        markNullified │
           │                                      │
           ├───▶ ZKVerifier (immutable)           │
           │       via raw .call()                │
           │                                      │
           ├───▶ MorphoAdapter (immutable)        │
           │       vault-gated (onlyVault)        │
           │                                      │
           └───▶ Relayer (immutable)              │
                   authorized relayers only       │
                                                  │
   ┌─────────────────────────┐  ┌────────────────┘
   │  ViewKeyRegistry        │  │  LiquidationKeyRegistry
   │  (immutable)            │  │  (immutable)
   │  Ed25519 view keys      │  │  ECIES secp256k1
   └─────────────────────────┘  └─────────────────────────
```

### 4.3 Proxy Pattern

- **UUPS (ERC1967)** for `PrivacyVaultUpgradeable` and `PositionManagerUpgradeable`
- **TimelockController** with 48-hour delay owns both proxies
- **Pause guardian** can pause without timelock; only owner (timelock) can unpause
- All other contracts are **immutable** (no proxy)
- `_authorizeUpgrade()` restricted to `onlyOwner` (the TimelockController)

### 4.4 Merkle Tree

- Incremental append-only, depth 20 (supports 1,048,576+ leaves)
- Poseidon hash (BN254 scalar field) via `PoseidonT3.sol` library
- Last 100 roots cached in circular buffer (`rootHistory`) for concurrent proof validation
- `isKnownRoot()` validates against cached roots (not just the latest)

---

## 5. External Dependencies

### 5.1 OpenZeppelin Contracts v5.5.0

| Import | Used By |
|--------|---------|
| `@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol` | PrivacyVaultUpgradeable, PositionManagerUpgradeable |
| `@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol` | PrivacyVaultUpgradeable |
| `@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol` | PrivacyVaultUpgradeable, PositionManagerUpgradeable |
| `@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol` | PrivacyVaultUpgradeable, PositionManagerUpgradeable |
| `@openzeppelin/contracts/utils/ReentrancyGuard.sol` | PrivacyVaultUpgradeable, Relayer |
| `@openzeppelin/contracts/token/ERC20/IERC20.sol` | PrivacyVaultUpgradeable, Relayer, MorphoAdapter |
| `@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol` | PrivacyVaultUpgradeable, Relayer, MorphoAdapter |
| `@openzeppelin/contracts/access/Ownable.sol` | ZKVerifier, Relayer, ViewKeyRegistry, LiquidationKeyRegistry, MorphoAdapter |
| `@openzeppelin/contracts/governance/TimelockController.sol` | Deployment (owns proxies) |
| `@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol` | Deployment |

> **Note:** OZ v5.5.0 `ReentrancyGuard` uses ERC-7201 namespaced storage, making it proxy-safe without a separate upgradeable variant. `UUPSUpgradeable` is stateless (no initializer).

### 5.2 Custom Libraries

| Library | Notes |
|---------|-------|
| `PoseidonT3.sol` | **Custom inline assembly** — 195 round constants, 65-round Poseidon permutation (8 full + 57 partial), BN254 field arithmetic. Constants sourced from circomlibjs reference. **Requires manual audit.** |

---

## 6. Access Control Matrix

### 6.1 PrivacyVaultUpgradeable

| Function | Caller | Modifiers |
|----------|--------|-----------|
| `deposit` (6-param) | Anyone | `nonReentrant`, `whenNotPaused` |
| `deposit` (7-param, encrypted) | Anyone | `nonReentrant`, `whenNotPaused` |
| `borrow` (2-param) | Anyone | `nonReentrant`, `whenNotPaused` |
| `borrow` (3-param, encrypted) | Anyone | `nonReentrant`, `whenNotPaused` |
| `repay` (4-param) | Anyone | `nonReentrant`, `whenNotPaused` |
| `repay` (5-param, encrypted) | Anyone | `nonReentrant`, `whenNotPaused` |
| `withdraw` (2-param) | Anyone | `nonReentrant`, `whenNotPaused` |
| `withdraw` (3-param, encrypted) | Anyone | `nonReentrant`, `whenNotPaused` |
| `liquidate` (2-param) | Anyone | `nonReentrant`, `whenNotPaused` |
| `liquidate` (3-param, encrypted) | Anyone | `nonReentrant`, `whenNotPaused` |
| `registerAdapter` | Owner (TimelockController) | `onlyOwner` |
| `removeAdapter` | Owner (TimelockController) | `onlyOwner` |
| `setAllowedDenomination` | Owner (TimelockController) | `onlyOwner` |
| `setAllowedDenominations` | Owner (TimelockController) | `onlyOwner` |
| `setProtocolFee` | Owner (TimelockController) | `onlyOwner` |
| `pause` | Pause guardian **or** owner | Custom check |
| `unpause` | Owner (TimelockController) | `onlyOwner` |
| `setPauseGuardian` | Owner (TimelockController) | `onlyOwner` |
| `setEncryptedDataMode` | Owner (TimelockController) | `onlyOwner` |
| `_authorizeUpgrade` | Owner (TimelockController) | `onlyOwner` |

### 6.2 PositionManagerUpgradeable

| Function | Caller | Modifiers |
|----------|--------|-----------|
| `insertLeaf` | PrivacyVault only | `onlyVault` |
| `markNullified` | PrivacyVault only | `onlyVault` |
| `isKnownRoot` | Anyone (view) | — |
| `isNullified` | Anyone (view) | — |
| `getRoot` | Anyone (view) | — |
| `getLeafIndex` | Anyone (view) | — |
| `_authorizeUpgrade` | Owner (TimelockController) | `onlyOwner` |

### 6.3 Relayer

| Function | Caller | Modifiers |
|----------|--------|-----------|
| `relay` | Authorized relayers | `nonReentrant`, requires `authorizedRelayers[msg.sender]` |
| `addRelayer` | Owner | `onlyOwner` |
| `removeRelayer` | Owner | `onlyOwner` |
| `setMinFee` | Owner | `onlyOwner` |
| `withdrawFees` | Owner | `onlyOwner` |

### 6.4 ZKVerifier

| Function | Caller | Modifiers |
|----------|--------|-----------|
| `verify` | Anyone | — |
| `setVerificationKey` | Owner | `onlyOwner` |
| `getVerificationKey` | Anyone (view) | — |

### 6.5 MorphoAdapter

| Function | Caller | Modifiers |
|----------|--------|-----------|
| `supply` | PrivacyVault only | `onlyVault` |
| `borrow` | PrivacyVault only | `onlyVault` |
| `repay` | PrivacyVault only | `onlyVault` |
| `withdraw` | PrivacyVault only | `onlyVault` |
| `liquidate` | PrivacyVault only | `onlyVault` |
| `setOracle` | Owner | `onlyOwner` |
| `setLiquidationThreshold` | Owner | `onlyOwner` |
| `setLiquidationBonus` | Owner | `onlyOwner` |
| `setCloseFactor` | Owner | `onlyOwner` |

### 6.6 ViewKeyRegistry

| Function | Caller | Modifiers |
|----------|--------|-----------|
| `registerDepositor` | Anyone (self-registration) | — |
| `registerViewKey` | Registered depositor | — |
| `revokeViewKey` | Key owner | — |
| `delegateViewKey` | Key owner | — |
| All `get*` functions | Anyone (view) | — |

### 6.7 LiquidationKeyRegistry

| Function | Caller | Modifiers |
|----------|--------|-----------|
| `setLiquidationKey` | Owner | `onlyOwner` |
| `getLiquidationKey` | Anyone (view) | — |

---

## 7. Known Issues & Accepted Risks

### 7.1 Placeholder ZK Verifier

`ZKVerifier.verify()` is a **placeholder implementation** that returns `true` if a verification key is registered and the proof is non-empty. Real Ultraplonk/Honk pairing logic must be integrated before mainnet deployment. This is annotated with `@custom:audit` in the source.

### 7.2 Placeholder Oracle

`MorphoAdapter.getOraclePrice()` returns a hardcoded `1e18`. Real TWAP oracle integration is pending.

### 7.3 Slither Static Analysis

Slither was run on the full codebase. Results: **0 high-severity, 0 medium-severity findings**. 47 low/informational findings were reviewed and accepted:
- Assembly usage in PoseidonT3 (expected)
- Low-level `.call()` in PrivacyVault → ZKVerifier (by design, since `verify()` emits events)
- Naming convention warnings
- Storage gap informational notices

Report location: `contracts/slither-report.txt`

### 7.4 Mock Contracts in Tests

Test suites use `MockZKVerifier` (always returns true), `MockLendingAdapter`, `MockERC20`, and `MockMaliciousToken`. These are confined to `contracts/test/mocks/` and are **not deployed**.

### 7.5 Non-upgradeable Reference Implementations

`PrivacyVault.sol` and `PositionManager.sol` (non-upgradeable) remain in the source tree as reference implementations. Only their upgradeable counterparts (`*Upgradeable.sol`) are deployed behind proxies.

---

## 8. Areas of Concern

The following areas warrant focused audit attention:

### 8.1 PoseidonT3 Assembly (Critical)

`PoseidonT3.sol` contains ~270 lines of inline assembly implementing the Poseidon permutation over the BN254 scalar field. This includes:
- 195 round constants loaded into memory (0x1860 bytes)
- 9 MDS matrix entries
- 65-round permutation (8 full rounds + 57 partial rounds)
- S-box computation (x^5) with field arithmetic modulo `p = 21888242871839275222246405745257275088548364400416034343698204186575808495617`

**Risk:** Incorrect constants, off-by-one in memory offsets, or modular arithmetic errors could produce weak or broken hashes, undermining the entire Merkle tree and commitment scheme.

### 8.2 UUPS Storage Layout Safety

Both `PrivacyVaultUpgradeable` and `PositionManagerUpgradeable` use UUPS proxy pattern with storage gaps:
- Vault: `__gap[44]` (slots 11-54)
- PositionManager: `__gap[49]` (slots 145-193)

**Risk:** Storage collision between proxy state and implementation state on upgrade. Storage layout tests exist (`StorageLayout.t.sol`, 5 tests) but should be verified against the actual deployed proxy.

### 8.3 Reentrancy via Lending Adapters

The vault calls external lending protocol adapters (`MorphoAdapter.supply()`, `.borrow()`, etc.) which in turn interact with arbitrary external contracts. While `nonReentrant` is applied on all vault entry points:

**Risk:** Cross-contract reentrancy if the adapter or underlying lending protocol calls back into the vault through an unexpected path. The checks-effects-interactions pattern should be verified for all operations.

### 8.4 Nullifier Double-Spend Prevention

Each note can only be consumed once, enforced by `PositionManager.markNullified()`. A used nullifier is stored in `mapping(bytes32 => bool) public nullifiers`.

**Risk:** If proof verification is bypassed or if `markNullified` can be called without proper verification, notes could be double-spent. Verify that every code path through the vault correctly checks and marks nullifiers atomically.

### 8.5 Merkle Root History Window

The position manager caches the last 100 Merkle roots in a circular buffer. Proofs are valid against any cached root.

**Risk:** If more than 100 insertions occur between proof generation and submission, the proof's root may be evicted. This is a liveness issue (not a security issue), but verify that the window size is sufficient and that root validation cannot be bypassed.

### 8.6 Fee Extraction

Protocol fees are capped at `MAX_PROTOCOL_FEE_BPS = 1000` (10%). Fees are deducted from deposit amounts.

**Risk:** Verify the fee cap is enforced on all code paths, including upgrades. Ensure fee changes through `setProtocolFee` cannot bypass the cap. Verify the relayer fee deduction (encoded in ZK proofs) cannot be manipulated.

### 8.7 Raw `.call()` to ZKVerifier

PrivacyVault invokes `ZKVerifier.verify()` via low-level `.call()` instead of a typed interface call, because `verify()` is non-view (it emits events).

**Risk:** Return data decoding errors, gas forwarding issues, or unexpected revert behavior. Verify proper error propagation and return value validation.

### 8.8 Pause Guardian Asymmetry

The pause guardian can pause the vault without timelock approval, but only the owner (TimelockController, 48h delay) can unpause.

**Risk:** A compromised guardian can cause a 48-hour denial of service (pause without recourse until timelock executes unpause). This is a deliberate design trade-off for emergency response, but verify the guardian cannot escalate privileges.

---

## 9. Test Coverage

### 9.1 Summary

**190 Foundry tests across 25 test suites — all passing, 0 failures, 0 skipped.**

### 9.2 Breakdown by Category

| Category | Tests | Suites | Description |
|----------|------:|--------|-------------|
| **Unit** | 158 | 16 | Core logic, access control, storage layout, reentrancy |
| **Fuzz** | 12 | 4 | Randomized inputs, 256 runs each |
| **Invariant** | 12 | 4 | Stateful invariant testing with handler contracts, 256 runs, depth 15 |
| **Performance** | 8 | 1 | Gas benchmarks for all 5 operations |

### 9.3 Unit Test Suites

| Suite | Tests | Target Contract |
|-------|------:|-----------------|
| PrivacyVaultTest | 21 | PrivacyVault.sol |
| PrivacyVaultUpgradeableTest | 20 | PrivacyVaultUpgradeable.sol |
| ViewKeyRegistryTest | 21 | ViewKeyRegistry.sol |
| PositionManagerUpgradeableTest | 14 | PositionManagerUpgradeable.sol |
| AccessControlTest | 11 | Cross-contract access control |
| DenominationsTest | 11 | Denomination validation |
| ZKVerifierTest | 9 | ZKVerifier.sol |
| EncryptedDataModeTest | 8 | Encrypted data mode switching |
| PositionManagerTest | 8 | PositionManager.sol |
| UpgradeTest | 7 | UUPS upgrade lifecycle |
| LiquidationKeyRegistryTest | 6 | LiquidationKeyRegistry.sol |
| PoseidonT3Test | 6 | Poseidon hash correctness |
| StorageLayoutTest | 5 | Storage slot verification via `vm.load` |
| MorphoAdapterTest | 4 | MorphoAdapter.sol |
| RelayerTest | 4 | Relayer.sol |
| ReentrancyTest | 3 | Reentrancy guard validation |

### 9.4 Fuzz Test Suites (256 runs each)

| Suite | Tests | Focus |
|-------|------:|-------|
| VaultFuzz | 5 | Deposit/borrow with random amounts, proofs, fees |
| PositionManagerFuzz | 3 | Random leaf insertions, nullifier marking |
| PoseidonFuzz | 2 | Random input hashing, collision resistance |
| RelayerFuzz | 2 | Random operation types, nonce sequences |

### 9.5 Invariant Test Suites (256 runs, depth 15)

| Suite | Tests | Invariants Checked |
|-------|------:|-------------------|
| PrivacyVaultInvariantTest | 5 | Fee bounds, adapter registry consistency, pause state |
| PositionManagerUpgradeableInvariantTest | 3 | Merkle tree monotonicity, nullifier immutability, root consistency |
| PositionManagerInvariantTest | 2 | Same invariants on non-upgradeable variant |
| RelayerInvariantTest | 2 | Nonce monotonicity, authorized relayer consistency |

### 9.6 Static Analysis

- **Slither**: 0 high/medium findings; 47 low/informational accepted
- Report: `contracts/slither-report.txt`

---

## 10. Build & Run

### 10.1 Prerequisites

- [Foundry](https://book.getfoundry.sh/) (forge, cast, anvil)
- Solidity compiler: `solc 0.8.22`

### 10.2 Build

```bash
cd contracts
forge build
```

> **Note:** `via_ir = true` is enabled in `foundry.toml` (required for stack depth with deep OZ inheritance). Initial compilation takes ~60-90 seconds.

### 10.3 Run Tests

```bash
# All tests (190 tests, ~5 minutes due to invariant suites)
forge test

# Unit tests only (~10 seconds)
forge test --match-path "test/unit/*"

# Verbose output for specific test
forge test --match-test test_deposit -vvvv

# Gas report
forge test --gas-report
```

### 10.4 Foundry Configuration

```toml
[profile.default]
solc_version = "0.8.22"
optimizer = true
optimizer_runs = 200
via_ir = true

[profile.default.fuzz]
runs = 256

[profile.default.invariant]
runs = 256
depth = 15
```

Full config: `contracts/foundry.toml`

---

## 11. Testnet Deployment

**Network:** Monad Testnet (chain ID `10143`)

| Contract | Address | Type |
|----------|---------|------|
| ZKVerifier | `0xEF023A69834aBaad3C461cfe312d028DBDc5aEB3` | Immutable |
| PrivacyVault (Proxy) | `0x8e27D2ceDc8724Bc66A897A086daBf7c19Af646C` | ERC1967 Proxy |
| PrivacyVault (Impl) | `0x1573821c85b18E87b4EfD3a5202f59Cbf87dAA19` | Implementation |
| PositionManager (Proxy) | `0x9DFD971535a33B12c2CcF8dB51C3258759AFAeA8` | ERC1967 Proxy |
| PositionManager (Impl) | `0x013507155c6A928537cd9ce405f2d1752081C1eC` | Implementation |
| Relayer | `0xCeFa92f0521073480C874556C59Ab0b06e38A114` | Immutable |
| MorphoAdapter | `0xE0f65834837Ec9FbE6A002bBE8986453b4CE62B1` | Immutable |
| TimelockController | `0x322A636eb67096235f915a57162877A16cf79700` | Governance |
| LiquidationKeyRegistry | `0xc6017e3D48e0E982Bc8EedcB593Dcc16F5487127` | Immutable |
| ViewKeyRegistry | `0xf4395A9c9933904B0C5D7d71a805f57Ddb7BCF5c` | Immutable |

Deployment artifact: `deployments/monad-testnet-latest.json`
Deployer: `0xE689520cC03166D148d892cc33b692b2Aa6F8Fbc`

**Testnet validation:** 15/15 E2E tests passed (deposit, borrow, repay, withdraw, liquidate lifecycle, multi-deposit, encrypted data, upgrade preservation).

---

## 12. Related Documentation

| Document | Description |
|----------|-------------|
| [`docs/TECHNICAL_SPEC.md`](TECHNICAL_SPEC.md) | Full system architecture, contract specifications, circuit specifications, API reference, gas analysis |
| [`docs/THREAT_MODEL.md`](THREAT_MODEL.md) | 20 threat scenarios, adversary profiles, privacy analysis, incident response procedures |
| [`docs/COMPLIANCE_LEGAL_FRAMEWORK.md`](COMPLIANCE_LEGAL_FRAMEWORK.md) | View key compliance design, sanctions screening, KYC tiers, GDPR analysis |
| [`docs/TOKENOMICS_FEE_MODEL.md`](TOKENOMICS_FEE_MODEL.md) | Fee architecture, relayer economics, liquidation incentives |
| [`docs/DEPLOYMENT_RUNBOOK.md`](DEPLOYMENT_RUNBOOK.md) | Deployment order, Docker/K8s setup, monitoring, disaster recovery |
| [`docs/TESTING_STRATEGY.md`](TESTING_STRATEGY.md) | Test cases, fuzzing strategy, CI/CD pipeline, privacy and performance testing |

---

## 13. Contact

| Role | Contact |
|------|---------|
| Project Lead | `[TODO: name and email]` |
| Technical Lead | `[TODO: name and email]` |
| Security Contact | `[TODO: security@domain.com]` |
| Repository | `[TODO: GitHub URL]` |

---

*This document was prepared for external security audit engagement. Please direct questions to the contacts listed above.*
