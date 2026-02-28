# Contributing to ShadowLend

Thank you for your interest in contributing to ShadowLend, a privacy-focused DeFi lending middleware on Monad.

## Getting Started

### Prerequisites

- **Node.js** 20+ and **pnpm** 9+
- **Python** 3.11+ and **Poetry**
- **Foundry** (forge, cast, anvil)
- **Noir** (nargo 0.36.0) for ZK circuit development
- **Docker** and **Docker Compose** for local services

### Setup

```bash
# Clone the repository
git clone https://github.com/tuantqse90/privacy-focused-defi-lending.git
cd privacy-focused-defi-lending

# Install TypeScript dependencies
pnpm install

# Install Python service dependencies
cd services/relayer && poetry install && cd ../..
cd services/indexer && poetry install && cd ../..
cd services/liquidation_bot && poetry install && cd ../..

# Build contracts
cd contracts && forge build && cd ..

# Start local services (Anvil + Postgres + Redis)
cd services && docker compose up -d && cd ..
```

### Running Tests

```bash
# Smart contracts
cd contracts && forge test -vvv

# TypeScript SDK + Frontend
pnpm test

# Python services
cd services/relayer && poetry run pytest tests/ -v
cd services/indexer && poetry run pytest tests/ -v
cd services/liquidation_bot && poetry run pytest tests/ -v

# E2E integration tests (requires Anvil running)
cd tests && poetry run pytest e2e/ -v

# Subgraph
cd subgraph && npm install && npx graph codegen && npx graph build
```

## Development Workflow

1. **Create a branch** from `main` for your changes.
2. **Make your changes** following the coding conventions below.
3. **Write tests** for any new functionality.
4. **Run the relevant test suite** to verify your changes.
5. **Open a pull request** against `main`.

## Coding Conventions

### Solidity
- Foundry best practices, OpenZeppelin contracts
- Custom errors (not require strings)
- NatSpec on all public/external functions
- ReentrancyGuard on all external state-changing functions
- Test files: `ContractName.t.sol`

### TypeScript
- Strict TypeScript with type hints
- `viem` for blockchain interaction (not ethers.js)
- Functional React components with hooks
- Tests with Vitest

### Python
- Type hints everywhere
- FastAPI for HTTP, Pydantic for validation
- async/await for I/O
- Ruff for linting (`ruff check src/`)
- Test files: `test_*.py`

### Noir (ZK Circuits)
- One circuit per directory under `circuits/`
- Private inputs first in function signatures
- Explicit range checks on all arithmetic

## Security

- **NEVER** log proof contents, secret keys, note data, or user IPs
- **NEVER** store secrets in code — use environment variables
- All token transfers use SafeERC20
- See `SECURITY.md` for vulnerability reporting

## Pull Request Guidelines

- Keep PRs focused — one feature or fix per PR
- Include tests for new functionality
- Update `PROGRESS.md` if completing a tracked task
- Ensure CI passes before requesting review
- Use the PR template for consistent descriptions

## Questions?

Open a GitHub issue for questions about the codebase or architecture. See `docs/TECHNICAL_SPEC.md` for detailed system documentation.
