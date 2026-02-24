# Project Progress

## Phase 1: Project Scaffolding + Core Contracts + Deposit Circuit — COMPLETE

**Completed:** 2026-02-23 19:45

### Deliverables

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Project scaffolding | Done | Root configs, Foundry, Noir, Python services, pnpm workspace |
| 2 | Smart contracts | Done | All 11 source files compiling |
| 3 | Deposit circuit (Noir) | Done | Full implementation + 4 tests (requires nargo to run) |
| 4 | Foundry unit tests | Done | 32/32 passing |
| 5 | Docker Compose | Done | Postgres 16, Redis 7.2, Anvil |
| 6 | Deploy script | Done | Full stack deployment with address prediction |

### Files Created (65 total)

**Root (5)**
- `.gitignore`, `.env.example`, `turbo.json`, `pnpm-workspace.yaml`, `package.json`

**Contracts — Source (11)**
- `contracts/src/interfaces/` — `IZKVerifier.sol`, `IPositionManager.sol`, `ILendingAdapter.sol`, `IMorpho.sol`
- `contracts/src/` — `PositionManager.sol`, `ZKVerifier.sol`, `PrivacyVault.sol`, `Relayer.sol`
- `contracts/src/adapters/` — `MorphoAdapter.sol`
- `contracts/foundry.toml`, `contracts/remappings.txt`

**Contracts — Tests & Mocks (12)**
- `contracts/test/mocks/` — `MockZKVerifier.sol`, `MockPositionManager.sol`, `MockLendingAdapter.sol`, `MockERC20.sol`, `MockMorpho.sol`
- `contracts/test/unit/` — `PrivacyVault.t.sol` (9 tests), `PositionManager.t.sol` (8 tests), `ZKVerifier.t.sol` (5 tests), `Relayer.t.sol` (4 tests), `MorphoAdapter.t.sol` (4 tests)
- `contracts/test/invariant/` — `PositionManagerInvariant.t.sol` (2 invariants)
- `contracts/script/Deploy.s.sol`

**Circuits (13)**
- `circuits/lib/` — shared library (`compute_commitment` using Pedersen hash)
- `circuits/deposit/` — full circuit + Prover.toml + 4 tests
- `circuits/borrow/`, `circuits/repay/`, `circuits/withdraw/`, `circuits/liquidate/` — stubs

**Python Services (19)**
- `services/docker-compose.yml`
- `services/relayer/` — pyproject.toml, src/, tests/, Dockerfile
- `services/indexer/` — pyproject.toml, src/, tests/, Dockerfile
- `services/liquidation_bot/` — pyproject.toml, src/, tests/, Dockerfile

**Frontend/SDK (4)**
- `packages/sdk/`, `packages/core/`, `packages/relayer-client/`, `frontend/` — package.json stubs

### Test Results

```
forge test — 32/32 passing

  PrivacyVault.t.sol      9 tests  (deposit, borrow, events, reverts, pause)
  PositionManager.t.sol   8 tests  (insertLeaf, nullifiers, root history, circular buffer)
  ZKVerifier.t.sol        5 tests  (VK management, verify, access control)
  Relayer.t.sol           4 tests  (relay, nonce reuse, authorization)
  MorphoAdapter.t.sol     4 tests  (supply, borrow, access control, metadata)
  Invariant               2 tests  (leaf index consistency, root always known)
```

### Key Architecture Decisions Made
- `keccak256` used as placeholder hash in Merkle tree (swap to Pedersen/Poseidon later — TODO-2)
- ZKVerifier.verify() is non-view (emits events); PrivacyVault calls it via raw `.call()`
- Deploy script uses `vm.computeCreateAddress` to solve PositionManager ↔ PrivacyVault circular dependency
- MockZKVerifier always returns true — real Noir verifier integration deferred to Phase 2

---

## Phase 2: Remaining ZK Circuits + Verifier Prep — COMPLETE

**Completed:** 2026-02-23 21:30

### Deliverables

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Shared library enhancements | Done | 5 new functions + 5 constants added to `circuits/lib/src/lib.nr` |
| 2 | Borrow circuit | Done | 9 constraints, 8 Noir tests, Prover.toml |
| 3 | Repay circuit | Done | 8 constraints, 7 Noir tests, Prover.toml |
| 4 | Withdraw circuit | Done | 10 constraints (full + partial modes), 9 Noir tests, Prover.toml |
| 5 | Liquidate circuit | Done | 10 constraints, division-free seized calc, 8 Noir tests, Prover.toml |
| 6 | ZKVerifier PI count validation | Done | 5 PI count constants + `_expectedPublicInputCount()` helper |
| 7 | New Foundry tests | Done | 13 new tests (repay 3, withdraw 3, liquidate 3, ZKVerifier PI 4) |

### Test Results

```
forge test — 45/45 passing (32 existing + 13 new)

  PrivacyVault.t.sol      18 tests (+9: repay 3, withdraw 3, liquidate 3)
  ZKVerifier.t.sol         9 tests (+4: PI count validation per circuit)
  PositionManager.t.sol    8 tests (unchanged)
  Relayer.t.sol            4 tests (unchanged)
  MorphoAdapter.t.sol      4 tests (unchanged)
  Invariant                2 tests (unchanged)
```

### Known Limitations

- Noir circuits cannot be compiled/tested locally (nargo not installed)
- Merkle hash mismatch: circuits use Pedersen, contracts use keccak256 (TODO-2)
- Liquidation key design is placeholder — threshold decryption vs timelock TBD (TODO-1)
- Health factor comparison uses Field.lt() — safe for values up to ~2^254 (our max ~1e54)

---

## Phase 3: Python Service Implementation — COMPLETE

**Completed:** 2026-02-23 21:45

### Summary

All three Python backend services fully implemented with APIs, database models, Merkle tree reconstruction, and comprehensive tests.

| Service | Tests | Status |
|---------|-------|--------|
| Indexer | 22/22 | All passing |
| Relayer | 20/20 | All passing |
| Liquidation Bot | 16/16 | All passing |
| **Total** | **58/58** | **All passing** |

### Indexer Service — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | SQLAlchemy models | Done | 5 tables: merkle_leaves, nullifiers, merkle_roots, protocol_events, sync_state |
| 2 | Database engine | Done | Async SQLAlchemy + async_sessionmaker |
| 3 | Alembic setup | Done | alembic.ini, env.py, script.py.mako, 001_initial_schema.py |
| 4 | Merkle tree | Done | Python keccak256 incremental tree mirroring PositionManager.sol |
| 5 | Event listener | Done | Polls LeafInserted, NullifierMarked, Deposit/Borrow/Repay/Withdrawal/Liquidation |
| 6 | Indexer service | Done | Orchestrator: poll → DB + tree update → sync state advancement |
| 7 | GraphQL schema | Done | Strawberry: merkleTree, merklePath, isNullified, events, roots queries |
| 8 | Config + main | Done | Lifespan with background indexer loop, GraphQL router |
| 9 | Tests | Done | 22 tests: merkle tree (8), graphql (5), models (3), events (3), indexer service (3) |

#### Files Created/Modified (24)
- `src/models/` — base.py, merkle_leaf.py, nullifier.py, merkle_root.py, protocol_event.py, sync_state.py, __init__.py
- `src/database.py` — async engine + session factory
- `src/merkle/` — __init__.py, tree.py (IncrementalMerkleTree)
- `src/services/` — __init__.py, event_listener.py, indexer_service.py
- `src/resolvers/` — __init__.py, schema.py (Strawberry GraphQL)
- `alembic/` — env.py, script.py.mako, versions/001_initial_schema.py
- `alembic.ini`
- Modified: `src/config.py` (added vault/PM addresses, poll interval, batch size)
- Modified: `src/main.py` (lifespan, GraphQL router, background indexer loop)

### Relayer Service — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Pydantic models | Done | OperationType enum, OP_TYPE_MAP, PI_COUNT_MAP, request/response models |
| 2 | Web3Service | Done | Relayer.sol ABI, submit_relay, get_tx_receipt, gas/balance/nonce helpers |
| 3 | NonceManager | Done | Redis-backed atomic nonce with chain sync |
| 4 | FeeService | Done | Per-operation gas estimates, configurable fee multiplier |
| 5 | Celery app + task | Done | JSON serializer, acks_late, 3 retries, 5s delay |
| 6 | Routes | Done | POST /relay, GET /status/{tx_hash}, GET /fee-estimate |
| 7 | Middleware | Done | Rate limiting (Redis sliding window, hashed IPs), structured logging |
| 8 | Config + main | Done | Lifespan with Web3/nonce/fee init, router includes, middleware |
| 9 | Tests | Done | 20 tests: relay route (5), status (3), fee (3), submit task (3), nonce (3), web3 (3) |

#### Files Created/Modified (18)
- `src/models.py` — Pydantic models + enums + constants
- `src/services/` — __init__.py, web3_service.py, nonce_manager.py, fee_service.py
- `src/tasks/` — __init__.py, celery_app.py, submit_tx.py
- `src/routes/` — __init__.py, relay.py, status.py, fee.py
- `src/middleware/` — __init__.py, rate_limit.py, logging_middleware.py
- Modified: `src/config.py` (fee_multiplier, max_pending_txs, rate limits)
- Modified: `src/main.py` (lifespan, routers, middleware)

### Liquidation Bot — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Models | Done | PositionData, HealthStatus, BotStatus |
| 2 | PriceService | Done | Oracle prices, LT, bonus, close factor from adapter contracts |
| 3 | IndexerClient | Done | Async httpx client for Indexer GraphQL API |
| 4 | PositionMonitor | Done | Health factor calc: HF = (collateral * price_c * LT) / (debt * price_d * BPS) |
| 5 | LiquidationProver | Done | Stub returning placeholder proofs (real nargo integration deferred) |
| 6 | LiquidationService | Done | Orchestrator: scan → prove → submit to relayer via HTTP |
| 7 | Admin routes | Done | GET /admin/status, POST /admin/positions, DELETE /admin/positions/{commitment} |
| 8 | Config + main | Done | Lifespan with monitoring loop, adapter addresses from JSON env var |
| 9 | Tests | Done | 16 tests: monitor (6), price service (3), indexer client (3), admin routes (4) |

#### Files Created/Modified (14)
- `src/models.py` — PositionData, HealthStatus, BotStatus
- `src/monitor.py` — PositionMonitor with health factor calculation
- `src/prover.py` — Placeholder proof generator
- `src/services/` — __init__.py, price_service.py, indexer_client.py, liquidation_service.py
- `src/routes/` — __init__.py, admin.py
- Modified: `src/config.py` (relayer/indexer URLs, poll interval, adapter addresses)
- Modified: `src/main.py` (lifespan, admin routes, monitoring loop)

### Infrastructure Updates — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | pyproject.toml updates | Done | structlog (all), aiosqlite+greenlet (indexer dev), fakeredis (relayer dev), httpx (liq bot) |
| 2 | Docker Compose | Done | Added indexer, relayer, relayer-worker, liquidation-bot services with health checks |

### Total Phase 3 File Count

- **New Python files:** 53
- **Modified Python files:** 6
- **Config/migration files:** 4
- **Docker Compose:** 1 modified
- **pyproject.toml:** 3 modified
- **Grand total:** ~67 files touched

---

## Phase 4: TypeScript SDK — COMPLETE

**Completed:** 2026-02-23 22:45

### Summary

Full TypeScript SDK implemented across 4 workspace packages with types, crypto, proof generation (stub), relayer HTTP client, GraphQL Merkle tree client, contract ABIs, and the PrivacyClient orchestrator. All packages build cleanly and pass tests.

| Package | Tests | Status |
|---------|-------|--------|
| @privacy-defi/core | 35/35 | All passing |
| @privacy-defi/circuits | 16/16 | All passing |
| @privacy-defi/relayer-client | 14/14 | All passing |
| @privacy-defi/sdk | 29/29 | All passing |
| **Total** | **94/94** | **All passing** |

### @privacy-defi/core — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Type definitions | Done | Note, operations, config, proof, relayer types (6 files) |
| 2 | Constants | Done | TREE_DEPTH, CIRCUIT_IDS, PI_COUNTS, OP_TYPES, SCALE_FACTOR |
| 3 | Error classes | Done | 14 error classes (PrivacySDKError base + 13 specialized) |
| 4 | Crypto: Pedersen hash | Done | keccak256 placeholder (matches PositionManager.sol; single swap point) |
| 5 | Crypto: Commitments | Done | computeOwner, computeCommitment, computeNullifier (matches lib.nr) |
| 6 | Crypto: Health factor | Done | computeHealthFactor, isHealthy (matches circuit assert_health_factor) |
| 7 | Storage adapters | Done | MemoryStorageAdapter, LocalStorageAdapter (with fallback) |
| 8 | NoteManager | Done | CRUD, AES-256-GCM encrypt/decrypt (Web Crypto API), backup/restore |
| 9 | Tests | Done | 35 tests: pedersen (5), commitment (7), health-factor (5), note-manager (8), storage (3), errors (4), constants (2), types (1) |

### @privacy-defi/circuits — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Utils | Done | bigintToHex, hexToBigint, formatPublicInputs |
| 2 | Circuit metadata | Done | CIRCUIT_METADATA with PI counts and estimated proving times |
| 3 | ProofGenerator | Done | Stub returning mock proofs with correct PI ordering per circuit |
| 4 | Tests | Done | 16 tests: proof-generator (8), circuit-info (4), utils (3), preload (1) |

**PI ordering per circuit (matching Noir signatures):**
- Deposit (4): commitment, amount, asset, protocol
- Borrow (11): merkleRoot, nullifier, newCommitment, borrowAmount, recipient, protocolId, priceC, priceD, lt, relayerFee, maxRelayerFee
- Repay (7): merkleRoot, nullifier, newCommitment, protocolId, repayAmount, relayerFee, maxRelayerFee
- Withdraw (12): merkleRoot, nullifier, newCommitment, withdrawAmount, recipient, protocolId, priceC, priceD, lt, relayerFee, maxRelayerFee, isFullWithdrawal
- Liquidate (12): merkleRoot, nullifier, newCommitment, liquidationAmount, debtToCover, protocolId, liquidatorAddress, priceC, priceD, lt, bonus, closeFactor

### @privacy-defi/relayer-client — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Wire types | Done | snake_case types matching Python Pydantic models |
| 2 | Retry logic | Done | Exponential backoff, configurable retryable status codes |
| 3 | RelayerClient | Done | relay, getStatus, estimateFee, getHealth, setRelayerUrl |
| 4 | Tests | Done | 14 tests: relayer-client (9), retry (3), api-types (2) |

### @privacy-defi/sdk — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Contract ABIs | Done | PrivacyVault, PositionManager, Relayer, ERC20 (minimal) |
| 2 | VaultClient | Done | viem write client for deposit, borrow, repay, withdraw |
| 3 | PositionManagerClient | Done | viem read client for getRoot, isKnownRoot, isNullified |
| 4 | Chain definitions | Done | Monad testnet + mainnet placeholder |
| 5 | MerkleTreeClient | Done | Raw fetch GraphQL to Indexer (getRoot, getPath, isNullified, events) |
| 6 | PrivacyClient | Done | Main orchestrator: connect, deposit, borrow, repay, withdraw, getNotes, syncNotes, getHealthFactor, estimateFee, saveNotes/loadNotes |
| 7 | Tests | Done | 29 tests: privacy-client (14), merkle-tree-client (6), vault-client (3), position-manager-client (3), abis (2), chains (1) |

### Infrastructure

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | tsconfig.base.json | Done | ES2022, strict, moduleResolution: bundler, declaration + sourceMap |
| 2 | Per-package tsconfig | Done | All 4 packages extend base |
| 3 | vitest.config.ts | Done | globals: true, environment: node (all packages) |
| 4 | Package.json updates | Done | workspace:* refs, viem, typescript, vitest deps |
| 5 | pnpm install | Done | All workspace deps resolved |

### Key Design Decisions

- **keccak256 placeholder** for Pedersen hash: matches on-chain PositionManager.sol (also keccak256). Single swap point in `crypto/pedersen.ts`
- **Stub ProofGenerator**: no real WASM; structured for Noir WASM drop-in replacement
- **Native fetch** (no axios): zero external HTTP deps; works in browser + Node 18+
- **Raw GraphQL fetch** (no Apollo): minimal bundle size; only 5 simple queries
- **viem** (not ethers.js): per CLAUDE.md requirement
- **AES-256-GCM via Web Crypto API**: cross-platform (browser + Node 18+), no crypto dep

### File Count

- **Source files:** 32 (core 15, circuits 5, relayer-client 4, sdk 8)
- **Test files:** 21 (core 8, circuits 4, relayer-client 3, sdk 6)
- **Config files:** 9 (1 root tsconfig + 4 package tsconfig + 4 vitest.config)
- **Package.json updates:** 4
- **Total:** ~66 files

---

## Phase 5: React Frontend — COMPLETE

**Completed:** 2026-02-23 23:15

### Summary

Full React frontend implemented across 2 packages: `@privacy-defi/react` (hooks library) and `@privacy-defi/frontend` (Vite SPA). Both build cleanly (tsc + Vite) and all tests pass.

| Package | Tests | Status |
|---------|-------|--------|
| @privacy-defi/react | 19/19 | All passing |
| @privacy-defi/frontend | 42/42 | All passing |
| **Total** | **61/61** | **All passing** |

### @privacy-defi/react — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | PrivacyProvider | Done | Creates PrivacyClient from config, calls connect() on mount, stores in React context |
| 2 | usePrivacyClient | Done | Consumes PrivacyContext, returns client or null |
| 3 | useNotes | Done | Fetches notes from client, filters active, supports refetch |
| 4 | useDeposit | Done | Wraps client.deposit() with loading/error/txHash state |
| 5 | useBorrow | Done | Wraps client.borrow() with loading/error/result state |
| 6 | useRepay | Done | Wraps client.repay() with loading/error/result state |
| 7 | useWithdraw | Done | Wraps client.withdraw() with loading/error/result state |
| 8 | useHealthFactor | Done | Local computation with mock oracle prices, supports refreshIntervalMs |
| 9 | useAnonymitySet | Done | Leaf count from MerkleTreeClient, strength: Weak/Moderate/Strong |
| 10 | Tests | Done | 19 tests: context (3), useNotes (3), useDeposit (3), useBorrow (2), useRepay (2), useWithdraw (2), useHealthFactor (2), useAnonymitySet (2) |

#### Files Created (18)
- `package.json`, `tsconfig.json`, `vitest.config.ts`
- `src/context/PrivacyContext.tsx` — PrivacyProvider + usePrivacyContext
- `src/hooks/` — usePrivacyClient, useNotes, useDeposit, useBorrow, useRepay, useWithdraw, useHealthFactor, useAnonymitySet (8 files)
- `src/index.ts` — Barrel exports
- `tests/` — 8 test files

### @privacy-defi/frontend — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | Config | Done | Vite env vars, address validation, default localhost URLs |
| 2 | Zustand store | Done | secretKey (session-only), currentPage, txHistory with CRUD |
| 3 | Layout + nav | Done | Header with nav buttons, connection status badge |
| 4 | ConnectForm | Done | Secret key hex input with validation |
| 5 | NotesList | Done | Table with commitment, asset, amount, debt, status badges, actions |
| 6 | NoteCard | Done | Single note card with health factor display |
| 7 | DepositForm | Done | Asset/amount/protocol selects, validation, TxStatus display |
| 8 | BorrowForm | Done | Note select, borrow amount, recipient, validation |
| 9 | RepayForm | Done | Note select (debt only), amount, max button, validation |
| 10 | WithdrawForm | Done | Note select, withdraw amount, recipient, balance check |
| 11 | HealthDisplay | Done | HF number with green/yellow/red coloring |
| 12 | AnonymityIndicator | Done | Strength badge (Weak/Moderate/Strong) |
| 13 | TxStatus | Done | Pending/confirmed/failed status display |
| 14 | DashboardPage | Done | Notes summary, total collateral/debt stats, NotesList |
| 15 | DepositPage | Done | DepositForm wrapper with connect gate |
| 16 | BorrowPage | Done | BorrowForm wrapper with connect gate |
| 17 | RepayPage | Done | RepayForm wrapper with connect gate |
| 18 | WithdrawPage | Done | WithdrawForm wrapper with connect gate |
| 19 | SettingsPage | Done | Config display, disconnect, tx history |
| 20 | App | Done | Hash-based router via Zustand currentPage |
| 21 | main.tsx | Done | ReactDOM.createRoot with PrivacyProvider wrapper |
| 22 | CSS | Done | Dark theme, responsive, no framework |
| 23 | Tests | Done | 42 tests: format (9), store (3), NotesList (4), DepositForm (4), BorrowForm (3), RepayForm (3), WithdrawForm (3), HealthDisplay (3), DashboardPage (4), App (3), config (3) |

#### Files Created/Modified (51)
- Config: `package.json` (updated), `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`
- Source: `src/main.tsx`, `src/App.tsx`, `src/config.ts`, `src/vite-env.d.ts`
- Components (11): Layout, ConnectForm, NotesList, NoteCard, DepositForm, BorrowForm, RepayForm, WithdrawForm, HealthDisplay, AnonymityIndicator, TxStatus
- Pages (6): DashboardPage, DepositPage, BorrowPage, RepayPage, WithdrawPage, SettingsPage
- Store: `src/store/useAppStore.ts`
- Utils: `src/utils/format.ts`
- Styles: `src/styles/index.css`
- Tests (13): setup.ts, helpers.tsx, 11 test files

### Key Design Decisions

- **Hash-based routing (no react-router)**: 6 pages, Zustand `currentPage` + switch — avoids dependency
- **Minimal CSS (no Tailwind)**: Clean dark-theme styling for middleware demo app
- **Secret key session-only**: Non-persistent by design (Zustand, no localStorage) — user re-enters each session
- **Mock oracle prices in useHealthFactor**: Hook uses SCALE_FACTOR convention (LT=8e17, not BPS) matching core library
- **@testing-library/react + jsdom**: Standard React testing with provider wrappers
- **PrivacyProvider uses useEffect connect**: Async init on mount, sets client in state when ready

### Cumulative Test Counts (All Phases)

| Phase | Package | Tests |
|-------|---------|-------|
| 1–2 | Foundry (contracts) | 45 |
| 3 | Python services | 58 |
| 4 | TypeScript SDK | 94 |
| 5 | React + Frontend | 61 |
| **Total** | | **258** |

---

## Phase 6: Integration & E2E Testing — COMPLETE

**Completed:** 2026-02-24 01:05

### Summary

Full cross-component integration test suite implemented with E2E tests against Anvil, performance benchmarks, privacy verification tests, env-gated testnet smoke tests, and CI/CD workflows. All new tests pass (35 passed, 2 skipped). All existing tests across all phases remain green.

| Category | Tests | Status |
|----------|-------|--------|
| E2E (lifecycle, concurrent, relayer, errors) | 17 | All passing |
| Performance (Merkle bench, gas bench, throughput) | 10 | All passing |
| Privacy (events, anonymity set, commitments) | 6 | 6 passing |
| Testnet (smoke tests) | 2 | 2 skipped (no RPC_URL) |
| **Total** | **35** | **35 passed, 2 skipped** |

### Infrastructure — COMPLETE

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | pyproject.toml | Done | Poetry, package-mode=false, pythonpath=["."], web3/pytest/httpx |
| 2 | conftest.py | Done | Session: anvil, w3, deploy, setup_env; Function: anvil_snapshot |
| 3 | fixtures/wallets.py | Done | 5 Anvil accounts (deployer, relayer_operator, alice, bob, charlie) |
| 4 | fixtures/notes.py | Done | MOCK_PROOF, commitment/nullifier generators, PI builders (all 5 circuits) |
| 5 | fixtures/oracle_prices.py | Done | WETH/USDC prices, LT_BPS, DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID |
| 6 | helpers/anvil.py | Done | AnvilProcess: start/stop/snapshot/revert with health polling |
| 7 | helpers/deployer.py | Done | forge script runner, MockERC20/MockLendingAdapter deployers |
| 8 | helpers/contract_client.py | Done | VaultClient, PMClient, RelayerClient, ERC20Client wrappers |
| 9 | Per-dir conftest files | Done | e2e (autouse snapshot), performance/privacy (conditional snapshot) |
| 10 | __init__.py files | Done | 6 package markers |

### E2E Tests — COMPLETE (17 tests)

| File | Tests | Description |
|------|-------|-------------|
| test_full_lifecycle.py | 6 | deposit, borrow, repay, full cycle, multiple deposits, root history |
| test_concurrent.py | 3 | 5 users deposit, unique commitments, root matches Python tree |
| test_relayer_flow.py | 4 | relay borrow, relay withdraw, nonce replay reverts, unauthorized relayer |
| test_error_flows.py | 4 | invalid denomination, stale root, double nullify, unregistered protocol |

### Performance Tests — COMPLETE (10 tests)

| File | Tests | Description |
|------|-------|-------------|
| test_merkle_bench.py | 4 | Pure Python: 100/1000 inserts timing, path gen, verify |
| test_gas_bench.py | 3 | Anvil: deposit <800k, warm deposit <300k, borrow <800k gas |
| test_throughput.py | 3 | Mock proof assembly, sequential relays, fee estimation |

### Privacy Tests — COMPLETE (6 tests)

| File | Tests | Description |
|------|-------|-------------|
| test_event_privacy.py | 3 | No amount/sender in deposit events, no collateral in borrow events |
| test_anonymity_set.py | 3 | Pure Python: set grows, decreases, stable |
| test_commitment.py | 2 | Pure Python: nonce uniqueness, statistical distribution |

### Testnet Tests — COMPLETE (2 tests, env-gated)

| File | Tests | Description |
|------|-------|-------------|
| test_smoke.py | 2 | Deployment + deposit smoke tests (skip unless RPC_URL set) |

### CI/CD Workflows — COMPLETE

| File | Purpose |
|------|---------|
| .github/workflows/ci.yml | PR + main: lint, solidity-tests, service-tests (matrix), sdk-tests, e2e-tests (main only) |
| .github/workflows/release.yml | Release tags: full suite + extended fuzzing (2000 runs) + gas report |

### Key Technical Decisions

- **MockLendingAdapter**: MorphoAdapter.supply() calls morpho.supply() on an EOA (fails). setup_env deploys no-op MockLendingAdapter and re-registers as protocolId 0
- **Receipt status checks**: web3.py send_raw_transaction doesn't raise on revert — error tests check `receipt["status"] == 0`
- **Conditional autouse fixtures**: Per-directory conftest files apply anvil_snapshot only for tests that need Anvil (pure Python tests run without Foundry)
- **web3.py v6 camelCase**: Uses `signed.rawTransaction` (not `raw_transaction`)

### Files Created (30)

**Infrastructure (14)**
- `tests/pyproject.toml`
- `tests/conftest.py`
- `tests/__init__.py`, `tests/fixtures/__init__.py`, `tests/helpers/__init__.py`, `tests/e2e/__init__.py`, `tests/performance/__init__.py`, `tests/privacy/__init__.py`, `tests/testnet/__init__.py`
- `tests/fixtures/wallets.py`, `tests/fixtures/notes.py`, `tests/fixtures/oracle_prices.py`
- `tests/helpers/anvil.py`, `tests/helpers/deployer.py`, `tests/helpers/contract_client.py`

**Test files (11)**
- `tests/e2e/conftest.py`, `tests/e2e/test_full_lifecycle.py`, `tests/e2e/test_concurrent.py`, `tests/e2e/test_relayer_flow.py`, `tests/e2e/test_error_flows.py`
- `tests/performance/conftest.py`, `tests/performance/test_merkle_bench.py`, `tests/performance/test_gas_bench.py`, `tests/performance/test_throughput.py`
- `tests/privacy/conftest.py`, `tests/privacy/test_event_privacy.py`, `tests/privacy/test_anonymity_set.py`, `tests/privacy/test_commitment.py`
- `tests/testnet/test_smoke.py`

**CI/CD (2)**
- `.github/workflows/ci.yml`, `.github/workflows/release.yml`

### Cumulative Test Counts (All Phases)

| Phase | Package | Tests |
|-------|---------|-------|
| 1–2 | Foundry (contracts) | 45 |
| 3 | Python services | 58 |
| 4 | TypeScript SDK | 94 |
| 5 | React + Frontend | 61 |
| 6 | Integration & E2E | 35 (+2 skipped) |
| **Total** | | **293 (+2 skipped)** |

---

## TODO-1: Liquidation Key — Threshold Decryption (ECIES MVP) — COMPLETE

**Completed:** 2026-02-24 08:30

### Summary

Full ECIES encryption pipeline for position metadata across the entire stack. Clients encrypt position data with the liquidation public key; the vault emits `EncryptedNoteData` events; the indexer stores encrypted blobs; the liquidation bot decrypts and auto-discovers positions. Single ECIES keypair MVP, architected for N-of-M Shamir threshold upgrade.

### Test Results

| Module | Before | New | After |
|--------|--------|-----|-------|
| Foundry (contracts) | 45 | +9 | 54 |
| Indexer | 22 | +6 | 28 |
| Liquidation Bot | 16 | +12 | 28 |
| Relayer | 20 | +0 | 20 |
| Core SDK | 35 | +5 | 40 |
| SDK | 29 | +3 | 32 |
| React + Frontend | 61 | +0 | 61 |
| Integration & E2E | 35 (+2 skip) | +3 | 38 (+2 skip) |
| **Total** | **293** | **+38** | **331 (+2 skipped)** |

All 293 existing tests remain green. Zero regressions.

---

### Step 1: Contract Layer — EncryptedNoteData + LiquidationKeyRegistry

**Completed:** 2026-02-24 07:30

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | LiquidationKeyRegistry.sol | Done | Owner-only setLiquidationKey, getLiquidationKey, monotonic keyVersion |
| 2 | EncryptedNoteData event | Done | `event EncryptedNoteData(bytes32 indexed commitment, bytes encryptedData)` in PrivacyVault |
| 3 | Backward-compat overloads | Done | All 5 operations have 2 external overloads (without/with encryptedData) delegating to `_execute*` internals |
| 4 | Deploy script update | Done | Step 8: deploy LiquidationKeyRegistry, log address |
| 5 | Registry tests | Done | 6 tests: initial state, set key, emit event, version increment, only owner, empty key revert |
| 6 | Vault encrypted tests | Done | 3 tests: deposit+event, empty=no event, borrow+event |

**Files Created:** `contracts/src/LiquidationKeyRegistry.sol`, `contracts/test/unit/LiquidationKeyRegistry.t.sol`
**Files Modified:** `contracts/src/PrivacyVault.sol`, `contracts/test/unit/PrivacyVault.t.sol`, `contracts/script/Deploy.s.sol`

---

### Step 2: Indexer Service — Encrypted Note Data Storage

**Completed:** 2026-02-24 14:30

### Summary

Added encrypted note data support to the indexer service. The PrivacyVault contract's `EncryptedNoteData(bytes32 indexed commitment, bytes encryptedData)` events are now indexed, stored in a new `encrypted_notes` table, and queryable via two new GraphQL endpoints.

### Deliverables

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | EncryptedNote SQLAlchemy model | Done | 7 columns: id, commitment (unique, indexed), encrypted_data (LargeBinary), key_version, block_number (indexed), tx_hash, is_nullified (indexed) |
| 2 | Alembic migration 002 | Done | Creates encrypted_notes table with 3 indexes |
| 3 | Models __init__.py | Done | Added EncryptedNote to imports and __all__ |
| 4 | EventListener enhancement | Done | EncryptedNoteData event ABI + fetch_encrypted_note_events() method |
| 5 | IndexerService enhancement | Done | Fetches and stores encrypted note events in process_block_range() |
| 6 | GraphQL schema enhancement | Done | EncryptedNoteInfo type + encryptedNotes(sinceBlock, onlyActive, limit) + encryptedNote(commitment) queries |
| 7 | Tests | Done | 6 tests: model CRUD, event listener, indexer service, GraphQL list, GraphQL single, active filter |

### Files Created (3)

- `services/indexer/src/models/encrypted_note.py` -- EncryptedNote SQLAlchemy model
- `services/indexer/alembic/versions/002_add_encrypted_notes.py` -- Alembic migration
- `services/indexer/tests/test_encrypted_notes.py` -- 6 test classes

### Files Modified (4)

- `services/indexer/src/models/__init__.py` -- Added EncryptedNote import and __all__ entry
- `services/indexer/src/services/event_listener.py` -- Added EncryptedNoteData event ABI and fetch_encrypted_note_events() method
- `services/indexer/src/services/indexer_service.py` -- Import EncryptedNote, fetch and store encrypted notes in process_block_range(), include in total count and log output
- `services/indexer/src/resolvers/schema.py` -- Import EncryptedNote, added EncryptedNoteInfo type, encrypted_notes and encrypted_note query fields

### Design Decisions

- **is_nullified defaults to False**: Auto-nullification requires mapping nullifiers to commitments, which is not possible from on-chain events alone (nullifier != commitment). The field is populated externally or by future cross-referencing logic. The liquidation bot checks nullifier status separately via the existing isNullified GraphQL query.
- **key_version field**: Supports future key rotation for ECIES encryption without breaking backwards compatibility.
- **encrypted_data stored as LargeBinary**: Raw bytes storage, hex-encoded in GraphQL responses with 0x prefix.
- **onlyActive filter**: Defaults to True in the GraphQL query, returning only non-nullified notes. Set to False to include all notes.

---

### Step 3: Liquidation Bot — ECIES Crypto + Position Discovery

**Completed:** 2026-02-24 08:00

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | ECIESDecryptor class | Done | Pure Python secp256k1 + `cryptography` AES-256-GCM, decrypt(), decrypt_position(), derive_circuit_key() |
| 2 | Shamir stub | Done | Placeholder for Phase B threshold decryption |
| 3 | PositionDiscoveryService | Done | Polls indexer for encrypted notes, decrypts, feeds positions to monitor |
| 4 | Config updates | Done | liquidation_private_key, auto_discover_positions, discovery_poll_interval |
| 5 | Models update | Done | EncryptedPositionData model, owner/nonce/key_version added to PositionData |
| 6 | Prover update | Done | Accepts liquidation_key in constructor for circuit private inputs |
| 7 | IndexerClient update | Done | get_encrypted_notes() GraphQL query |
| 8 | LiquidationService update | Done | discovery_service param, discovery step in run loop |
| 9 | Main wiring | Done | Conditional ECIESDecryptor + PositionDiscoveryService when private key is configured |
| 10 | Tests | Done | 12 tests: encrypt/decrypt roundtrip, invalid blob, invalid key, position JSON, circuit key, pubkey derivation, discovery, skip known, prune nullified, prover key, config fields, shamir stub |

**Files Created:** `src/crypto/__init__.py`, `src/crypto/ecies.py`, `src/crypto/shamir.py`, `src/services/position_discovery.py`, `tests/test_crypto.py`
**Files Modified:** `src/config.py`, `src/models.py`, `src/prover.py`, `src/services/indexer_client.py`, `src/services/liquidation_service.py`, `src/main.py`, `pyproject.toml`

**ECIES blob format:** `ephemeral_pubkey(33) || iv(12) || ciphertext || tag(16)` — matches TypeScript ECIESEncryptor
**Circuit key derivation:** `keccak256(ecies_private_key)[0:31]` → BN254 scalar field element

---

### Step 4: TypeScript SDK — Client-Side ECIES Encryption

**Completed:** 2026-02-24 15:00

### Summary

Added ECIES encryption support to the TypeScript SDK. Clients can now encrypt position metadata with the liquidation public key using secp256k1 ECDH + AES-256-GCM. The encrypted data is included in operation results and can be passed to contract calls via the VaultClient. Zero new dependencies -- pure TypeScript secp256k1 math + Web Crypto API.

### Deliverables

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | ECIESEncryptor class | Done | Pure TS secp256k1 + Web Crypto AES-256-GCM, matches Python ECIESDecryptor blob format |
| 2 | PositionMetadata type | Done | owner, asset, amount, debt, debtAsset, protocol, nonce, leafIndex? |
| 3 | Core exports update | Done | ECIESEncryptor + PositionMetadata exported from @privacy-defi/core |
| 4 | PrivacyClientConfig update | Done | Added liquidationPublicKey? field |
| 5 | OperationResult update | Done | Added encryptedData? field |
| 6 | PrivacyClient encryption | Done | All 4 operations (deposit, borrow, repay, withdraw) encrypt metadata when liquidationPublicKey configured |
| 7 | VaultClient encrypted deposit | Done | 7-param deposit overload with encryptedData bytes parameter |
| 8 | ABI constant | Done | PRIVACY_VAULT_DEPOSIT_WITH_ENCRYPTED_ABI for 7-param deposit variant |
| 9 | Core ECIES tests | Done | 5 tests: blob format, position metadata, randomness, invalid key rejection, structure parsing |
| 10 | SDK encryption tests | Done | 3 tests: deposit with key, deposit without key, borrow with key |

### ECIES Blob Format

```
ephemeral_pubkey (33 bytes, compressed secp256k1)
|| iv (12 bytes)
|| ciphertext (variable length)
|| tag (16 bytes, AES-GCM auth tag)
```

Key derivation: ECDH shared secret x-coordinate -> SHA-256 -> AES-256-GCM key

### Files Created (3)

- `packages/core/src/crypto/ecies.ts` -- ECIESEncryptor class with pure TS secp256k1 math
- `packages/core/tests/crypto/ecies.test.ts` -- 5 ECIES unit tests
- `packages/sdk/tests/privacy-client-encryption.test.ts` -- 3 SDK encryption integration tests

### Files Modified (8)

- `packages/core/src/crypto/index.ts` -- Added ECIESEncryptor and PositionMetadata exports
- `packages/core/src/index.ts` -- Added ECIESEncryptor to value exports, PositionMetadata to type exports
- `packages/core/src/types/config.ts` -- Added liquidationPublicKey? to PrivacyClientConfig
- `packages/core/src/types/operations.ts` -- Added encryptedData? to OperationResult
- `packages/sdk/src/privacy-client.ts` -- Added _encryptor field, encryption in deposit/borrow/repay/withdraw
- `packages/sdk/src/contracts/vault-client.ts` -- Added encryptedData? param to deposit(), 7-param ABI branch
- `packages/sdk/src/contracts/abis.ts` -- Added PRIVACY_VAULT_DEPOSIT_WITH_ENCRYPTED_ABI constant
- `packages/sdk/src/contracts/index.ts` -- Added PRIVACY_VAULT_DEPOSIT_WITH_ENCRYPTED_ABI export
- `packages/sdk/src/index.ts` -- Added PRIVACY_VAULT_DEPOSIT_WITH_ENCRYPTED_ABI re-export

### Design Decisions

- **Pure TypeScript secp256k1**: No external crypto dependencies (no @noble/secp256k1). Follows same pattern as keccak256 in pedersen.ts
- **Web Crypto API for AES-GCM**: Cross-platform (browser + Node 18+), same approach as NoteManager's AES encryption
- **Encryptor initialized in connect()**: Only created when liquidationPublicKey is present in config
- **No encryption on full withdrawal**: withdraw with full amount produces no new note, so no metadata to encrypt
- **Blob format matches Python ECIESDecryptor**: Interoperable with liquidation bot's decryption service

---

### Step 5: Integration Tests + Verification

**Completed:** 2026-02-24 08:30

| # | Item | Status | Notes |
|---|------|--------|-------|
| 1 | ECIES fixture helpers | Done | generate_ecies_keypair, ecies_encrypt, ecies_decrypt, make_encrypted_position_data in fixtures/notes.py |
| 2 | DeployedAddresses update | Done | Added liquidation_key_registry field to deployer parser |
| 3 | Contract client updates | Done | EncryptedNoteData event ABI, deposit_with_encrypted_data(), LiquidationKeyRegistryClient |
| 4 | E2E: encrypt→store→decrypt | Done | Deposit with encryptedData → EncryptedNoteData event → decrypt and verify metadata |
| 5 | E2E: key rotation | Done | Register key v1, encrypt, rotate to v2, old blob still decrypts with old key |
| 6 | E2E: backward compat | Done | Standard deposit (no encryptedData) emits no EncryptedNoteData event |
| 7 | TypeScript BufferSource fix | Done | Cast Uint8Array to BufferSource in ecies.ts for strict tsc compatibility |
| 8 | Full test suite verification | Done | 331 tests passed (+2 skipped), 0 regressions |

**Files Created:** `tests/e2e/test_liquidation_key.py`
**Files Modified:** `tests/fixtures/notes.py`, `tests/helpers/deployer.py`, `tests/helpers/contract_client.py`, `tests/conftest.py`, `tests/pyproject.toml`, `packages/core/src/crypto/ecies.ts`

### Verification Commands

```bash
cd contracts && forge test                          # 54 passed
cd services/indexer && poetry run pytest tests/ -v   # 28 passed
cd services/relayer && poetry run pytest tests/ -v   # 20 passed
cd services/liquidation_bot && poetry run pytest tests/ -v  # 28 passed
pnpm --filter @privacy-defi/core test               # 40 passed
pnpm --filter @privacy-defi/sdk test                 # 32 passed
pnpm --filter @privacy-defi/react test               # 19 passed
pnpm --filter @privacy-defi/frontend test            # 42 passed
cd tests && poetry run pytest -v --timeout=120       # 38 passed, 2 skipped
```
