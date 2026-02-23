# ShadowLend

**Privacy-Preserving DeFi Lending on Monad via Zero-Knowledge Proofs**

A non-custodial privacy middleware layer that wraps Monad lending protocols (Morpho V2, Curvance, TownSquare) to hide user identity, position size, and health factor using zero-knowledge proofs. Users interact through ShadowLend instead of directly with lending protocols, preserving full composability while enabling compliance through voluntary view keys.

## Why

DeFi lending is fully transparent on-chain, exposing users to:

- **MEV extraction** — bots front-run and sandwich transactions
- **Targeted liquidation hunting** — searchers monitor positions and trigger liquidations for profit
- **Competitive intelligence leakage** — whales and institutions reveal strategy through on-chain activity

ShadowLend solves this by wrapping existing lending protocols in a ZK privacy layer. Over $1.4B has been extracted from DeFi via MEV since 2020.

## Architecture

```
                          ┌─────────────────────────────┐
                          │    Frontend (React + Vite)   │
                          └──────────────┬──────────────┘
                                         │
                          ┌──────────────▼──────────────┐
                          │  TypeScript SDK (viem + ZK)  │
                          │  Client-side proof generation │
                          └──────────────┬──────────────┘
                                         │
                    ┌────────────────────┼────────────────────┐
                    │                    │                    │
          ┌─────────▼────────┐  ┌────────▼────────┐  ┌───────▼───────┐
          │  Relayer Service  │  │  Indexer Service │  │  Liquidation  │
          │  (FastAPI+Celery) │  │  (FastAPI+GQL)   │  │  Bot          │
          └─────────┬────────┘  └────────┬────────┘  └───────┬───────┘
                    │                    │                    │
          ┌─────────▼────────────────────▼────────────────────▼───────┐
          │                    Monad (EVM)                            │
          │  ┌──────────┐ ┌──────────────┐ ┌───────────┐ ┌────────┐  │
          │  │ Privacy   │ │ Position     │ │ ZK        │ │Relayer │  │
          │  │ Vault     │ │ Manager      │ │ Verifier  │ │        │  │
          │  └─────┬─────┘ └──────────────┘ └───────────┘ └────────┘  │
          │        │                                                   │
          │  ┌─────▼──────────────────────────────────────────────┐    │
          │  │  Lending Adapters (Morpho, Curvance, TownSquare)  │    │
          │  └───────────────────────────────────────────────────-┘    │
          └───────────────────────────────────────────────────────────┘
```

**Key design decisions:**

- **Non-custodial** — users retain sole control via secret keys and note secrets
- **UTXO model** — notes are created and consumed (nullified), never modified in place
- **Incremental Merkle tree** — depth 20 (1M+ leaves), append-only, last 100 roots cached
- **Health factor in ZK** — circuits prove position health without revealing amounts
- **Gasless via relayer** — relayer pays gas, deducts fee from user's note (encoded in ZK proof)

## Tech Stack

| Layer | Technology |
|-------|------------|
| Smart Contracts | Solidity 0.8.20, Foundry |
| ZK Circuits | Noir (Aztec), Ultraplonk (no trusted setup) |
| Backend Services | Python 3.11+, FastAPI, Celery, Redis, PostgreSQL |
| SDK | TypeScript, viem |
| Frontend | React, Vite, Zustand |
| Monorepo | pnpm, Turborepo |

## Project Structure

```
├── contracts/              # Solidity smart contracts (Foundry)
│   ├── src/                #   PrivacyVault, PositionManager, ZKVerifier, Relayer, Adapters
│   ├── test/               #   Unit tests + invariant fuzzing
│   └── script/             #   Deployment scripts
├── circuits/               # Noir ZK circuits
│   ├── lib/                #   Shared library (commitments, nullifiers, health checks)
│   ├── deposit/            #   Deposit circuit
│   ├── borrow/             #   Borrow circuit
│   ├── repay/              #   Repay circuit
│   ├── withdraw/           #   Withdraw circuit (full + partial)
│   └── liquidate/          #   Liquidation circuit
├── services/               # Python backend services
│   ├── relayer/            #   Gasless tx relay (FastAPI + Celery + Redis)
│   ├── indexer/            #   Merkle tree reconstruction + GraphQL API
│   ├── liquidation_bot/    #   Health monitoring + auto-liquidation
│   └── docker-compose.yml  #   Local dev environment
├── packages/               # TypeScript SDK (pnpm workspace)
│   ├── core/               #   Types, crypto, note management
│   ├── circuits/           #   Proof generation (Noir WASM stub)
│   ├── relayer-client/     #   Relayer HTTP client
│   └── sdk/                #   PrivacyClient orchestrator
├── frontend/               # React + Vite SPA
├── tests/                  # Cross-component integration tests
│   ├── e2e/                #   Full lifecycle, concurrent, relayer, error flows
│   ├── performance/        #   Gas benchmarks, Merkle benchmarks, throughput
│   ├── privacy/            #   Event privacy, anonymity set, commitment hiding
│   └── testnet/            #   Env-gated smoke tests
├── docs/                   # Documentation
└── .github/workflows/      # CI/CD pipelines
```

## Getting Started

### Prerequisites

- [Foundry](https://book.getfoundry.sh/getting-started/installation) (forge, anvil)
- [Node.js](https://nodejs.org/) 20+ and [pnpm](https://pnpm.io/) 9+
- [Python](https://www.python.org/) 3.11+ and [Poetry](https://python-poetry.org/)
- [Noir](https://noir-lang.org/) (optional, for circuit compilation)
- [Docker](https://docs.docker.com/get-docker/) (optional, for full local environment)

### Quick Start

```bash
# Clone
git clone https://github.com/tuantqse90/privacy-focused-defi-lending.git
cd privacy-focused-defi-lending

# Smart contracts
cd contracts
forge build
forge test

# TypeScript SDK + Frontend
cd ..
pnpm install
pnpm build
pnpm test

# Python services
cd services/relayer && poetry install && poetry run pytest tests/
cd ../indexer && poetry install && poetry run pytest tests/
cd ../liquidation_bot && poetry install && poetry run pytest tests/

# Integration tests (requires Foundry)
cd ../../tests
poetry install
poetry run pytest -v --timeout=120

# Full local environment (Docker)
cd ../services
docker compose up
```

## Development Commands

### Smart Contracts

```bash
cd contracts
forge build                            # Compile
forge test                             # Run all tests (45)
forge test -vvvv                       # Verbose output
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
cd services/<service>                  # relayer, indexer, or liquidation_bot
poetry install                         # Install dependencies
poetry run pytest tests/ -v            # Run tests
poetry run pytest --cov=src            # Tests with coverage
poetry run ruff check src/             # Lint
poetry run uvicorn src.main:app --reload  # Run dev server
```

### Frontend / SDK

```bash
pnpm install                           # Install all packages
pnpm build                             # Build all packages
pnpm test                              # Run all tests
pnpm dev                               # Start frontend dev server
```

### Integration Tests

```bash
cd tests
poetry install
poetry run pytest -v --timeout=120     # All integration tests
poetry run pytest e2e/ -v              # E2E only
poetry run pytest performance/ -v      # Benchmarks only
poetry run pytest privacy/ -v          # Privacy verification only
```

## Test Suite

**293 tests passing across all components:**

| Component | Tests | Framework |
|-----------|-------|-----------|
| Solidity contracts | 45 | Foundry (unit + invariant fuzzing) |
| Indexer service | 22 | pytest |
| Relayer service | 20 | pytest |
| Liquidation bot | 16 | pytest |
| @privacy-defi/core | 35 | vitest |
| @privacy-defi/circuits | 16 | vitest |
| @privacy-defi/relayer-client | 14 | vitest |
| @privacy-defi/sdk | 29 | vitest |
| @privacy-defi/react | 19 | vitest + jsdom |
| @privacy-defi/frontend | 42 | vitest + jsdom |
| E2E integration | 17 | pytest + Anvil |
| Performance benchmarks | 10 | pytest |
| Privacy verification | 6 | pytest |
| Testnet smoke | 2 (skipped) | pytest |
| **Total** | **293** | |

## Smart Contracts

| Contract | Purpose |
|----------|---------|
| `PrivacyVault.sol` | Main entry point — deposit, borrow, repay, withdraw, liquidate |
| `PositionManager.sol` | Incremental Merkle tree (depth 20) + nullifier registry |
| `ZKVerifier.sol` | On-chain ZK proof verification with VK management |
| `Relayer.sol` | Gasless meta-transactions with nonce replay protection |
| `MorphoAdapter.sol` | Morpho V2 lending protocol integration |
| `ILendingAdapter.sol` | Standard adapter interface for protocol plugins |

## ZK Circuits

Five Noir circuits covering the full lending lifecycle:

| Circuit | Public Inputs | Purpose |
|---------|---------------|---------|
| Deposit | 4 | Prove commitment validity without revealing note contents |
| Borrow | 11 | Prove sufficient collateral + health factor without revealing position |
| Repay | 7 | Prove debt ownership + repayment validity |
| Withdraw | 12 | Prove ownership + health factor post-withdrawal (full or partial) |
| Liquidate | 12 | Prove position is unhealthy + compute seized collateral |

## Documentation

| Document | Description |
|----------|-------------|
| [Technical Spec](docs/TECHNICAL_SPEC.md) | System architecture, contract specs, circuit specs, API reference |
| [Threat Model](docs/THREAT_MODEL.md) | 20 threats, adversary profiles, privacy analysis |
| [Deployment Runbook](docs/DEPLOYMENT_RUNBOOK.md) | Deploy order, Docker/K8s, monitoring, DR |
| [Testing Strategy](docs/TESTING_STRATEGY.md) | Test cases, fuzzing, CI/CD pipeline |
| [SDK Docs](docs/SDK_DOCS.md) | TypeScript SDK classes, methods, React hooks |
| [Tokenomics](docs/TOKENOMICS_FEE_MODEL.md) | Fee architecture, relayer economics |
| [Compliance](docs/COMPLIANCE_LEGAL_FRAMEWORK.md) | View keys, sanctions screening, KYC tiers |
| [Whitepaper](docs/WHITEPAPER.md) | Public-facing whitepaper for investors/community |

## Environment Variables

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

Key variables:

| Variable | Description |
|----------|-------------|
| `RPC_URL` | Monad RPC endpoint |
| `DEPLOYER_PRIVATE_KEY` | Contract deployer key |
| `RELAYER_PRIVATE_KEY` | Relayer operator key |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |

See `.env.example` for the full list.

## CI/CD

Two GitHub Actions workflows:

- **`ci.yml`** — Runs on PRs and pushes to main: linting, Solidity tests, service tests (matrix), SDK tests, E2E integration tests (main only)
- **`release.yml`** — Runs on release tags: full test suite + extended fuzzing (2000 runs) + gas report

## License

All rights reserved.
