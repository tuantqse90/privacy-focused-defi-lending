# ZK Privacy Middleware for Monad DeFi Lending

## Progress Tracking

**IMPORTANT:** After completing any task (new files, bug fixes, feature additions, refactors, etc.), you MUST update `PROGRESS.md` at the project root to reflect what was done, the current status of each phase, and the **full timestamp including date and time (HH:MM)** of completion. This keeps the project history accurate across sessions.

## Project Overview

Privacy middleware layer that wraps Monad lending protocols (Morpho V2, Curvance, TownSquare) to provide transaction privacy using Zero-Knowledge proofs. Users interact through this layer instead of directly with lending protocols, hiding their identity, collateral amount, and loan positions.

## Tech Stack

### Smart Contracts
- **Language:** Solidity ^0.8.20
- **Toolchain:** Foundry (forge, cast, anvil)
- **Target chain:** Monad (EVM-compatible)
- **Testing:** Foundry test framework + invariant fuzzing

### ZK Circuits
- **Language:** Noir (Aztec)
- **Proving system:** Ultraplonk/Honk (no trusted setup)
- **Circuits:** deposit.nr, borrow.nr, repay.nr, withdraw.nr, liquidate.nr
- **Client-side proving:** Noir WASM (browser) / nargo (CLI)

### Backend Services (Relayer, Indexer, Liquidation Bot)
- **Language:** Python 3.11+
- **Framework:** FastAPI + Uvicorn
- **GraphQL:** Strawberry (Indexer API)
- **Task queue:** Celery + Redis
- **Database:** PostgreSQL + SQLAlchemy + Alembic
- **Blockchain lib:** web3.py
- **Package manager:** Poetry
- **Linter:** Ruff
- **Testing:** pytest + pytest-asyncio + pytest-cov

### Frontend / Client SDK
- **Language:** TypeScript
- **Framework:** React + Vite
- **Blockchain lib:** viem
- **State management:** Zustand
- **Package manager:** pnpm
- **Monorepo:** Turborepo
- **Testing:** vitest

## Project Structure

```
privacy-focused-defi-lending/
├── CLAUDE.md                          # This file
├── contracts/                         # Solidity smart contracts (Foundry)
│   ├── src/
│   │   ├── PrivacyVault.sol           # Main entry point
│   │   ├── ZKVerifier.sol             # ZK proof verification
│   │   ├── PositionManager.sol        # Merkle tree + nullifiers
│   │   ├── Relayer.sol                # Gasless meta-transactions
│   │   ├── adapters/
│   │   │   ├── MorphoAdapter.sol
│   │   │   ├── CurvanceAdapter.sol
│   │   │   └── TownSquareAdapter.sol
│   │   └── interfaces/
│   │       └── ILendingAdapter.sol
│   ├── test/                          # Foundry tests
│   ├── script/                        # Deployment scripts
│   └── foundry.toml
├── circuits/                          # Noir ZK circuits
│   ├── deposit/
│   ├── borrow/
│   ├── repay/
│   ├── withdraw/
│   ├── liquidate/
│   └── Nargo.toml
├── services/                          # Python backend services
│   ├── relayer/
│   │   ├── src/
│   │   │   ├── main.py                # FastAPI app
│   │   │   ├── routes/
│   │   │   ├── tasks/                 # Celery tasks
│   │   │   └── config.py
│   │   ├── tests/
│   │   ├── Dockerfile
│   │   └── pyproject.toml
│   ├── indexer/
│   │   ├── src/
│   │   │   ├── main.py                # FastAPI + Strawberry GraphQL
│   │   │   ├── models/                # SQLAlchemy models
│   │   │   ├── resolvers/
│   │   │   └── merkle/
│   │   ├── tests/
│   │   ├── alembic/
│   │   ├── Dockerfile
│   │   └── pyproject.toml
│   ├── liquidation_bot/
│   │   ├── src/
│   │   │   ├── main.py
│   │   │   ├── monitor.py
│   │   │   └── prover.py
│   │   ├── tests/
│   │   ├── Dockerfile
│   │   └── pyproject.toml
│   └── docker-compose.yml             # Local dev environment
├── packages/                          # TypeScript SDK + frontend
│   ├── sdk/                           # @privacy-defi/sdk
│   ├── core/                          # @privacy-defi/core
│   ├── circuits/                      # @privacy-defi/circuits (WASM)
│   ├── relayer-client/                # @privacy-defi/relayer-client
│   └── react/                         # @privacy-defi/react (hooks)
├── frontend/                          # React + Vite frontend app
├── tests/                             # Cross-component tests
│   ├── e2e/
│   ├── performance/
│   ├── privacy/
│   └── testnet/
├── scripts/                           # Deployment & utility scripts
├── docs/                              # Documentation
│   ├── TECHNICAL_SPEC.md
│   ├── THREAT_MODEL.md
│   ├── DEPLOYMENT_RUNBOOK.md
│   ├── TESTING_STRATEGY.md
│   └── SDK_DOCS.md
├── turbo.json
├── pnpm-workspace.yaml
└── .github/
    └── workflows/                     # CI/CD
```

## Key Architecture Decisions

1. **Non-custodial**: Users retain sole control via secret keys and note secrets. System cannot seize or freeze funds.
2. **UTXO model**: Notes are created and consumed (nullified), never modified in place. Every operation: nullify old note -> execute -> insert new note.
3. **Incremental Merkle tree**: Depth 20 (1M+ leaves), Poseidon hash (BN254), append-only. Last 100 roots cached for concurrent proof validation.
4. **Health factor in ZK**: Circuit proves position health without revealing amounts. Oracle prices are public inputs.
5. **Gasless via relayer**: Relayer pays gas, deducts fee from user's note (encoded in ZK proof). Users can always self-relay.

## Development Commands

### Smart Contracts
```bash
cd contracts
forge build                            # Compile
forge test                             # Run tests
forge test -vvvv                       # Verbose tests
forge test --match-test test_deposit   # Run specific test
forge coverage                         # Coverage report
forge script script/Deploy.s.sol       # Deploy
```

### ZK Circuits
```bash
cd circuits
nargo compile                          # Compile all circuits
nargo test                             # Run circuit tests
nargo prove                            # Generate proof
nargo codegen-verifier                 # Generate Solidity verifier
```

### Backend Services
```bash
cd services/relayer
poetry install                         # Install dependencies
poetry run uvicorn src.main:app --reload  # Run dev server
poetry run pytest tests/               # Run tests
poetry run pytest --cov=src            # Tests with coverage
poetry run ruff check src/             # Lint

# All services (local dev)
cd services
docker compose up                      # Start all services + Anvil + Redis + Postgres
```

### Frontend / SDK
```bash
pnpm install                           # Install all packages
pnpm dev                               # Start frontend dev server
pnpm build                             # Build all packages
pnpm test                              # Run all tests
```

## Coding Conventions

### Solidity
- Follow Foundry best practices
- Use OpenZeppelin contracts where applicable
- ReentrancyGuard on all external functions in PrivacyVault
- Checks-effects-interactions pattern
- Custom errors (not require strings)
- NatSpec comments on all public/external functions
- Test file naming: `ContractName.t.sol`

### Noir
- One circuit per directory under `circuits/`
- Private inputs first, then public inputs in function signatures
- All arithmetic uses explicit range checks
- Test with both valid and invalid inputs (soundness testing)

### Python (Backend Services)
- Python 3.11+, type hints everywhere
- FastAPI for all HTTP endpoints
- Pydantic models for request/response validation
- async/await for I/O operations
- SQLAlchemy 2.0 style (declarative mapping)
- Alembic for database migrations
- Test file naming: `test_*.py`
- Ruff for linting and formatting
- Logging: structured JSON, never log proof contents or user IPs

### TypeScript (Frontend/SDK)
- Strict TypeScript
- viem for blockchain interaction (not ethers.js)
- Zustand for state management
- Functional React components with hooks
- Path aliases via tsconfig

## Security Rules

- NEVER log proof contents, secret keys, note data, or user IPs in backend services
- NEVER store secrets in code or config files — use environment variables
- All admin functions require multisig + timelock
- Oracle prices must use TWAP, not spot prices
- All token transfers use SafeERC20
- Verification keys should be immutable after deployment (or 7-day timelock)
- Enforce fixed deposit denominations at contract level
- Rate limit all public API endpoints

## Documentation

| Document | Purpose |
|---|---|
| `docs/TECHNICAL_SPEC.md` | Full system architecture, contract specs, circuit specs, API reference |
| `docs/THREAT_MODEL.md` | 20 threats, adversary profiles, privacy analysis, incident response |
| `docs/DEPLOYMENT_RUNBOOK.md` | Deploy order, Docker/K8s, monitoring, DR, secrets management |
| `docs/TESTING_STRATEGY.md` | Test cases, fuzzing, CI/CD pipeline, privacy/performance testing |
| `docs/SDK_DOCS.md` | TypeScript SDK classes, methods, cookbook examples, React hooks |
| `docs/TOKENOMICS_FEE_MODEL.md` | Fee architecture, relayer economics, liquidation incentives, revenue projections |
| `docs/COMPLIANCE_LEGAL_FRAMEWORK.md` | View keys, sanctions screening, KYC tiers, GDPR, regulatory analysis |
| `docs/WHITEPAPER.md` | Public-facing whitepaper "ShadowLend", investors/community/researchers |

## TODOs

### Completed

| ID | Topic | Result |
|---|---|---|
| ~~TODO-1~~ | ~~Liquidation key~~ | ECIES single keypair MVP, architected for Shamir threshold upgrade |
| ~~TODO-2~~ | ~~Hash function~~ | Poseidon (BN254, circomlib-compatible) across all 4 layers |
| ~~TODO-4~~ | ~~Denomination sets~~ | Fixed tiers (0.1/1/10/100 ETH), batch setter, deposit counter, SDK validation, DenominationUpdated events |
| ~~TODO-9~~ | ~~Upgrade strategy~~ | UUPS Proxy Hybrid — PrivacyVault + PositionManager upgradeable, everything else immutable. TimelockController (48h) + pause guardian |
| ~~TODO-6~~ | ~~Circuit optimization~~ | Branchless Merkle swap (~35-37% gate reduction), gate profiling script, CI circuit-tests job |
| ~~TODO-8~~ | ~~Compliance hooks~~ | View keys (Ed25519 + ChaCha20-Poly1305), HKDF-SHA256 hierarchy, ViewKeyRegistry (immutable), ViewKeyManager SDK, 4-layer implementation |
| ~~TODO-6~~ | ~~Circuit optimization~~ | Branchless Merkle swap (~35-37% gate reduction), redundant owner removal, gate profiling script, CI circuit-tests job |
| ~~TODO-5~~ | ~~Gas benchmarks~~ | Monad testnet verified (chain_id=10143): Anvil 2.6-3.1M, Monad 4.5M (~47-76% higher). All ops under 10M. forge snapshot CI, gas-report.sh |

### Deployment Flow: Local (Anvil) → Monad Testnet → Monad Mainnet

#### Phase A — Local (Anvil) — Must complete before any deployment

| Priority | ID | Topic | Status | Notes |
|---|---|---|---|---|
| ~~**P0**~~ | ~~TODO-9~~ | ~~Upgrade strategy~~ | **Done** | UUPS Proxy Hybrid — PrivacyVaultUpgradeable + PositionManagerUpgradeable via ERC1967Proxy, TimelockController (48h), pause guardian |
| ~~**P1**~~ | ~~TODO-4~~ | ~~Denomination sets~~ | **Done** | Fixed tiers per asset (0.1/1/10/100 ETH). DenominationUpdated events, batch setter, deposit counter, SDK validation. Storage gap[46]→[45] |
| ~~**P2**~~ | ~~TODO-6~~ | ~~Circuit optimization~~ | **Done** | Branchless Merkle swap (~35-37% gate reduction), redundant owner removal, gate profiling script + CI job |
| ~~**P2**~~ | ~~TODO-8~~ | ~~Compliance hooks~~ | **Done** | View key design — Ed25519 + ChaCha20-Poly1305, HKDF-SHA256 hierarchy, ViewKeyRegistry (immutable), 4-layer implementation |

#### Phase B — Monad Testnet — Validate with real network conditions

| Priority | ID | Topic | Status | Notes |
|---|---|---|---|---|
| ~~**P3**~~ | ~~TODO-5~~ | ~~Gas benchmarks~~ | **Done** | Monad testnet verified (chain_id=10143). Anvil: 2.6-3.1M, Monad: 4.5-4.5M (~47-76% higher). All ops under 10M. forge snapshot CI check |

#### Phase C — Monad Mainnet — Post-audit, production deployment

| Priority | ID | Topic | Status | Notes |
|---|---|---|---|---|
| **P4** | TODO-3 | Position data storage | Open | On-chain events vs off-chain (IPFS/EthStorage). Events work fine, this is cost optimization |
| **P4** | TODO-7 | Multi-collateral | Open | Support multiple collateral types per note. Feature extension, not blocking launch |
