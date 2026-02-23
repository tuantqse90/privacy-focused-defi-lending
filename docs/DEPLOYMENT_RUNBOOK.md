# ZK Privacy Middleware Layer -- Deployment & DevOps Runbook

## v0.1.0

**Status:** Draft
**Last Updated:** 2026-02-23
**Authors:** Privacy DeFi Team
**Related:** [Technical Specification](./TECHNICAL_SPEC.md) | [Threat Model](./THREAT_MODEL.md)

---

## Table of Contents

1. [Prerequisites & Environment Setup](#1-prerequisites--environment-setup)
2. [Smart Contract Deployment Order](#2-smart-contract-deployment-order)
3. [ZK Circuit Compilation & Key Generation](#3-zk-circuit-compilation--key-generation)
4. [Off-chain Service Deployment](#4-off-chain-service-deployment)
5. [Monitoring & Alerting](#5-monitoring--alerting)
6. [Upgrade Procedures](#6-upgrade-procedures)
7. [Disaster Recovery](#7-disaster-recovery)
8. [Environment Matrix](#8-environment-matrix)
9. [Operational Checklists](#9-operational-checklists)
10. [Secrets Management](#10-secrets-management)

---

## 1. Prerequisites & Environment Setup

### 1.1 Required Tooling

Install the following tools at the specified minimum versions before proceeding with any deployment activity.

| Tool | Minimum Version | Purpose | Install Command |
|---|---|---|---|
| **Foundry (forge, cast, anvil)** | v0.2.0 (nightly) | Smart contract compilation, testing, deployment | `curl -L https://foundry.paradigm.xyz \| bash && foundryup` |
| **Noir (nargo)** | v0.34.0+ | ZK circuit compilation and proof generation | `curl -L https://raw.githubusercontent.com/noir-lang/noirup/main/install \| bash && noirup` |
| **Python** | v3.11+ | Off-chain services runtime (Relayer, Indexer, Liquidation Bot) | `pyenv install 3.11 && pyenv global 3.11` |
| **Poetry** | v1.8+ | Package manager for Python services | `pip install poetry` |
| **Node.js** | v20.11 LTS | Frontend and Noir tooling only | `nvm install 20.11` |
| **Docker** | v25.0+ | Containerized service deployment | [docker.com](https://docs.docker.com/get-docker/) |
| **Docker Compose** | v2.24+ | Local multi-service orchestration | Bundled with Docker Desktop |
| **kubectl** | v1.29+ | Kubernetes cluster management | `brew install kubectl` |
| **Helm** | v3.14+ | Kubernetes package manager | `brew install helm` |
| **PostgreSQL client** | v16+ | Indexer database operations | `brew install postgresql@16` |
| **Redis CLI** | v7.2+ | Relayer queue inspection and debugging | `brew install redis` |
| **jq** | v1.7+ | JSON processing in scripts | `brew install jq` |
| **gh** | v2.40+ | GitHub CLI for release automation | `brew install gh` |

**Verification script:**

```bash
#!/bin/bash
# scripts/check-prerequisites.sh

set -euo pipefail

echo "=== Checking Prerequisites ==="

check_cmd() {
  local cmd=$1
  local min_version=$2
  if ! command -v "$cmd" &> /dev/null; then
    echo "FAIL: $cmd not found. Install it first."
    return 1
  fi
  echo "OK: $cmd found at $(which $cmd)"
}

check_cmd forge "0.2.0"
check_cmd nargo "0.34.0"
check_cmd python3 "3.11.0"
check_cmd poetry "1.8.0"
check_cmd node "20.11.0"
check_cmd docker "25.0.0"
check_cmd kubectl "1.29.0"
check_cmd helm "3.14.0"
check_cmd psql "16.0"
check_cmd redis-cli "7.2.0"
check_cmd jq "1.7"

echo ""
echo "=== Python version check (backend services) ==="
PYTHON_VERSION=$(python3 --version)
echo "Python: $PYTHON_VERSION"

echo ""
echo "=== Node.js version check (frontend/Noir tooling) ==="
NODE_VERSION=$(node -v)
echo "Node.js: $NODE_VERSION"

echo ""
echo "=== Foundry version check ==="
forge --version

echo ""
echo "=== Noir version check ==="
nargo --version

echo ""
echo "All prerequisites verified."
```

### 1.2 Environment Variables Template

Create a `.env` file from this template. **Never commit `.env` files to version control.**

```bash
# .env.example
# Copy to .env and fill in values: cp .env.example .env

# ============================================================
# NETWORK CONFIGURATION
# ============================================================
# Monad RPC endpoint (use dedicated node for production)
MONAD_RPC_URL=https://rpc.monad.xyz
MONAD_CHAIN_ID=10143
MONAD_EXPLORER_URL=https://explorer.monad.xyz
MONAD_EXPLORER_API_KEY=

# Fallback RPC (different provider for redundancy)
MONAD_RPC_URL_FALLBACK=https://monad-rpc.dwellir.com

# ============================================================
# DEPLOYER CONFIGURATION
# ============================================================
# Deployer wallet private key (used only during deployment)
# In production, use hardware wallet or KMS signer
DEPLOYER_PRIVATE_KEY=0x_NEVER_COMMIT_THIS

# Deployer address (derived from private key, for reference)
DEPLOYER_ADDRESS=0x...

# ============================================================
# CONTRACT ADDRESSES (populated after deployment)
# ============================================================
PRIVACY_VAULT_ADDRESS=
POSITION_MANAGER_ADDRESS=
ZK_VERIFIER_ADDRESS=
RELAYER_CONTRACT_ADDRESS=
MORPHO_ADAPTER_ADDRESS=
CURVANCE_ADAPTER_ADDRESS=

# External protocol addresses on Monad
MORPHO_V2_ADDRESS=
CURVANCE_ADDRESS=
WETH_ADDRESS=
USDC_ADDRESS=
USDT_ADDRESS=

# ============================================================
# RELAYER SERVICE
# ============================================================
RELAYER_PRIVATE_KEY=0x_NEVER_COMMIT_THIS
RELAYER_ADDRESS=
RELAYER_MIN_BALANCE_ETH=1.0
RELAYER_FEE_MULTIPLIER=1.1
RELAYER_MIN_FEE_USD=0.50
RELAYER_MAX_PENDING_TXS=20
RELAYER_RATE_LIMIT_WINDOW_MS=60000
RELAYER_RATE_LIMIT_MAX_REQUESTS=10
RELAYER_PORT=3001

# ============================================================
# INDEXER SERVICE
# ============================================================
INDEXER_PORT=3002
INDEXER_DATABASE_URL=postgresql://indexer:password@localhost:5432/privacy_indexer
INDEXER_START_BLOCK=0
INDEXER_POLLING_INTERVAL_MS=2000
INDEXER_BATCH_SIZE=1000

# ============================================================
# LIQUIDATION BOT
# ============================================================
LIQUIDATION_BOT_PRIVATE_KEY=0x_NEVER_COMMIT_THIS
LIQUIDATION_KEY_PRIVATE=0x_NEVER_COMMIT_THIS
LIQUIDATION_HEALTH_FACTOR_THRESHOLD=1.0
LIQUIDATION_GAS_MULTIPLIER=1.2
LIQUIDATION_POLLING_INTERVAL_MS=5000
LIQUIDATION_MAX_CONCURRENT=5
LIQUIDATION_MIN_PROFIT_USD=10.0

# ============================================================
# MONITORING
# ============================================================
PROMETHEUS_PORT=9090
GRAFANA_PORT=3000
GRAFANA_ADMIN_PASSWORD=changeme
ALERTMANAGER_WEBHOOK_URL=
PAGERDUTY_INTEGRATION_KEY=
OPSGENIE_API_KEY=

# ============================================================
# SECRETS BACKEND
# ============================================================
# Options: "env" (dev only), "vault" (HashiCorp Vault), "aws-kms"
SECRETS_BACKEND=env
VAULT_ADDR=https://vault.internal.example.com:8200
VAULT_TOKEN=
AWS_KMS_KEY_ID=
AWS_REGION=us-east-1
```

### 1.3 Hardware Requirements

| Service | CPU | RAM | Disk | Network | Notes |
|---|---|---|---|---|---|
| **Forge Deployment** | 4 cores | 8 GB | 10 GB SSD | 100 Mbps | One-time; runs locally or in CI |
| **Noir Compilation** | 8 cores | 16 GB | 20 GB SSD | N/A | Circuit compilation is CPU-intensive |
| **Relayer Service** | 2 cores | 4 GB | 20 GB SSD | 1 Gbps | Low latency to Monad RPC required |
| **Indexer Service** | 4 cores | 8 GB | 100 GB SSD | 500 Mbps | Disk grows with chain history |
| **Indexer PostgreSQL** | 4 cores | 16 GB | 500 GB NVMe | Local/fast | IOPS-sensitive; use NVMe |
| **Relayer Redis** | 2 cores | 4 GB | 10 GB SSD | Local/fast | In-memory queue; low latency |
| **Liquidation Bot** | 4 cores | 8 GB | 20 GB SSD | 1 Gbps | Proof generation + tx submission |
| **Monitoring Stack** | 4 cores | 8 GB | 200 GB SSD | 500 Mbps | Prometheus TSDB storage |

**Production recommendation:** Run the Relayer and Liquidation Bot in separate availability zones with dedicated Monad RPC nodes. The Indexer should have its own RPC connection to avoid contention.

### 1.4 Network Configuration

| Parameter | Monad Devnet | Monad Testnet | Monad Mainnet |
|---|---|---|---|
| Chain ID | 41454 | 10143 | TBD |
| RPC URL | `https://rpc.devnet.monad.xyz` | `https://rpc.testnet.monad.xyz` | `https://rpc.monad.xyz` |
| Explorer | `https://explorer.devnet.monad.xyz` | `https://explorer.testnet.monad.xyz` | `https://explorer.monad.xyz` |
| Block time | ~1s | ~1s | ~1s |
| Gas token | MON | MON | MON |
| WebSocket RPC | `wss://ws.devnet.monad.xyz` | `wss://ws.testnet.monad.xyz` | `wss://ws.monad.xyz` |

**Foundry chain configuration (`foundry.toml`):**

```toml
[profile.default]
src = "src"
out = "out"
libs = ["lib"]
solc_version = "0.8.24"
optimizer = true
optimizer_runs = 200
via_ir = true
evm_version = "cancun"
ffi = true

[profile.default.fmt]
line_length = 120
tab_width = 4

[rpc_endpoints]
monad_devnet = "${MONAD_RPC_URL_DEVNET}"
monad_testnet = "${MONAD_RPC_URL_TESTNET}"
monad_mainnet = "${MONAD_RPC_URL}"

[etherscan]
monad_devnet = { key = "${MONAD_EXPLORER_API_KEY}", url = "${MONAD_EXPLORER_URL}/api" }
monad_testnet = { key = "${MONAD_EXPLORER_API_KEY}", url = "${MONAD_EXPLORER_URL}/api" }
monad_mainnet = { key = "${MONAD_EXPLORER_API_KEY}", url = "${MONAD_EXPLORER_URL}/api" }
```

---

## 2. Smart Contract Deployment Order

### 2.1 Dependency Graph

Contracts must be deployed in a specific order because of immutable constructor dependencies. The graph below shows the required sequence.

```
                    ┌────────────────────┐
          ┌────────►│  ZKVerifier.sol     │
          │         │  (no dependencies)  │
          │         └─────────┬──────────┘
          │                   │
          │         ┌─────────▼──────────┐
          │    ┌───►│ PositionManager.sol │
          │    │    │ (needs: vault addr) │
          │    │    └─────────┬──────────┘
          │    │              │
          │    │    ┌─────────▼──────────┐
          ├────┼───►│  PrivacyVault.sol   │◄──── Central contract
          │    │    │ (needs: ZKVerifier, │       Deployed 3rd
          │    │    │  PositionManager,   │
          │    │    │  Relayer.sol addr)  │
          │    │    └─────────┬──────────┘
          │    │              │
          │    │    ┌─────────▼──────────┐
          │    └───►│  Relayer.sol        │
          │         │ (needs: vault addr) │
          │         └─────────┬──────────┘
          │                   │
          │         ┌─────────▼──────────┐
          └────────►│  LendingAdapters    │
                    │ MorphoAdapter.sol   │
                    │ CurvanceAdapter.sol │
                    │ (need: vault addr,  │
                    │  protocol addr)     │
                    └────────────────────┘
```

**Deployment order (resolve circular dependency via two-phase initialization):**

1. `ZKVerifier.sol` -- no dependencies
2. `PositionManager.sol` -- pass placeholder vault address (or use `initialize()`)
3. `Relayer.sol` -- pass placeholder vault address
4. `PrivacyVault.sol` -- pass ZKVerifier, PositionManager, Relayer addresses
5. Call `PositionManager.setVault(privacyVault)` -- back-link
6. Call `Relayer.setVault(privacyVault)` -- back-link
7. `MorphoAdapter.sol` -- pass Morpho address, vault address
8. `CurvanceAdapter.sol` -- pass Curvance address, vault address
9. Post-deployment configuration calls

### 2.2 Step-by-Step Deployment Commands

**Phase 1: Deploy Core Contracts**

```bash
# Step 1: Deploy ZKVerifier (no constructor args)
forge create src/ZKVerifier.sol:ZKVerifier \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --verify \
  --verifier-url "${MONAD_EXPLORER_URL}/api" \
  --etherscan-api-key $MONAD_EXPLORER_API_KEY \
  --json | tee deployments/zkverifier.json

export ZK_VERIFIER_ADDRESS=$(jq -r '.deployedTo' deployments/zkverifier.json)
echo "ZKVerifier deployed to: $ZK_VERIFIER_ADDRESS"
```

```bash
# Step 2: Deploy PositionManager
# Constructor: address vault_ (use deployer as placeholder, will update)
forge create src/PositionManager.sol:PositionManager \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --constructor-args $DEPLOYER_ADDRESS \
  --verify \
  --verifier-url "${MONAD_EXPLORER_URL}/api" \
  --etherscan-api-key $MONAD_EXPLORER_API_KEY \
  --json | tee deployments/positionmanager.json

export POSITION_MANAGER_ADDRESS=$(jq -r '.deployedTo' deployments/positionmanager.json)
echo "PositionManager deployed to: $POSITION_MANAGER_ADDRESS"
```

```bash
# Step 3: Deploy Relayer.sol
# Constructor: address vault_ (placeholder), address owner_
forge create src/Relayer.sol:Relayer \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --constructor-args $DEPLOYER_ADDRESS $DEPLOYER_ADDRESS \
  --verify \
  --verifier-url "${MONAD_EXPLORER_URL}/api" \
  --etherscan-api-key $MONAD_EXPLORER_API_KEY \
  --json | tee deployments/relayer.json

export RELAYER_CONTRACT_ADDRESS=$(jq -r '.deployedTo' deployments/relayer.json)
echo "Relayer.sol deployed to: $RELAYER_CONTRACT_ADDRESS"
```

```bash
# Step 4: Deploy PrivacyVault
# Constructor: IZKVerifier zkVerifier_, IPositionManager positionManager_,
#              address relayerContract_, address owner_
forge create src/PrivacyVault.sol:PrivacyVault \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --constructor-args \
    $ZK_VERIFIER_ADDRESS \
    $POSITION_MANAGER_ADDRESS \
    $RELAYER_CONTRACT_ADDRESS \
    $DEPLOYER_ADDRESS \
  --verify \
  --verifier-url "${MONAD_EXPLORER_URL}/api" \
  --etherscan-api-key $MONAD_EXPLORER_API_KEY \
  --json | tee deployments/privacyvault.json

export PRIVACY_VAULT_ADDRESS=$(jq -r '.deployedTo' deployments/privacyvault.json)
echo "PrivacyVault deployed to: $PRIVACY_VAULT_ADDRESS"
```

**Phase 2: Back-link Circular Dependencies**

```bash
# Step 5: Set vault address on PositionManager
cast send $POSITION_MANAGER_ADDRESS \
  "setVault(address)" $PRIVACY_VAULT_ADDRESS \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY

# Step 6: Set vault address on Relayer.sol
cast send $RELAYER_CONTRACT_ADDRESS \
  "setVault(address)" $PRIVACY_VAULT_ADDRESS \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY
```

**Phase 3: Deploy Lending Adapters**

```bash
# Step 7: Deploy MorphoAdapter
# Constructor: address morpho_, address vault_
forge create src/adapters/MorphoAdapter.sol:MorphoAdapter \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --constructor-args $MORPHO_V2_ADDRESS $PRIVACY_VAULT_ADDRESS \
  --verify \
  --verifier-url "${MONAD_EXPLORER_URL}/api" \
  --etherscan-api-key $MONAD_EXPLORER_API_KEY \
  --json | tee deployments/morphoadapter.json

export MORPHO_ADAPTER_ADDRESS=$(jq -r '.deployedTo' deployments/morphoadapter.json)
echo "MorphoAdapter deployed to: $MORPHO_ADAPTER_ADDRESS"

# Step 8: Deploy CurvanceAdapter
forge create src/adapters/CurvanceAdapter.sol:CurvanceAdapter \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --constructor-args $CURVANCE_ADDRESS $PRIVACY_VAULT_ADDRESS \
  --verify \
  --verifier-url "${MONAD_EXPLORER_URL}/api" \
  --etherscan-api-key $MONAD_EXPLORER_API_KEY \
  --json | tee deployments/curvanceadapter.json

export CURVANCE_ADAPTER_ADDRESS=$(jq -r '.deployedTo' deployments/curvanceadapter.json)
echo "CurvanceAdapter deployed to: $CURVANCE_ADAPTER_ADDRESS"
```

### 2.3 Constructor Arguments Reference

| Contract | Argument | Type | Description |
|---|---|---|---|
| `ZKVerifier` | *(none)* | -- | Standalone; owner set to `msg.sender` |
| `PositionManager` | `vault_` | `address` | PrivacyVault address (set via `setVault` post-deploy) |
| `Relayer.sol` | `vault_` | `address` | PrivacyVault address (set via `setVault` post-deploy) |
| | `owner_` | `address` | Admin/owner address |
| `PrivacyVault` | `zkVerifier_` | `address` | ZKVerifier contract address |
| | `positionManager_` | `address` | PositionManager contract address |
| | `relayerContract_` | `address` | Relayer.sol contract address |
| | `owner_` | `address` | Admin/owner address (multisig in production) |
| `MorphoAdapter` | `morpho_` | `address` | Morpho V2 core contract on Monad |
| | `vault_` | `address` | PrivacyVault contract address |
| `CurvanceAdapter` | `curvance_` | `address` | Curvance core contract on Monad |
| | `vault_` | `address` | PrivacyVault contract address |

### 2.4 Post-Deployment Configuration

After all contracts are deployed and back-linked, execute the following configuration transactions.

```bash
# --- Register Adapters with PrivacyVault ---

# Register Morpho adapter (protocol ID = 0)
cast send $PRIVACY_VAULT_ADDRESS \
  "registerAdapter(uint256,address)" 0 $MORPHO_ADAPTER_ADDRESS \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY

# Register Curvance adapter (protocol ID = 1)
cast send $PRIVACY_VAULT_ADDRESS \
  "registerAdapter(uint256,address)" 1 $CURVANCE_ADAPTER_ADDRESS \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY

# --- Set Verification Keys (see Section 3 for key generation) ---

# Upload deposit circuit VK (circuit ID = 0)
cast send $ZK_VERIFIER_ADDRESS \
  "setVerificationKey(uint256,bytes)" 0 $(cat circuits/deposit/target/vk.hex) \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY

# Upload borrow circuit VK (circuit ID = 1)
cast send $ZK_VERIFIER_ADDRESS \
  "setVerificationKey(uint256,bytes)" 1 $(cat circuits/borrow/target/vk.hex) \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY

# Upload repay circuit VK (circuit ID = 2)
cast send $ZK_VERIFIER_ADDRESS \
  "setVerificationKey(uint256,bytes)" 2 $(cat circuits/repay/target/vk.hex) \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY

# Upload withdraw circuit VK (circuit ID = 3)
cast send $ZK_VERIFIER_ADDRESS \
  "setVerificationKey(uint256,bytes)" 3 $(cat circuits/withdraw/target/vk.hex) \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY

# Upload liquidate circuit VK (circuit ID = 4)
cast send $ZK_VERIFIER_ADDRESS \
  "setVerificationKey(uint256,bytes)" 4 $(cat circuits/liquidate/target/vk.hex) \
  --rpc-url $MONAD_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY

# --- Set Allowed Denominations ---

# WETH denominations: 0.1, 1, 10, 100 ETH (in wei)
cast send $PRIVACY_VAULT_ADDRESS \
  "setAllowedDenomination(address,uint256,bool)" \
  $WETH_ADDRESS 100000000000000000 true \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

cast send $PRIVACY_VAULT_ADDRESS \
  "setAllowedDenomination(address,uint256,bool)" \
  $WETH_ADDRESS 1000000000000000000 true \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

cast send $PRIVACY_VAULT_ADDRESS \
  "setAllowedDenomination(address,uint256,bool)" \
  $WETH_ADDRESS 10000000000000000000 true \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

cast send $PRIVACY_VAULT_ADDRESS \
  "setAllowedDenomination(address,uint256,bool)" \
  $WETH_ADDRESS 100000000000000000000 true \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

# USDC denominations: 100, 1000, 10000, 100000 USDC (6 decimals)
cast send $PRIVACY_VAULT_ADDRESS \
  "setAllowedDenomination(address,uint256,bool)" \
  $USDC_ADDRESS 100000000 true \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

cast send $PRIVACY_VAULT_ADDRESS \
  "setAllowedDenomination(address,uint256,bool)" \
  $USDC_ADDRESS 1000000000 true \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

cast send $PRIVACY_VAULT_ADDRESS \
  "setAllowedDenomination(address,uint256,bool)" \
  $USDC_ADDRESS 10000000000 true \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

cast send $PRIVACY_VAULT_ADDRESS \
  "setAllowedDenomination(address,uint256,bool)" \
  $USDC_ADDRESS 100000000000 true \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

# --- Authorize the Relayer EOA ---

cast send $RELAYER_CONTRACT_ADDRESS \
  "addRelayer(address)" $RELAYER_ADDRESS \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

# --- Set Minimum Relayer Fees (in wei) ---

# Borrow (op=1): 0.001 ETH min fee
cast send $RELAYER_CONTRACT_ADDRESS \
  "setMinFee(uint256,uint256)" 1 1000000000000000 \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

# Repay (op=2): 0.001 ETH min fee
cast send $RELAYER_CONTRACT_ADDRESS \
  "setMinFee(uint256,uint256)" 2 1000000000000000 \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

# Withdraw (op=3): 0.001 ETH min fee
cast send $RELAYER_CONTRACT_ADDRESS \
  "setMinFee(uint256,uint256)" 3 1000000000000000 \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

# Liquidate (op=4): 0 min fee (liquidation is self-incentivized via bonus)
cast send $RELAYER_CONTRACT_ADDRESS \
  "setMinFee(uint256,uint256)" 4 0 \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

# --- Set Protocol Fee ---

# 0.3% protocol fee (30 basis points)
cast send $PRIVACY_VAULT_ADDRESS \
  "setProtocolFee(uint256)" 30 \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY

# Set fee recipient (treasury multisig)
cast send $PRIVACY_VAULT_ADDRESS \
  "setFeeRecipient(address)" $FEE_RECIPIENT_ADDRESS \
  --rpc-url $MONAD_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY
```

### 2.5 Deployment Verification

```bash
#!/bin/bash
# scripts/verify-deployment.sh
set -euo pipefail

echo "=== Verifying Deployment ==="

# Check ZKVerifier
echo "--- ZKVerifier ---"
cast call $ZK_VERIFIER_ADDRESS "owner()(address)" --rpc-url $MONAD_RPC_URL
for i in 0 1 2 3 4; do
  VK_LEN=$(cast call $ZK_VERIFIER_ADDRESS \
    "getVerificationKey(uint256)(bytes)" $i --rpc-url $MONAD_RPC_URL | wc -c)
  echo "Circuit $i VK length: $VK_LEN bytes"
done

# Check PositionManager
echo "--- PositionManager ---"
VAULT_FROM_PM=$(cast call $POSITION_MANAGER_ADDRESS "vault()(address)" --rpc-url $MONAD_RPC_URL)
echo "Vault address in PositionManager: $VAULT_FROM_PM"
[ "$VAULT_FROM_PM" = "$PRIVACY_VAULT_ADDRESS" ] && echo "MATCH" || echo "MISMATCH!"

ROOT=$(cast call $POSITION_MANAGER_ADDRESS "getRoot()(bytes32)" --rpc-url $MONAD_RPC_URL)
echo "Initial Merkle root: $ROOT"

NEXT_LEAF=$(cast call $POSITION_MANAGER_ADDRESS "getLeafIndex()(uint256)" --rpc-url $MONAD_RPC_URL)
echo "Next leaf index: $NEXT_LEAF"

# Check PrivacyVault
echo "--- PrivacyVault ---"
cast call $PRIVACY_VAULT_ADDRESS "zkVerifier()(address)" --rpc-url $MONAD_RPC_URL
cast call $PRIVACY_VAULT_ADDRESS "positionManager()(address)" --rpc-url $MONAD_RPC_URL
cast call $PRIVACY_VAULT_ADDRESS "paused()(bool)" --rpc-url $MONAD_RPC_URL

for i in 0 1; do
  ADAPTER=$(cast call $PRIVACY_VAULT_ADDRESS \
    "adapters(uint256)(address)" $i --rpc-url $MONAD_RPC_URL)
  echo "Adapter $i: $ADAPTER"
done

# Check Relayer.sol
echo "--- Relayer.sol ---"
IS_AUTHORIZED=$(cast call $RELAYER_CONTRACT_ADDRESS \
  "authorizedRelayers(address)(bool)" $RELAYER_ADDRESS --rpc-url $MONAD_RPC_URL)
echo "Relayer $RELAYER_ADDRESS authorized: $IS_AUTHORIZED"

echo ""
echo "=== Verification Complete ==="
```

### 2.6 Address Registry

All deployed contract addresses are stored in a JSON file committed to the repository and keyed by network.

```json
{
  "version": "0.1.0",
  "deployedAt": "2026-02-23T00:00:00Z",
  "networks": {
    "monad-devnet": {
      "chainId": 41454,
      "contracts": {
        "ZKVerifier": "0x...",
        "PositionManager": "0x...",
        "PrivacyVault": "0x...",
        "Relayer": "0x...",
        "MorphoAdapter": "0x...",
        "CurvanceAdapter": "0x..."
      },
      "deployer": "0x...",
      "blockNumber": 12345
    },
    "monad-testnet": {
      "chainId": 10143,
      "contracts": {}
    },
    "monad-mainnet": {
      "chainId": 0,
      "contracts": {}
    }
  }
}
```

File location: `deployments/addresses.json`

---

## 3. ZK Circuit Compilation & Key Generation

### 3.1 Circuit Directory Structure

```
circuits/
  deposit/
    src/
      main.nr
    Nargo.toml
  borrow/
    src/
      main.nr
    Nargo.toml
  repay/
    src/
      main.nr
    Nargo.toml
  withdraw/
    src/
      main.nr
    Nargo.toml
  liquidate/
    src/
      main.nr
    Nargo.toml
  lib/
    src/
      merkle.nr
      pedersen.nr
      health_factor.nr
      note.nr
    Nargo.toml
```

**Example `Nargo.toml` (borrow circuit):**

```toml
[package]
name = "borrow"
type = "bin"
authors = ["Privacy DeFi Team"]
compiler_version = ">=0.34.0"

[dependencies]
lib = { path = "../lib" }
```

### 3.2 Compilation Commands

```bash
#!/bin/bash
# scripts/compile-circuits.sh
set -euo pipefail

CIRCUITS=("deposit" "borrow" "repay" "withdraw" "liquidate")

echo "=== Compiling ZK Circuits ==="

for circuit in "${CIRCUITS[@]}"; do
  echo ""
  echo "--- Compiling $circuit ---"
  cd "circuits/$circuit"

  # Clean previous artifacts
  rm -rf target/

  # Compile the circuit
  nargo compile

  # Verify compilation succeeded
  if [ -f "target/${circuit}.json" ]; then
    echo "OK: $circuit compiled successfully"
    echo "Artifact size: $(du -h target/${circuit}.json | cut -f1)"
  else
    echo "FAIL: $circuit compilation failed"
    exit 1
  fi

  cd ../..
done

echo ""
echo "=== All circuits compiled ==="
```

### 3.3 Verification Key Generation and Export

```bash
#!/bin/bash
# scripts/generate-vks.sh
set -euo pipefail

CIRCUITS=("deposit" "borrow" "repay" "withdraw" "liquidate")

echo "=== Generating Verification Keys ==="

mkdir -p artifacts/vks

for circuit in "${CIRCUITS[@]}"; do
  echo ""
  echo "--- Generating VK for $circuit ---"
  cd "circuits/$circuit"

  # Generate the verification key from the compiled circuit
  # This produces target/vk (binary) and we convert to hex for on-chain upload
  nargo codegen-verifier

  # The codegen-verifier command outputs a Solidity verifier contract
  # Extract the VK bytes for upload to ZKVerifier.sol
  if [ -f "target/contract/plonk_vk.sol" ]; then
    echo "OK: Verifier contract generated for $circuit"
  fi

  # Export VK as hex for cast send
  # nargo also outputs the raw VK which we convert
  xxd -p target/vk | tr -d '\n' > target/vk.hex
  cp target/vk.hex "../../artifacts/vks/${circuit}_vk.hex"

  echo "VK exported to artifacts/vks/${circuit}_vk.hex"
  echo "VK size: $(wc -c < target/vk.hex) hex chars"

  # Compute VK hash for verification
  VK_HASH=$(sha256sum target/vk.hex | cut -d' ' -f1)
  echo "VK SHA256: $VK_HASH"
  echo "$VK_HASH" > "../../artifacts/vks/${circuit}_vk.sha256"

  cd ../..
done

echo ""
echo "=== VK Generation Complete ==="
echo ""
echo "Verification keys stored in artifacts/vks/"
ls -la artifacts/vks/
```

### 3.4 Uploading VKs to ZKVerifier Contract

```bash
#!/bin/bash
# scripts/upload-vks.sh
set -euo pipefail

CIRCUITS=("deposit" "borrow" "repay" "withdraw" "liquidate")
CIRCUIT_IDS=(0 1 2 3 4)

echo "=== Uploading Verification Keys to ZKVerifier ==="

for i in "${!CIRCUITS[@]}"; do
  circuit="${CIRCUITS[$i]}"
  circuit_id="${CIRCUIT_IDS[$i]}"
  vk_hex="0x$(cat artifacts/vks/${circuit}_vk.hex)"

  echo ""
  echo "--- Uploading VK for $circuit (circuit ID $circuit_id) ---"

  TX_HASH=$(cast send $ZK_VERIFIER_ADDRESS \
    "setVerificationKey(uint256,bytes)" \
    $circuit_id \
    $vk_hex \
    --rpc-url $MONAD_RPC_URL \
    --private-key $DEPLOYER_PRIVATE_KEY \
    --json | jq -r '.transactionHash')

  echo "TX: $TX_HASH"

  # Wait for confirmation
  cast receipt $TX_HASH --rpc-url $MONAD_RPC_URL --json | \
    jq '{status, blockNumber, gasUsed}'

  # Verify the VK was stored correctly
  STORED_VK_HASH=$(cast call $ZK_VERIFIER_ADDRESS \
    "getVerificationKey(uint256)(bytes)" $circuit_id \
    --rpc-url $MONAD_RPC_URL | sha256sum | cut -d' ' -f1)

  LOCAL_VK_HASH=$(cat artifacts/vks/${circuit}_vk.sha256)

  echo "On-chain VK hash: $STORED_VK_HASH"
  echo "Local VK hash:    $LOCAL_VK_HASH"
done

echo ""
echo "=== VK Upload Complete ==="
```

### 3.5 Circuit Artifact Hosting (Client-Side WASM Proof Generation)

Clients generate proofs in the browser using compiled circuit artifacts loaded via WASM. These artifacts must be hosted on a CDN or IPFS.

```bash
#!/bin/bash
# scripts/publish-circuit-artifacts.sh
set -euo pipefail

CIRCUITS=("deposit" "borrow" "repay" "withdraw" "liquidate")
VERSION=$(cat circuits/VERSION)  # e.g., "0.1.0"
ARTIFACTS_DIR="artifacts/client"

echo "=== Publishing Circuit Artifacts for Client ==="

mkdir -p $ARTIFACTS_DIR

for circuit in "${CIRCUITS[@]}"; do
  echo "--- Packaging $circuit ---"

  # The compiled circuit JSON is needed for client-side proof generation
  cp "circuits/$circuit/target/${circuit}.json" \
     "$ARTIFACTS_DIR/${circuit}_${VERSION}.json"

  # Compute content hash for SRI (Subresource Integrity)
  HASH=$(shasum -b -a 384 "$ARTIFACTS_DIR/${circuit}_${VERSION}.json" | \
    awk '{print $1}' | xxd -r -p | base64)
  echo "  SRI: sha384-$HASH"
  echo "sha384-$HASH" > "$ARTIFACTS_DIR/${circuit}_${VERSION}.sri"
done

# Create manifest
cat > "$ARTIFACTS_DIR/manifest.json" <<EOF
{
  "version": "$VERSION",
  "circuits": {
    "deposit":   { "file": "deposit_${VERSION}.json",   "circuitId": 0 },
    "borrow":    { "file": "borrow_${VERSION}.json",    "circuitId": 1 },
    "repay":     { "file": "repay_${VERSION}.json",     "circuitId": 2 },
    "withdraw":  { "file": "withdraw_${VERSION}.json",  "circuitId": 3 },
    "liquidate": { "file": "liquidate_${VERSION}.json", "circuitId": 4 }
  }
}
EOF

echo ""
echo "=== Upload artifacts to CDN/IPFS ==="
echo "Option A: Upload to S3 + CloudFront"
echo "  aws s3 sync $ARTIFACTS_DIR s3://privacy-defi-circuits/v${VERSION}/"
echo ""
echo "Option B: Pin to IPFS"
echo "  ipfs add -r $ARTIFACTS_DIR"
echo ""
echo "Artifacts ready in $ARTIFACTS_DIR/"
```

### 3.6 Versioning Strategy for Circuit Updates

Circuit updates are high-risk operations (see Threat Model T-SC-03). Follow this protocol:

| Step | Action | Owner | Timeline |
|---|---|---|---|
| 1 | Develop and test new circuit locally | ZK Engineer | Days-Weeks |
| 2 | Full test suite passes (`nargo test`) | ZK Engineer | -- |
| 3 | External audit of circuit changes | Security Lead | 2-4 weeks |
| 4 | Compile new circuit, generate new VK | ZK Engineer | Hours |
| 5 | Deploy new VK to testnet ZKVerifier | DevOps | Hours |
| 6 | Run full integration test suite on testnet | QA | Days |
| 7 | Publish new client artifacts to staging CDN | DevOps | Hours |
| 8 | Initiate timelock for mainnet VK update (7-day delay) | Multisig (3/5) | 7 days |
| 9 | Monitor for objections during timelock period | Community | 7 days |
| 10 | Execute VK update on mainnet after timelock | Multisig (3/5) | Minutes |
| 11 | Publish new client artifacts to production CDN | DevOps | Minutes |
| 12 | Deprecate old circuit artifacts after grace period | DevOps | 30 days |

**Version naming convention:** `circuits/VERSION` contains the semver string. VK files include the version: `borrow_0.2.0_vk.hex`.

---

## 4. Off-chain Service Deployment

### 4.1 Relayer Service

#### Dockerfile

```dockerfile
# services/relayer/Dockerfile
FROM python:3.11-slim AS builder

WORKDIR /app
COPY pyproject.toml poetry.lock ./
RUN pip install poetry && poetry config virtualenvs.in-project true && poetry install --no-dev --no-interaction

COPY src/ ./src/

FROM python:3.11-slim AS runtime

RUN addgroup --gid 1001 relayer && adduser --disabled-password --uid 1001 --gid 1001 relayer
WORKDIR /app

COPY --from=builder /app/.venv ./.venv
COPY --from=builder /app/src ./src

USER relayer
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://localhost:3001/health')" || exit 1

ENV PATH="/app/.venv/bin:$PATH"
CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "3001"]
```

#### Configuration (`services/relayer/config.yaml`)

```yaml
# Relayer service configuration
server:
  port: 3001
  host: "0.0.0.0"
  cors:
    origins: ["https://app.privacy-defi.example.com"]
  tls:
    enabled: true
    cert: /etc/ssl/relayer/tls.crt
    key: /etc/ssl/relayer/tls.key

network:
  rpcUrl: "${MONAD_RPC_URL}"
  rpcUrlFallback: "${MONAD_RPC_URL_FALLBACK}"
  chainId: ${MONAD_CHAIN_ID}
  confirmations: 1
  txTimeoutMs: 60000

contracts:
  privacyVault: "${PRIVACY_VAULT_ADDRESS}"
  relayerContract: "${RELAYER_CONTRACT_ADDRESS}"
  zkVerifier: "${ZK_VERIFIER_ADDRESS}"

wallet:
  # Private key loaded from secrets backend, not from config file
  secretsBackend: "${SECRETS_BACKEND}"
  minBalanceWei: "1000000000000000000"  # 1 ETH
  maxPendingTxs: 20

fees:
  multiplier: 1.1
  minFeeUsd: 0.50
  gasPriceStrategy: "eip1559"
  maxPriorityFeeGwei: 2
  maxFeeGwei: 100

rateLimit:
  windowMs: 60000
  maxRequestsPerWindow: 10
  keyBy: "ip"

queue:
  redis:
    host: "${REDIS_HOST}"
    port: 6379
    password: "${REDIS_PASSWORD}"
    db: 0
  jobRetries: 3
  jobRetryDelayMs: 5000

logging:
  level: "info"
  format: "json"
  # CRITICAL: Do not log proof data, public inputs, or IP addresses
  redactFields: ["proof", "publicInputs", "ip", "x-forwarded-for"]

metrics:
  enabled: true
  port: 9101
  path: "/metrics"
```

#### Health Check Endpoint Response

```json
{
  "status": "healthy",
  "version": "0.1.0",
  "uptime": 864000,
  "wallet": {
    "address": "0x...",
    "balanceEth": "10.5",
    "pendingTxs": 3
  },
  "rpc": {
    "connected": true,
    "latestBlock": 12345678,
    "chainId": 10143
  },
  "queue": {
    "waiting": 2,
    "active": 1,
    "completed": 15432,
    "failed": 12
  }
}
```

### 4.2 Indexer Service

#### Dockerfile

```dockerfile
# services/indexer/Dockerfile
FROM python:3.11-slim AS builder

WORKDIR /app
COPY pyproject.toml poetry.lock ./
RUN pip install poetry && poetry config virtualenvs.in-project true && poetry install --no-dev --no-interaction

COPY src/ ./src/
COPY alembic/ ./alembic/
COPY alembic.ini ./

FROM python:3.11-slim AS runtime

RUN addgroup --gid 1002 indexer && adduser --disabled-password --uid 1002 --gid 1002 indexer
WORKDIR /app

COPY --from=builder /app/.venv ./.venv
COPY --from=builder /app/src ./src
COPY --from=builder /app/alembic ./alembic
COPY --from=builder /app/alembic.ini ./

USER indexer
EXPOSE 3002

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://localhost:3002/health')" || exit 1

ENV PATH="/app/.venv/bin:$PATH"
CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "3002"]
```

#### PostgreSQL Schema

```sql
-- services/indexer/prisma/migrations/001_initial/migration.sql

-- Merkle tree leaves
CREATE TABLE merkle_leaves (
    id              BIGSERIAL PRIMARY KEY,
    leaf_index      BIGINT NOT NULL UNIQUE,
    commitment      BYTEA NOT NULL,
    block_number    BIGINT NOT NULL,
    tx_hash         BYTEA NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_merkle_leaves_commitment ON merkle_leaves (commitment);
CREATE INDEX idx_merkle_leaves_block ON merkle_leaves (block_number);

-- Nullifiers
CREATE TABLE nullifiers (
    id              BIGSERIAL PRIMARY KEY,
    nullifier       BYTEA NOT NULL UNIQUE,
    block_number    BIGINT NOT NULL,
    tx_hash         BYTEA NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_nullifiers_block ON nullifiers (block_number);

-- Merkle roots history
CREATE TABLE merkle_roots (
    id              BIGSERIAL PRIMARY KEY,
    root            BYTEA NOT NULL,
    leaf_count      BIGINT NOT NULL,
    block_number    BIGINT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_merkle_roots_root ON merkle_roots (root);

-- Protocol events (public metadata)
CREATE TABLE protocol_events (
    id              BIGSERIAL PRIMARY KEY,
    event_type      VARCHAR(20) NOT NULL, -- deposit, borrow, repay, withdraw, liquidate
    commitment      BYTEA,
    nullifier       BYTEA,
    amount          NUMERIC(78, 0),
    asset           BYTEA,
    protocol_id     INTEGER,
    recipient       BYTEA,
    block_number    BIGINT NOT NULL,
    tx_hash         BYTEA NOT NULL,
    log_index       INTEGER NOT NULL,
    timestamp       TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_protocol_events_type ON protocol_events (event_type);
CREATE INDEX idx_protocol_events_block ON protocol_events (block_number);
CREATE INDEX idx_protocol_events_commitment ON protocol_events (commitment);
CREATE INDEX idx_protocol_events_nullifier ON protocol_events (nullifier);

-- Indexer sync state
CREATE TABLE sync_state (
    id                      INTEGER PRIMARY KEY DEFAULT 1,
    last_processed_block    BIGINT NOT NULL DEFAULT 0,
    last_processed_tx_hash  BYTEA,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT single_row CHECK (id = 1)
);
INSERT INTO sync_state (last_processed_block) VALUES (0);

-- Encrypted position data (for liquidation bot)
CREATE TABLE encrypted_positions (
    id              BIGSERIAL PRIMARY KEY,
    commitment      BYTEA NOT NULL,
    encrypted_data  BYTEA NOT NULL,
    block_number    BIGINT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_encrypted_positions_commitment ON encrypted_positions (commitment);
```

#### Initial Sync and Backfill

```bash
#!/bin/bash
# scripts/indexer-init.sh
set -euo pipefail

echo "=== Initializing Indexer ==="

# 1. Create the database
PGPASSWORD=$INDEXER_DB_PASSWORD psql \
  -h $INDEXER_DB_HOST \
  -U $INDEXER_DB_USER \
  -c "CREATE DATABASE privacy_indexer;" || true

# 2. Run migrations
cd services/indexer
alembic upgrade head
echo "Migrations applied."

# 3. Set the start block (the block where PrivacyVault was deployed)
DEPLOY_BLOCK=$(jq -r '.blockNumber' ../../deployments/privacyvault.json)
PGPASSWORD=$INDEXER_DB_PASSWORD psql \
  -h $INDEXER_DB_HOST \
  -U $INDEXER_DB_USER \
  -d privacy_indexer \
  -c "UPDATE sync_state SET last_processed_block = $DEPLOY_BLOCK WHERE id = 1;"
echo "Start block set to: $DEPLOY_BLOCK"

# 4. Start the indexer for initial sync (backfill mode)
echo "Starting backfill from block $DEPLOY_BLOCK..."
INDEXER_BACKFILL=true python3 -m src.main
```

### 4.3 Liquidation Bot

#### Dockerfile

```dockerfile
# services/liquidation-bot/Dockerfile
FROM python:3.11-slim AS builder

WORKDIR /app
COPY pyproject.toml poetry.lock ./
RUN pip install poetry && poetry config virtualenvs.in-project true && poetry install --no-dev --no-interaction

COPY src/ ./src/

FROM python:3.11-slim AS runtime

RUN addgroup --gid 1003 liquidator && adduser --disabled-password --uid 1003 --gid 1003 liquidator
WORKDIR /app

COPY --from=builder /app/.venv ./.venv
COPY --from=builder /app/src ./src

# Include Noir WASM bindings for proof generation
COPY --from=builder /app/.venv/lib/python3.11/site-packages/noir_bindings ./noir-bindings

USER liquidator
EXPOSE 9103

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://localhost:9103/health')" || exit 1

ENV PATH="/app/.venv/bin:$PATH"
CMD ["python3", "-m", "src.main"]
```

#### Key Management

The liquidation bot holds the most sensitive key in the system (the liquidation decryption key). Production key management:

```yaml
# services/liquidation-bot/config.yaml
keyManagement:
  # In production, use threshold decryption (3-of-5 key shares)
  mode: "threshold"  # Options: "single", "threshold", "hsm"

  # Single mode (dev/testnet only)
  single:
    privateKeyEnv: "LIQUIDATION_KEY_PRIVATE"

  # Threshold mode (production)
  threshold:
    totalShares: 5
    threshold: 3
    shareProviders:
      - type: "vault"
        path: "secret/data/liquidation/share-1"
      - type: "vault"
        path: "secret/data/liquidation/share-2"
      - type: "aws-kms"
        keyId: "arn:aws:kms:us-east-1:123456:key/abc-123"
      - type: "aws-kms"
        keyId: "arn:aws:kms:eu-west-1:123456:key/def-456"
      - type: "gcp-kms"
        keyName: "projects/privacy-defi/locations/global/keyRings/liquidation/cryptoKeys/share-5"

  # HSM mode (highest security)
  hsm:
    provider: "yubihsm"
    connector: "http://localhost:12345"
    authKeyId: 1
```

### 4.4 Docker Compose for Local Development

```yaml
# docker-compose.yml
version: "3.9"

services:
  # ---- Infrastructure ----
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: privacy_indexer
      POSTGRES_USER: indexer
      POSTGRES_PASSWORD: localdev
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U indexer -d privacy_indexer"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7.2-alpine
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  # ---- Local Monad Fork (Anvil) ----
  anvil:
    image: ghcr.io/foundry-rs/foundry:latest
    entrypoint: ["anvil"]
    command:
      - "--fork-url=${MONAD_RPC_URL_TESTNET}"
      - "--chain-id=31337"
      - "--block-time=1"
      - "--host=0.0.0.0"
      - "--port=8545"
    ports:
      - "8545:8545"

  # ---- Application Services ----
  relayer:
    build:
      context: ./services/relayer
      dockerfile: Dockerfile
    ports:
      - "3001:3001"
      - "9101:9101"
    depends_on:
      redis:
        condition: service_healthy
      anvil:
        condition: service_started
    environment:
      MONAD_RPC_URL: "http://anvil:8545"
      MONAD_CHAIN_ID: "31337"
      PRIVACY_VAULT_ADDRESS: "${PRIVACY_VAULT_ADDRESS}"
      RELAYER_CONTRACT_ADDRESS: "${RELAYER_CONTRACT_ADDRESS}"
      ZK_VERIFIER_ADDRESS: "${ZK_VERIFIER_ADDRESS}"
      RELAYER_PRIVATE_KEY: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
      REDIS_HOST: "redis"
      REDIS_PASSWORD: ""
      SECRETS_BACKEND: "env"
    restart: unless-stopped

  indexer:
    build:
      context: ./services/indexer
      dockerfile: Dockerfile
    ports:
      - "3002:3002"
      - "9102:9102"
    depends_on:
      postgres:
        condition: service_healthy
      anvil:
        condition: service_started
    environment:
      MONAD_RPC_URL: "http://anvil:8545"
      INDEXER_DATABASE_URL: "postgresql://indexer:localdev@postgres:5432/privacy_indexer"
      PRIVACY_VAULT_ADDRESS: "${PRIVACY_VAULT_ADDRESS}"
      POSITION_MANAGER_ADDRESS: "${POSITION_MANAGER_ADDRESS}"
      INDEXER_START_BLOCK: "0"
    restart: unless-stopped

  liquidation-bot:
    build:
      context: ./services/liquidation-bot
      dockerfile: Dockerfile
    ports:
      - "9103:9103"
    depends_on:
      anvil:
        condition: service_started
    environment:
      MONAD_RPC_URL: "http://anvil:8545"
      PRIVACY_VAULT_ADDRESS: "${PRIVACY_VAULT_ADDRESS}"
      POSITION_MANAGER_ADDRESS: "${POSITION_MANAGER_ADDRESS}"
      LIQUIDATION_BOT_PRIVATE_KEY: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"
      LIQUIDATION_KEY_PRIVATE: "0x_DEV_LIQUIDATION_KEY"
      SECRETS_BACKEND: "env"
    restart: unless-stopped

  # ---- Monitoring (local) ----
  prometheus:
    image: prom/prometheus:v2.50.0
    ports:
      - "9090:9090"
    volumes:
      - ./monitoring/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml
    command:
      - "--config.file=/etc/prometheus/prometheus.yml"
      - "--storage.tsdb.retention.time=7d"

  grafana:
    image: grafana/grafana:10.3.1
    ports:
      - "3000:3000"
    environment:
      GF_SECURITY_ADMIN_PASSWORD: "localdev"
    volumes:
      - ./monitoring/grafana/provisioning:/etc/grafana/provisioning
      - ./monitoring/grafana/dashboards:/var/lib/grafana/dashboards

volumes:
  pgdata:
```

### 4.5 Kubernetes Production Reference Architecture

```yaml
# k8s/namespace.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: privacy-defi
  labels:
    app.kubernetes.io/part-of: privacy-defi
```

```yaml
# k8s/relayer/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: relayer
  namespace: privacy-defi
  labels:
    app: relayer
spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  selector:
    matchLabels:
      app: relayer
  template:
    metadata:
      labels:
        app: relayer
      annotations:
        prometheus.io/scrape: "true"
        prometheus.io/port: "9101"
        prometheus.io/path: "/metrics"
    spec:
      serviceAccountName: relayer-sa
      securityContext:
        runAsNonRoot: true
        runAsUser: 1001
        fsGroup: 1001
      containers:
        - name: relayer
          image: ghcr.io/privacy-defi/relayer:0.1.0
          ports:
            - containerPort: 3001
              name: http
            - containerPort: 9101
              name: metrics
          env:
            - name: MONAD_RPC_URL
              valueFrom:
                configMapKeyRef:
                  name: network-config
                  key: rpc-url
            - name: RELAYER_PRIVATE_KEY
              valueFrom:
                secretKeyRef:
                  name: relayer-secrets
                  key: private-key
            - name: REDIS_HOST
              value: "redis-master.privacy-defi.svc.cluster.local"
            - name: REDIS_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: redis-secrets
                  key: password
          resources:
            requests:
              cpu: "500m"
              memory: "1Gi"
            limits:
              cpu: "2000m"
              memory: "4Gi"
          livenessProbe:
            httpGet:
              path: /health
              port: 3001
            initialDelaySeconds: 10
            periodSeconds: 30
            timeoutSeconds: 5
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /health
              port: 3001
            initialDelaySeconds: 5
            periodSeconds: 10
            timeoutSeconds: 3
            failureThreshold: 2
---
apiVersion: v1
kind: Service
metadata:
  name: relayer
  namespace: privacy-defi
spec:
  selector:
    app: relayer
  ports:
    - name: http
      port: 443
      targetPort: 3001
    - name: metrics
      port: 9101
      targetPort: 9101
  type: ClusterIP
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: relayer-ingress
  namespace: privacy-defi
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
    nginx.ingress.kubernetes.io/rate-limit: "10"
    nginx.ingress.kubernetes.io/rate-limit-window: "1m"
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
spec:
  tls:
    - hosts:
        - relayer.privacy-defi.example.com
      secretName: relayer-tls
  rules:
    - host: relayer.privacy-defi.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: relayer
                port:
                  number: 443
```

```yaml
# k8s/indexer/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: indexer
  namespace: privacy-defi
  labels:
    app: indexer
spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  selector:
    matchLabels:
      app: indexer
  template:
    metadata:
      labels:
        app: indexer
      annotations:
        prometheus.io/scrape: "true"
        prometheus.io/port: "9102"
    spec:
      serviceAccountName: indexer-sa
      securityContext:
        runAsNonRoot: true
        runAsUser: 1002
        fsGroup: 1002
      containers:
        - name: indexer
          image: ghcr.io/privacy-defi/indexer:0.1.0
          ports:
            - containerPort: 3002
              name: graphql
            - containerPort: 9102
              name: metrics
          env:
            - name: MONAD_RPC_URL
              valueFrom:
                configMapKeyRef:
                  name: network-config
                  key: rpc-url
            - name: INDEXER_DATABASE_URL
              valueFrom:
                secretKeyRef:
                  name: indexer-secrets
                  key: database-url
          resources:
            requests:
              cpu: "1000m"
              memory: "2Gi"
            limits:
              cpu: "4000m"
              memory: "8Gi"
          livenessProbe:
            httpGet:
              path: /health
              port: 3002
            initialDelaySeconds: 30
            periodSeconds: 30
          readinessProbe:
            httpGet:
              path: /health
              port: 3002
            initialDelaySeconds: 15
            periodSeconds: 10
```

```yaml
# k8s/liquidation-bot/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: liquidation-bot
  namespace: privacy-defi
  labels:
    app: liquidation-bot
spec:
  # IMPORTANT: Only 1 replica to avoid duplicate liquidation attempts
  replicas: 1
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app: liquidation-bot
  template:
    metadata:
      labels:
        app: liquidation-bot
      annotations:
        prometheus.io/scrape: "true"
        prometheus.io/port: "9103"
    spec:
      serviceAccountName: liquidation-bot-sa
      securityContext:
        runAsNonRoot: true
        runAsUser: 1003
      containers:
        - name: liquidation-bot
          image: ghcr.io/privacy-defi/liquidation-bot:0.1.0
          ports:
            - containerPort: 9103
              name: metrics
          env:
            - name: MONAD_RPC_URL
              valueFrom:
                configMapKeyRef:
                  name: network-config
                  key: rpc-url
            - name: LIQUIDATION_BOT_PRIVATE_KEY
              valueFrom:
                secretKeyRef:
                  name: liquidation-secrets
                  key: bot-private-key
            - name: LIQUIDATION_KEY_PRIVATE
              valueFrom:
                secretKeyRef:
                  name: liquidation-secrets
                  key: liquidation-decryption-key
          resources:
            requests:
              cpu: "2000m"
              memory: "4Gi"
            limits:
              cpu: "4000m"
              memory: "8Gi"
```

---

## 5. Monitoring & Alerting

### 5.1 Prometheus Metrics by Service

#### Relayer Metrics (port 9101)

| Metric | Type | Description |
|---|---|---|
| `relayer_requests_total{operation,status}` | Counter | Total relay requests by operation type and HTTP status |
| `relayer_proof_verification_duration_seconds` | Histogram | Time spent on local proof pre-verification |
| `relayer_tx_submission_duration_seconds` | Histogram | Time from request to on-chain tx confirmation |
| `relayer_tx_gas_used` | Histogram | Gas consumed per relayed transaction |
| `relayer_wallet_balance_wei` | Gauge | Current relayer wallet balance |
| `relayer_pending_txs` | Gauge | Number of pending (unconfirmed) transactions |
| `relayer_nonce_current` | Gauge | Current nonce of the relayer wallet |
| `relayer_fee_collected_wei_total{token}` | Counter | Total fees collected by token |
| `relayer_queue_depth` | Gauge | Number of jobs waiting in Redis queue |
| `relayer_rpc_request_duration_seconds{method}` | Histogram | Latency of Monad RPC calls |
| `relayer_rpc_errors_total{method}` | Counter | Failed RPC calls |

#### Indexer Metrics (port 9102)

| Metric | Type | Description |
|---|---|---|
| `indexer_last_processed_block` | Gauge | Most recent block processed |
| `indexer_chain_head_block` | Gauge | Current chain head block number |
| `indexer_blocks_behind` | Gauge | `chain_head - last_processed` (lag indicator) |
| `indexer_events_processed_total{type}` | Counter | Events processed by type (deposit, borrow, etc.) |
| `indexer_merkle_tree_leaves` | Gauge | Total leaves in the Merkle tree |
| `indexer_merkle_tree_utilization` | Gauge | `leaves / MAX_LEAVES` (0.0 to 1.0) |
| `indexer_nullifiers_total` | Gauge | Total used nullifiers |
| `indexer_graphql_request_duration_seconds{query}` | Histogram | GraphQL query latency |
| `indexer_db_query_duration_seconds{operation}` | Histogram | PostgreSQL query latency |
| `indexer_reorg_detected_total` | Counter | Chain reorganizations detected |

#### Liquidation Bot Metrics (port 9103)

| Metric | Type | Description |
|---|---|---|
| `liquidation_positions_monitored` | Gauge | Number of active positions being tracked |
| `liquidation_unhealthy_positions` | Gauge | Positions with HF < 1.0 |
| `liquidation_attempts_total{status}` | Counter | Liquidation attempts by outcome |
| `liquidation_proof_generation_duration_seconds` | Histogram | Time to generate liquidation proof |
| `liquidation_profit_usd_total` | Counter | Cumulative liquidation profit in USD |
| `liquidation_bot_balance_wei` | Gauge | Liquidation bot wallet balance |
| `liquidation_oracle_price{asset}` | Gauge | Latest oracle price per asset |
| `liquidation_health_factor_min` | Gauge | Lowest health factor across all positions |

### 5.2 Prometheus Configuration

```yaml
# monitoring/prometheus/prometheus.yml
global:
  scrape_interval: 15s
  evaluation_interval: 15s
  external_labels:
    cluster: "privacy-defi-prod"
    environment: "mainnet"

rule_files:
  - "/etc/prometheus/rules/*.yml"

alerting:
  alertmanagers:
    - static_configs:
        - targets:
            - "alertmanager:9093"

scrape_configs:
  - job_name: "relayer"
    static_configs:
      - targets: ["relayer:9101"]
    metrics_path: /metrics
    scrape_interval: 10s

  - job_name: "indexer"
    static_configs:
      - targets: ["indexer:9102"]
    metrics_path: /metrics
    scrape_interval: 10s

  - job_name: "liquidation-bot"
    static_configs:
      - targets: ["liquidation-bot:9103"]
    metrics_path: /metrics
    scrape_interval: 5s

  - job_name: "postgres"
    static_configs:
      - targets: ["postgres-exporter:9187"]

  - job_name: "redis"
    static_configs:
      - targets: ["redis-exporter:9121"]

  # On-chain monitoring via custom exporter
  - job_name: "onchain-monitor"
    static_configs:
      - targets: ["onchain-exporter:9104"]
    scrape_interval: 30s
```

### 5.3 Alert Rules (Mapped to Threat Model Severity)

```yaml
# monitoring/prometheus/rules/privacy-defi-alerts.yml
groups:
  # ================================================================
  # P0 ALERTS - CRITICAL (Page immediately, 24/7)
  # Response time: < 15 minutes
  # ================================================================
  - name: p0_critical
    rules:
      - alert: ContractPaused
        expr: onchain_contract_paused{contract="PrivacyVault"} == 1
        for: 0s
        labels:
          severity: p0
          team: security
        annotations:
          summary: "PrivacyVault contract has been paused"
          description: >
            The PrivacyVault contract is paused. This may indicate an active
            incident or emergency response. Investigate immediately.
            Threat ref: T-SC-01 through T-SC-06.
          runbook: "docs/DEPLOYMENT_RUNBOOK.md#7-disaster-recovery"

      - alert: VerificationKeyChanged
        expr: increase(onchain_vk_update_total[5m]) > 0
        for: 0s
        labels:
          severity: p0
          team: security
        annotations:
          summary: "ZKVerifier verification key was updated"
          description: >
            A verification key was changed on the ZKVerifier contract.
            If this was not planned, it may indicate admin key compromise.
            Threat ref: T-SC-03.

      - alert: LargeWithdrawal
        expr: onchain_operation_amount_usd{type="withdraw"} > 100000
        for: 0s
        labels:
          severity: p0
          team: security
        annotations:
          summary: "Large withdrawal detected (> $100K)"
          description: >
            A single withdrawal exceeding $100,000 was detected.
            Verify this is not an exploit. Threat ref: T-ZK-01.

      - alert: TVLDropSudden
        expr: (onchain_tvl_usd - onchain_tvl_usd offset 5m) / onchain_tvl_usd offset 5m < -0.1
        for: 0s
        labels:
          severity: p0
          team: security
        annotations:
          summary: "TVL dropped more than 10% in 5 minutes"
          description: >
            Sudden TVL decrease may indicate an active exploit or mass withdrawal.

      - alert: AdminFunctionCalled
        expr: increase(onchain_admin_calls_total[5m]) > 0
        for: 0s
        labels:
          severity: p0
          team: security
        annotations:
          summary: "Admin function called on a core contract"
          description: >
            An admin function was invoked. Verify against change management log.
            Threat ref: T-SC-02, T-SC-03.

  # ================================================================
  # P1 ALERTS - HIGH (Page during business hours, Slack 24/7)
  # Response time: < 1 hour
  # ================================================================
  - name: p1_high
    rules:
      - alert: OraclePriceDeviation
        expr: >
          abs(onchain_oracle_price{source="contract"} - onchain_oracle_price{source="chainlink"})
          / onchain_oracle_price{source="chainlink"} > 0.05
        for: 2m
        labels:
          severity: p1
          team: protocol
        annotations:
          summary: "Oracle price deviation > 5% from reference"
          description: >
            The on-chain oracle price diverges significantly from the
            Chainlink reference. Possible oracle manipulation.
            Threat ref: T-SC-06.

      - alert: NullifierSpikeAnomaly
        expr: increase(indexer_events_processed_total{type="nullify"}[5m]) > 50
        for: 1m
        labels:
          severity: p1
          team: security
        annotations:
          summary: "Abnormal spike in nullifier usage"
          description: >
            More than 50 nullifications in 5 minutes. May indicate
            automated exploit or unusual activity.

      - alert: RelayerBalanceLow
        expr: relayer_wallet_balance_wei < 500000000000000000
        for: 5m
        labels:
          severity: p1
          team: devops
        annotations:
          summary: "Relayer wallet balance below 0.5 ETH"
          description: >
            The relayer wallet is running low on gas funds.
            Replenish to avoid service interruption. Threat ref: T-OFF-02.

      - alert: NewAdapterRegistered
        expr: increase(onchain_adapter_registered_total[10m]) > 0
        for: 0s
        labels:
          severity: p1
          team: security
        annotations:
          summary: "New lending adapter registered"
          description: >
            A new adapter was registered with PrivacyVault.
            Verify this was an authorized change. Threat ref: T-SC-02.

      - alert: MerkleTreeUtilizationHigh
        expr: indexer_merkle_tree_utilization > 0.8
        for: 1h
        labels:
          severity: p1
          team: protocol
        annotations:
          summary: "Merkle tree utilization above 80%"
          description: >
            The Merkle tree is filling up. Plan migration to a new
            PositionManager. Threat ref: T-SC-04.

  # ================================================================
  # P2 ALERTS - MEDIUM (Slack notification, business hours response)
  # Response time: < 4 hours
  # ================================================================
  - name: p2_medium
    rules:
      - alert: RelayerDown
        expr: up{job="relayer"} == 0
        for: 5m
        labels:
          severity: p2
          team: devops
        annotations:
          summary: "Relayer service is down"
          description: >
            The relayer has been unreachable for 5 minutes.
            Users cannot submit gasless transactions. Threat ref: T-OFF-02.

      - alert: IndexerLag
        expr: indexer_blocks_behind > 10
        for: 5m
        labels:
          severity: p2
          team: devops
        annotations:
          summary: "Indexer is more than 10 blocks behind chain head"
          description: >
            The indexer is lagging. Clients may receive stale Merkle data.
            Threat ref: T-OFF-04.

      - alert: RelayerHighPendingTxs
        expr: relayer_pending_txs > 15
        for: 5m
        labels:
          severity: p2
          team: devops
        annotations:
          summary: "Relayer has >15 pending transactions"
          description: >
            Transaction queue is backing up. May indicate nonce issues
            or network congestion.

      - alert: LiquidationBotDown
        expr: up{job="liquidation-bot"} == 0
        for: 5m
        labels:
          severity: p2
          team: devops
        annotations:
          summary: "Liquidation bot is down"
          description: >
            Unhealthy positions may not be liquidated, risking
            protocol insolvency. Threat ref: T-OFF-05.

      - alert: PostgresConnectionPoolExhausted
        expr: pg_stat_activity_count > 90
        for: 5m
        labels:
          severity: p2
          team: devops
        annotations:
          summary: "PostgreSQL connection pool nearing exhaustion"

  # ================================================================
  # P3 ALERTS - LOW (Email/ticket, next business day)
  # Response time: < 24 hours
  # ================================================================
  - name: p3_low
    rules:
      - alert: RelayerHighLatency
        expr: histogram_quantile(0.95, relayer_tx_submission_duration_seconds_bucket) > 30
        for: 15m
        labels:
          severity: p3
          team: devops
        annotations:
          summary: "Relayer P95 tx latency exceeds 30 seconds"

      - alert: IndexerDiskSpaceHigh
        expr: (node_filesystem_size_bytes{mountpoint="/data"} - node_filesystem_free_bytes{mountpoint="/data"}) / node_filesystem_size_bytes{mountpoint="/data"} > 0.8
        for: 1h
        labels:
          severity: p3
          team: devops
        annotations:
          summary: "Indexer disk usage above 80%"

      - alert: LiquidationBotNoProfit
        expr: increase(liquidation_profit_usd_total[24h]) == 0 and liquidation_unhealthy_positions > 0
        for: 1h
        labels:
          severity: p3
          team: protocol
        annotations:
          summary: "Unhealthy positions exist but no liquidations in 24h"
```

### 5.4 Grafana Dashboard Definitions

#### Dashboard: System Overview

| Panel | Visualization | Query |
|---|---|---|
| TVL (Total Value Locked) | Single stat + sparkline | `onchain_tvl_usd` |
| Active Notes | Single stat | `indexer_merkle_tree_leaves - indexer_nullifiers_total` |
| Operations/Hour | Time series (stacked) | `increase(indexer_events_processed_total[1h])` grouped by `type` |
| Relayer Balance | Gauge (red/yellow/green) | `relayer_wallet_balance_wei / 1e18` |
| Indexer Lag | Single stat (red if >5) | `indexer_blocks_behind` |
| Liquidation Bot Health Factors | Heatmap | `liquidation_health_factor_min` |

#### Dashboard: Relayer Deep Dive

| Panel | Visualization | Query |
|---|---|---|
| Request Rate | Time series | `rate(relayer_requests_total[5m])` by status |
| Tx Submission Latency (P50/P95/P99) | Time series | `histogram_quantile(0.5/0.95/0.99, ...)` |
| Gas Used per Tx | Time series | `relayer_tx_gas_used` by operation |
| Pending Tx Queue | Time series | `relayer_pending_txs` |
| Fee Revenue | Time series | `increase(relayer_fee_collected_wei_total[1h])` |
| RPC Latency | Time series | `relayer_rpc_request_duration_seconds` |
| Error Rate | Time series | `rate(relayer_rpc_errors_total[5m])` |
| Wallet Balance Over Time | Time series | `relayer_wallet_balance_wei / 1e18` |

#### Dashboard: Indexer Deep Dive

| Panel | Visualization | Query |
|---|---|---|
| Block Processing Rate | Time series | `rate(indexer_last_processed_block[1m])` |
| Blocks Behind | Time series | `indexer_blocks_behind` |
| Merkle Tree Growth | Time series | `indexer_merkle_tree_leaves` |
| Tree Utilization | Gauge | `indexer_merkle_tree_utilization * 100` |
| Events by Type | Pie chart | `indexer_events_processed_total` |
| GraphQL Latency | Heatmap | `indexer_graphql_request_duration_seconds` |
| DB Query Latency | Heatmap | `indexer_db_query_duration_seconds` |
| Reorgs Detected | Time series | `increase(indexer_reorg_detected_total[1h])` |

#### Dashboard: On-Chain Monitor

| Panel | Visualization | Query |
|---|---|---|
| Contract Pause Status | Status light | `onchain_contract_paused` |
| Oracle Prices | Time series (multi) | `onchain_oracle_price` by asset |
| Oracle Deviation | Time series | `abs(contract_price - chainlink_price) / chainlink_price` |
| TVL by Protocol | Stacked bar | `onchain_tvl_by_protocol_usd` |
| Admin Actions Log | Table | `onchain_admin_calls_total` with labels |
| VK Update History | Table | `onchain_vk_update_total` |
| Deposit Volume (24h) | Single stat | `increase(onchain_deposit_volume_usd[24h])` |
| Borrow Volume (24h) | Single stat | `increase(onchain_borrow_volume_usd[24h])` |

### 5.5 On-Chain Monitoring Exporter

A custom exporter polls on-chain state and exposes it as Prometheus metrics.

```python
# monitoring/onchain-exporter/src/main.py
# Pseudocode for the on-chain Prometheus exporter

from web3 import Web3
from prometheus_client import Gauge, Counter, CollectorRegistry, start_http_server

register = CollectorRegistry()

# Gauges
tvl_usd = Gauge('onchain_tvl_usd', 'Total value locked in USD', registry=register)
contract_paused = Gauge('onchain_contract_paused', 'Whether contract is paused', ['contract'], registry=register)
oracle_price = Gauge('onchain_oracle_price', 'Oracle price', ['asset', 'source'], registry=register)
tree_utilization = Gauge('onchain_tree_utilization', 'Merkle tree utilization', registry=register)

# Counters
admin_calls = Counter('onchain_admin_calls_total', 'Admin function calls', ['function'], registry=register)
vk_updates = Counter('onchain_vk_update_total', 'VK updates', ['circuit_id'], registry=register)

# Poll loop runs every 30 seconds
async def poll():
    w3 = Web3(Web3.HTTPProvider(RPC_URL))
    vault_contract = w3.eth.contract(address=VAULT_ADDRESS, abi=vault_abi)

    # 1. Check pause status
    is_paused = vault_contract.functions.paused().call()
    contract_paused.labels(contract='PrivacyVault').set(1 if is_paused else 0)

    # 2. Read oracle prices from adapters
    adapter_contract = w3.eth.contract(address=ADAPTER_ADDRESS, abi=adapter_abi)
    for asset in TRACKED_ASSETS:
        price = adapter_contract.functions.getOraclePrice(asset).call()
        oracle_price.labels(asset=asset, source='contract').set(price / 1e18)

    # 3. Read Merkle tree utilization
    pm_contract = w3.eth.contract(address=PM_ADDRESS, abi=pm_abi)
    next_leaf = pm_contract.functions.getLeafIndex().call()
    tree_utilization.set(next_leaf / 1048576)

    # 4. Watch for admin events (via event logs)
    # ... event subscription logic ...
```

### 5.6 PagerDuty / OpsGenie Integration

```yaml
# monitoring/alertmanager/alertmanager.yml
global:
  resolve_timeout: 5m

route:
  receiver: "default"
  group_by: ["alertname", "severity"]
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h
  routes:
    - match:
        severity: p0
      receiver: "pagerduty-p0"
      repeat_interval: 15m
      continue: true
    - match:
        severity: p0
      receiver: "slack-critical"
      continue: true
    - match:
        severity: p1
      receiver: "pagerduty-p1"
      repeat_interval: 1h
      continue: true
    - match:
        severity: p1
      receiver: "slack-alerts"
    - match:
        severity: p2
      receiver: "slack-alerts"
      repeat_interval: 4h
    - match:
        severity: p3
      receiver: "slack-low"
      repeat_interval: 24h

receivers:
  - name: "default"
    slack_configs:
      - api_url: "${SLACK_WEBHOOK_URL}"
        channel: "#privacy-defi-alerts"

  - name: "pagerduty-p0"
    pagerduty_configs:
      - service_key: "${PAGERDUTY_P0_KEY}"
        severity: critical
        description: '{{ .CommonAnnotations.summary }}'
        details:
          description: '{{ .CommonAnnotations.description }}'
          runbook: '{{ .CommonAnnotations.runbook }}'

  - name: "pagerduty-p1"
    pagerduty_configs:
      - service_key: "${PAGERDUTY_P1_KEY}"
        severity: error

  - name: "slack-critical"
    slack_configs:
      - api_url: "${SLACK_WEBHOOK_URL}"
        channel: "#privacy-defi-war-room"
        title: '{{ .CommonAnnotations.summary }}'
        text: '{{ .CommonAnnotations.description }}'
        color: "danger"

  - name: "slack-alerts"
    slack_configs:
      - api_url: "${SLACK_WEBHOOK_URL}"
        channel: "#privacy-defi-alerts"
        color: "warning"

  - name: "slack-low"
    slack_configs:
      - api_url: "${SLACK_WEBHOOK_URL}"
        channel: "#privacy-defi-ops"
        color: "#439FE0"

inhibit_rules:
  - source_match:
      severity: "p0"
    target_match:
      severity: "p2"
    equal: ["alertname"]
```

---

## 6. Upgrade Procedures

### 6.1 Smart Contract Upgrades

The system does **not** use proxy patterns (UUPS/Transparent Proxy) by default to minimize attack surface. Upgrades require redeployment and migration.

#### 6.1.1 Upgrade Decision Matrix

| Component | Upgrade Method | Risk Level | Requires Migration? |
|---|---|---|---|
| ZKVerifier | Deploy new contract, update VK | Medium | No (stateless) |
| PositionManager | Deploy new, migrate Merkle root | High | Yes |
| PrivacyVault | Deploy new, migrate adapters + config | High | Yes |
| Relayer.sol | Deploy new, re-authorize relayers | Low | No |
| LendingAdapters | Deploy new, re-register with vault | Medium | No |

#### 6.1.2 ZKVerifier Upgrade (VK-Only Change)

This is the most common upgrade: new circuit logic with new verification keys but the same ZKVerifier contract.

```bash
# 1. Generate new VKs (see Section 3)
./scripts/compile-circuits.sh
./scripts/generate-vks.sh

# 2. Initiate timelock (7-day delay for mainnet)
# This assumes a Timelock contract wraps admin calls
cast send $TIMELOCK_ADDRESS \
  "schedule(address,uint256,bytes,bytes32,bytes32,uint256)" \
  $ZK_VERIFIER_ADDRESS \
  0 \
  $(cast calldata "setVerificationKey(uint256,bytes)" 1 "0x$(cat artifacts/vks/borrow_vk.hex)") \
  "0x0000000000000000000000000000000000000000000000000000000000000000" \
  "0x$(date +%s | sha256sum | cut -c1-64)" \
  604800 \
  --rpc-url $MONAD_RPC_URL \
  --private-key $MULTISIG_PROPOSER_KEY

# 3. After 7-day timelock expires, execute
cast send $TIMELOCK_ADDRESS \
  "execute(address,uint256,bytes,bytes32,bytes32)" \
  $ZK_VERIFIER_ADDRESS \
  0 \
  $(cast calldata "setVerificationKey(uint256,bytes)" 1 "0x$(cat artifacts/vks/borrow_vk.hex)") \
  "0x0000000000000000000000000000000000000000000000000000000000000000" \
  "0x_SALT_FROM_STEP_2" \
  --rpc-url $MONAD_RPC_URL \
  --private-key $MULTISIG_EXECUTOR_KEY

# 4. Update client artifacts on CDN
./scripts/publish-circuit-artifacts.sh
```

#### 6.1.3 Full Contract Redeployment and Migration

When the PrivacyVault or PositionManager contract code changes:

```bash
#!/bin/bash
# scripts/migrate-contracts.sh
set -euo pipefail

echo "=== Contract Migration Procedure ==="
echo "WARNING: This pauses the protocol. Coordinate with team."

# Phase 1: Pause the old system
echo "--- Phase 1: Pause ---"
cast send $OLD_PRIVACY_VAULT_ADDRESS \
  "pause()" \
  --rpc-url $MONAD_RPC_URL \
  --private-key $ADMIN_KEY

echo "Old vault paused. Verifying..."
IS_PAUSED=$(cast call $OLD_PRIVACY_VAULT_ADDRESS "paused()(bool)" --rpc-url $MONAD_RPC_URL)
echo "Paused: $IS_PAUSED"

# Phase 2: Snapshot state
echo "--- Phase 2: Snapshot State ---"
OLD_ROOT=$(cast call $OLD_POSITION_MANAGER_ADDRESS "getRoot()(bytes32)" --rpc-url $MONAD_RPC_URL)
OLD_NEXT_LEAF=$(cast call $OLD_POSITION_MANAGER_ADDRESS "getLeafIndex()(uint256)" --rpc-url $MONAD_RPC_URL)
echo "Current root: $OLD_ROOT"
echo "Current leaf index: $OLD_NEXT_LEAF"

# Phase 3: Deploy new contracts
echo "--- Phase 3: Deploy New Contracts ---"
# Follow Section 2.2 deployment steps for new contracts
# The new PositionManager must be initialized with the migrated Merkle tree state

# Phase 4: Migrate Merkle tree state
echo "--- Phase 4: Migrate State ---"
# The migration script reads all LeafInserted events from the old contract
# and replays them into the new PositionManager
python3 scripts/migrate_merkle_tree.py \
  --old-pm $OLD_POSITION_MANAGER_ADDRESS \
  --new-pm $NEW_POSITION_MANAGER_ADDRESS \
  --rpc $MONAD_RPC_URL

# Phase 5: Verify migration
echo "--- Phase 5: Verify ---"
NEW_ROOT=$(cast call $NEW_POSITION_MANAGER_ADDRESS "getRoot()(bytes32)" --rpc-url $MONAD_RPC_URL)
echo "Old root: $OLD_ROOT"
echo "New root: $NEW_ROOT"
[ "$OLD_ROOT" = "$NEW_ROOT" ] && echo "ROOTS MATCH" || echo "ROOT MISMATCH - ABORT!"

# Phase 6: Configure new vault
echo "--- Phase 6: Configure ---"
# Re-register adapters, set denominations, set VKs, authorize relayers
# (Follow Section 2.4 post-deployment configuration)

# Phase 7: Update off-chain services
echo "--- Phase 7: Update Services ---"
echo "Update PRIVACY_VAULT_ADDRESS and POSITION_MANAGER_ADDRESS in all services"
echo "Restart relayer, indexer, and liquidation bot with new addresses"

# Phase 8: Unpause
echo "--- Phase 8: Unpause ---"
echo "After thorough verification, unpause the new vault"
# cast send $NEW_PRIVACY_VAULT_ADDRESS "unpause()" ...
```

### 6.2 ZK Circuit Upgrades

See Section 3.6 for the full versioning strategy. Key points:

1. **Backward compatibility window:** After a VK update, old proofs generated against the previous VK will fail. Clients must update their circuit artifacts. Maintain a 30-day deprecation window where both old and new VKs are accepted (requires contract support for VK versioning).

2. **Emergency circuit fix:** If a circuit vulnerability is discovered (T-ZK-01), bypass the 7-day timelock via the emergency multisig (requires 4-of-5 signers instead of 3-of-5).

### 6.3 Off-chain Service Upgrades

#### Rolling Deployment (Relayer, Indexer)

```bash
# Kubernetes rolling deployment
# 1. Build and push new image
docker build -t ghcr.io/privacy-defi/relayer:0.2.0 services/relayer/
docker push ghcr.io/privacy-defi/relayer:0.2.0

# 2. Update deployment image (triggers rolling update)
kubectl set image deployment/relayer \
  relayer=ghcr.io/privacy-defi/relayer:0.2.0 \
  -n privacy-defi

# 3. Monitor rollout
kubectl rollout status deployment/relayer -n privacy-defi --timeout=300s

# 4. Verify new pods are healthy
kubectl get pods -n privacy-defi -l app=relayer
```

#### Blue-Green Deployment (for major version changes)

```bash
# 1. Deploy the new version as a separate deployment
kubectl apply -f k8s/relayer/deployment-v2.yaml  # app: relayer-v2

# 2. Wait for new pods to be healthy
kubectl rollout status deployment/relayer-v2 -n privacy-defi

# 3. Run smoke tests against the new deployment
curl -s https://relayer-v2.internal/health | jq .

# 4. Switch the Service selector to the new deployment
kubectl patch service relayer -n privacy-defi \
  -p '{"spec":{"selector":{"app":"relayer-v2"}}}'

# 5. Monitor for errors. If issues arise, switch back:
# kubectl patch service relayer -n privacy-defi \
#   -p '{"spec":{"selector":{"app":"relayer"}}}'

# 6. After verification period (1 hour), scale down old deployment
kubectl scale deployment/relayer --replicas=0 -n privacy-defi
```

### 6.4 Rollback Procedures

| Component | Rollback Method | Time to Rollback | Data Loss Risk |
|---|---|---|---|
| Relayer (off-chain) | `kubectl rollout undo deployment/relayer` | < 2 min | None |
| Indexer (off-chain) | `kubectl rollout undo deployment/indexer` | < 2 min | May need re-sync |
| Liquidation Bot | `kubectl rollout undo deployment/liquidation-bot` | < 2 min | None |
| ZK Circuits (VK) | Re-upload previous VK via timelock | 7 days (or emergency multisig) | None |
| Smart Contracts | Redeploy previous version + migrate state back | Hours | Possible if state diverged |
| Client Artifacts | Revert CDN to previous version | < 5 min | None |

**Relayer rollback:**

```bash
# Kubernetes rollback
kubectl rollout undo deployment/relayer -n privacy-defi

# Verify
kubectl rollout status deployment/relayer -n privacy-defi
kubectl get pods -n privacy-defi -l app=relayer
```

**Circuit VK rollback (emergency):**

```bash
# Use the emergency multisig (4-of-5) to bypass timelock
cast send $EMERGENCY_MULTISIG_ADDRESS \
  "executeEmergency(address,bytes)" \
  $ZK_VERIFIER_ADDRESS \
  $(cast calldata "setVerificationKey(uint256,bytes)" 1 "0x$(cat artifacts/vks/borrow_vk_PREVIOUS.hex)") \
  --rpc-url $MONAD_RPC_URL \
  --private-key $EMERGENCY_SIGNER_KEY

# Revert CDN artifacts
aws s3 cp s3://privacy-defi-circuits/v0.1.0/ s3://privacy-defi-circuits/latest/ --recursive
# Invalidate CloudFront cache
aws cloudfront create-invalidation --distribution-id $CDN_DIST_ID --paths "/*"
```

### 6.5 State Migration Scripts

```python
# scripts/migrate_merkle_tree.py
# Reads all LeafInserted events from old PositionManager
# and replays them into the new one

from web3 import Web3

async def migrate_merkle_tree(
    old_pm_address: str,
    new_pm_address: str,
    rpc_url: str,
    from_block: int,
) -> None:
    w3 = Web3(Web3.HTTPProvider(rpc_url))
    old_pm = w3.eth.contract(address=old_pm_address, abi=pm_abi)

    # 1. Fetch all LeafInserted events from old contract
    events = old_pm.events.LeafInserted.get_logs(fromBlock=from_block, toBlock="latest")

    print(f"Found {len(events)} leaf insertions to migrate")

    # 2. Verify sequential ordering
    for i, event in enumerate(events):
        expected_index = i
        actual_index = event["args"]["index"]
        if actual_index != expected_index:
            raise ValueError(f"Gap in leaf indices: expected {expected_index}, got {actual_index}")

    # 3. Insert into new PositionManager via batch migration function
    # The new PM must have a bulkInsert() admin function for migration
    BATCH_SIZE = 100
    for i in range(0, len(events), BATCH_SIZE):
        batch = events[i : i + BATCH_SIZE]
        commitments = [e["args"]["commitment"] for e in batch]

        print(f"Migrating leaves {i} to {i + len(batch) - 1}...")
        # new_pm.functions.bulkInsert(commitments).transact(...)

    # 4. Migrate nullifiers
    # Fetch all NullifierMarked events and replay
    nullifier_events = old_pm.events.NullifierMarked.get_logs(fromBlock=from_block, toBlock="latest")

    print(f"Found {len(nullifier_events)} nullifiers to migrate")
    # ... batch migrate nullifiers ...

    # 5. Verify roots match
    # old_root = old_pm.functions.getRoot().call()
    # new_root = new_pm.functions.getRoot().call()
    # assert old_root == new_root
```

---

## 7. Disaster Recovery

### 7.1 Backup Strategy

| Component | What to Back Up | Method | Frequency | Retention |
|---|---|---|---|---|
| **Merkle Tree State** | All leaf commitments + root history | Indexer DB backup | Every 6 hours | 90 days |
| **Nullifier Set** | All used nullifiers | Indexer DB backup | Every 6 hours | Permanent |
| **Indexer PostgreSQL** | Full database | `pg_dump` to S3 | Every 6 hours | 90 days |
| **Indexer PostgreSQL (WAL)** | Write-ahead logs | Continuous WAL archiving to S3 | Continuous | 30 days |
| **Relayer Nonce State** | Current nonce, pending tx queue | Redis RDB snapshot | Every 1 hour | 7 days |
| **Relayer Pending Txs** | Unconfirmed transactions | Redis AOF | Continuous | 7 days |
| **Contract Addresses** | `deployments/addresses.json` | Git repository | On change | Permanent |
| **Verification Keys** | All VK hex files + SHA256 hashes | Git repository + S3 | On change | Permanent |
| **Circuit Artifacts** | Compiled circuits for client | S3 + IPFS pin | On change | Permanent |
| **Configuration** | All YAML/TOML config files | Git repository | On change | Permanent |

**Automated backup script:**

```bash
#!/bin/bash
# scripts/backup.sh - Runs via cron every 6 hours
set -euo pipefail

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_BUCKET="s3://privacy-defi-backups"

echo "=== Running backup at $TIMESTAMP ==="

# 1. PostgreSQL full dump
echo "--- PostgreSQL backup ---"
PGPASSWORD=$INDEXER_DB_PASSWORD pg_dump \
  -h $INDEXER_DB_HOST \
  -U $INDEXER_DB_USER \
  -d privacy_indexer \
  -Fc \
  -f "/tmp/indexer_${TIMESTAMP}.dump"

aws s3 cp "/tmp/indexer_${TIMESTAMP}.dump" \
  "${BACKUP_BUCKET}/postgres/indexer_${TIMESTAMP}.dump" \
  --storage-class STANDARD_IA

rm "/tmp/indexer_${TIMESTAMP}.dump"
echo "PostgreSQL backup uploaded to S3"

# 2. Redis snapshot
echo "--- Redis backup ---"
redis-cli -h $REDIS_HOST -a $REDIS_PASSWORD BGSAVE
sleep 5
# Copy the RDB file from Redis container/host
aws s3 cp /var/lib/redis/dump.rdb \
  "${BACKUP_BUCKET}/redis/dump_${TIMESTAMP}.rdb" \
  --storage-class STANDARD_IA

echo "Redis backup uploaded to S3"

# 3. Prune old backups (retain 90 days for PG, 7 days for Redis)
echo "--- Pruning old backups ---"
CUTOFF_PG=$(date -d "90 days ago" +%Y%m%d 2>/dev/null || date -v-90d +%Y%m%d)
CUTOFF_REDIS=$(date -d "7 days ago" +%Y%m%d 2>/dev/null || date -v-7d +%Y%m%d)

# (S3 lifecycle policies handle most of this, but belt-and-suspenders)

echo "=== Backup complete ==="
```

### 7.2 Recovery from Indexer Corruption

If the Indexer database becomes corrupted or inconsistent, re-sync from the chain.

```bash
#!/bin/bash
# scripts/recover-indexer.sh
set -euo pipefail

echo "=== Indexer Recovery Procedure ==="

# Option A: Restore from backup
echo "--- Option A: Restore from latest backup ---"

# 1. Find latest backup
LATEST=$(aws s3 ls s3://privacy-defi-backups/postgres/ | sort | tail -1 | awk '{print $4}')
echo "Latest backup: $LATEST"

# 2. Download and restore
aws s3 cp "s3://privacy-defi-backups/postgres/$LATEST" /tmp/restore.dump

# 3. Drop and recreate database
PGPASSWORD=$INDEXER_DB_PASSWORD psql -h $INDEXER_DB_HOST -U $INDEXER_DB_USER \
  -c "DROP DATABASE IF EXISTS privacy_indexer;"
PGPASSWORD=$INDEXER_DB_PASSWORD psql -h $INDEXER_DB_HOST -U $INDEXER_DB_USER \
  -c "CREATE DATABASE privacy_indexer;"

# 4. Restore from dump
PGPASSWORD=$INDEXER_DB_PASSWORD pg_restore \
  -h $INDEXER_DB_HOST -U $INDEXER_DB_USER \
  -d privacy_indexer \
  --no-owner \
  /tmp/restore.dump

# 5. The indexer will automatically catch up from last_processed_block
echo "Restarting indexer to catch up from last processed block..."
kubectl rollout restart deployment/indexer -n privacy-defi

echo ""
echo "--- Option B: Full re-sync from chain (if backup is also corrupted) ---"
echo "WARNING: Full re-sync may take hours depending on chain history."

# 1. Wipe the database
# PGPASSWORD=$INDEXER_DB_PASSWORD psql ... -c "TRUNCATE merkle_leaves, nullifiers, merkle_roots, protocol_events;"
# PGPASSWORD=$INDEXER_DB_PASSWORD psql ... -c "UPDATE sync_state SET last_processed_block = <deploy_block>;"

# 2. Restart indexer with INDEXER_BACKFILL=true
# kubectl set env deployment/indexer INDEXER_BACKFILL=true -n privacy-defi

# 3. After backfill completes, disable backfill mode
# kubectl set env deployment/indexer INDEXER_BACKFILL=false -n privacy-defi

# Verify: compare on-chain root with indexer root
ON_CHAIN_ROOT=$(cast call $POSITION_MANAGER_ADDRESS "getRoot()(bytes32)" --rpc-url $MONAD_RPC_URL)
echo "On-chain root: $ON_CHAIN_ROOT"
echo "Compare with indexer's root via GraphQL: curl indexer:3002/health"
```

### 7.3 Recovery from Relayer Failure

#### Stuck Transactions (Nonce Gaps)

```bash
#!/bin/bash
# scripts/fix-relayer-nonce.sh
set -euo pipefail

echo "=== Relayer Nonce Recovery ==="

# 1. Get the on-chain nonce
ON_CHAIN_NONCE=$(cast nonce $RELAYER_ADDRESS --rpc-url $MONAD_RPC_URL)
echo "On-chain nonce: $ON_CHAIN_NONCE"

# 2. Get the pending nonce (includes mempool)
PENDING_NONCE=$(cast nonce $RELAYER_ADDRESS --rpc-url $MONAD_RPC_URL --pending)
echo "Pending nonce: $PENDING_NONCE"

# 3. If there is a gap, send a zero-value tx to fill it
if [ "$PENDING_NONCE" -gt "$ON_CHAIN_NONCE" ]; then
  echo "Gap detected. Filling nonces $ON_CHAIN_NONCE to $((PENDING_NONCE - 1))"

  for ((nonce=ON_CHAIN_NONCE; nonce<PENDING_NONCE; nonce++)); do
    echo "Sending zero-value tx with nonce $nonce (high gas to replace stuck tx)"
    cast send $RELAYER_ADDRESS \
      --value 0 \
      --nonce $nonce \
      --gas-price $(cast gas-price --rpc-url $MONAD_RPC_URL | awk '{print $1 * 2}') \
      --rpc-url $MONAD_RPC_URL \
      --private-key $RELAYER_PRIVATE_KEY
  done
fi

# 4. Clear the Redis queue (Celery task queue)
echo "Clearing Redis Celery task queue..."
redis-cli -h $REDIS_HOST -a $REDIS_PASSWORD DEL "celery"
redis-cli -h $REDIS_HOST -a $REDIS_PASSWORD DEL "celery-task-meta-*"
redis-cli -h $REDIS_HOST -a $REDIS_PASSWORD KEYS "celery-task-meta-*" | xargs redis-cli -h $REDIS_HOST -a $REDIS_PASSWORD DEL

# 5. Restart the relayer
echo "Restarting relayer..."
kubectl rollout restart deployment/relayer -n privacy-defi

echo "=== Nonce recovery complete ==="
```

#### Complete Relayer Replacement

```bash
# If the relayer wallet is compromised, deploy a new relayer

# 1. Generate a new relayer wallet
NEW_RELAYER_KEY=$(cast wallet new | grep 'Private key' | awk '{print $3}')
NEW_RELAYER_ADDR=$(cast wallet address $NEW_RELAYER_KEY)

# 2. Fund the new relayer wallet
cast send $NEW_RELAYER_ADDR \
  --value 5ether \
  --rpc-url $MONAD_RPC_URL \
  --private-key $TREASURY_KEY

# 3. Authorize the new relayer on-chain
cast send $RELAYER_CONTRACT_ADDRESS \
  "addRelayer(address)" $NEW_RELAYER_ADDR \
  --rpc-url $MONAD_RPC_URL --private-key $ADMIN_KEY

# 4. De-authorize the old relayer
cast send $RELAYER_CONTRACT_ADDRESS \
  "removeRelayer(address)" $OLD_RELAYER_ADDRESS \
  --rpc-url $MONAD_RPC_URL --private-key $ADMIN_KEY

# 5. Update the Kubernetes secret with the new key
kubectl create secret generic relayer-secrets \
  --from-literal=private-key=$NEW_RELAYER_KEY \
  -n privacy-defi --dry-run=client -o yaml | kubectl apply -f -

# 6. Restart relayer pods
kubectl rollout restart deployment/relayer -n privacy-defi
```

### 7.4 Recovery from Contract Pause

```bash
#!/bin/bash
# scripts/unpause-procedure.sh
# Only run after a P0 incident has been fully resolved

set -euo pipefail

echo "=== Contract Unpause Procedure ==="
echo "Preconditions:"
echo "  1. Root cause identified and fixed"
echo "  2. Post-mortem draft completed"
echo "  3. All team leads have approved unpause"
echo ""

# 1. Verify the fix is in place
echo "--- Verification Checks ---"
echo "Check 1: New VK deployed (if circuit fix)"
for i in 0 1 2 3 4; do
  cast call $ZK_VERIFIER_ADDRESS "getVerificationKey(uint256)(bytes)" $i --rpc-url $MONAD_RPC_URL | wc -c
done

echo "Check 2: Contract state is consistent"
cast call $POSITION_MANAGER_ADDRESS "getRoot()(bytes32)" --rpc-url $MONAD_RPC_URL
cast call $POSITION_MANAGER_ADDRESS "getLeafIndex()(uint256)" --rpc-url $MONAD_RPC_URL

echo "Check 3: Off-chain services are healthy"
curl -s https://relayer.privacy-defi.example.com/health | jq .status
curl -s https://indexer.privacy-defi.example.com/health | jq .status

echo "Check 4: Monitoring alerts are clear"
# Manual verification

echo ""
echo "If all checks pass, execute unpause:"
echo "cast send $PRIVACY_VAULT_ADDRESS 'unpause()' --rpc-url $MONAD_RPC_URL --private-key \$ADMIN_KEY"

# 2. Unpause with reduced deposit cap (withdrawals only initially)
# cast send $PRIVACY_VAULT_ADDRESS "setDepositCap(uint256)" 0 --rpc-url $MONAD_RPC_URL --private-key $ADMIN_KEY
# cast send $PRIVACY_VAULT_ADDRESS "unpause()" --rpc-url $MONAD_RPC_URL --private-key $ADMIN_KEY

# 3. Monitor closely for 1 hour
echo "POST-UNPAUSE: Monitor all dashboards for 1 hour before restoring deposit caps"

# 4. Gradually restore deposit caps
# cast send $PRIVACY_VAULT_ADDRESS "setDepositCap(uint256)" $ORIGINAL_CAP ...
```

### 7.5 Multi-Region Failover

```
                    ┌─────────────────────┐
                    │   Global Load        │
                    │   Balancer (DNS)     │
                    └──────┬──────────────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
        ┌─────▼─────┐ ┌───▼────┐ ┌────▼─────┐
        │ US-East-1  │ │EU-West │ │AP-South  │
        │ (Primary)  │ │(Warm)  │ │(Cold)    │
        │            │ │        │ │          │
        │ Relayer x2 │ │Relayer │ │ Config   │
        │ Indexer x2 │ │Indexer │ │ only     │
        │ Liq Bot x1 │ │(r/o DB)│ │          │
        │ Postgres   │ │        │ │          │
        │ (primary)  │ │Postgres│ │          │
        │ Redis      │ │(replica│ │          │
        └────────────┘ └────────┘ └──────────┘
```

**Failover procedure:**

1. **Detection:** Global health check fails for US-East-1 for 3 consecutive checks (90 seconds).
2. **DNS failover:** Route 53 health check switches traffic to EU-West.
3. **Promote EU database:** Promote PostgreSQL read replica to primary.
4. **Start liquidation bot:** Scale EU liquidation bot from 0 to 1.
5. **Verify:** Confirm all services are healthy in EU-West.
6. **RTO (Recovery Time Objective):** < 5 minutes for Relayer/Indexer, < 10 minutes for full stack.
7. **RPO (Recovery Point Objective):** < 30 seconds (continuous WAL replication).

---

## 8. Environment Matrix

### 8.1 Environment Comparison

| Dimension | Local Dev | Testnet | Staging | Mainnet |
|---|---|---|---|---|
| **Chain** | Anvil (Monad fork) | Monad Testnet | Monad Testnet (dedicated) | Monad Mainnet |
| **Chain ID** | 31337 | 10143 | 10143 | TBD |
| **RPC** | `http://localhost:8545` | Public testnet RPC | Dedicated Alchemy/Infura node | Dedicated node (2+ providers) |
| **Tokens** | Anvil test tokens | Faucet tokens | Faucet tokens | Real assets |
| **Deployer** | Anvil default key #0 | Dev team EOA | Multisig (2/3) | Multisig (3/5) with timelock |
| **Admin** | Anvil default key #0 | Dev team EOA | Multisig (2/3) | Multisig (3/5) + 48h timelock |
| **Deposit Cap** | Unlimited | Unlimited | $100K | Per phase (see 9.4 in Threat Model) |
| **Relayer** | Docker Compose | Single instance (Docker) | 1 replica (K8s) | 2+ replicas (K8s, multi-AZ) |
| **Indexer** | Docker Compose | Single instance | 1 replica | 2+ replicas with read replicas |
| **Liquidation Bot** | Docker Compose | Single instance | 1 replica | 1 replica (leader election) |
| **PostgreSQL** | Docker container | Docker container | Managed (RDS/CloudSQL) | Managed (Multi-AZ, encrypted) |
| **Redis** | Docker container | Docker container | Managed (ElastiCache) | Managed (Multi-AZ) |
| **Monitoring** | Prometheus + Grafana (local) | Basic (Prometheus) | Full stack (Prom+Graf+Alert) | Full stack + PagerDuty |
| **Secrets** | `.env` file | `.env` file | HashiCorp Vault | AWS KMS + HashiCorp Vault |
| **VK Timelock** | None | None | 1 hour | 7 days |
| **Circuit Artifacts** | Local filesystem | S3 bucket | S3 + CloudFront (staging) | S3 + CloudFront + IPFS |
| **Backups** | None | None | Daily | Every 6 hours + continuous WAL |
| **TLS** | None (HTTP) | Self-signed | ACM / Let's Encrypt | ACM + pinned certificates |

### 8.2 Testnet Faucets and Test Token Setup

```bash
#!/bin/bash
# scripts/setup-testnet.sh
set -euo pipefail

echo "=== Setting Up Testnet Environment ==="

# 1. Fund deployer from faucet
echo "--- Step 1: Fund deployer ---"
echo "Visit: https://faucet.testnet.monad.xyz"
echo "Request MON for address: $DEPLOYER_ADDRESS"
echo "Press Enter when funded..."
read -r

BALANCE=$(cast balance $DEPLOYER_ADDRESS --rpc-url $MONAD_RPC_URL_TESTNET)
echo "Deployer balance: $BALANCE wei"

# 2. Deploy mock tokens (testnet only)
echo "--- Step 2: Deploy mock tokens ---"

# Deploy mock WETH
forge create test/mocks/MockERC20.sol:MockERC20 \
  --constructor-args "Wrapped Ether" "WETH" 18 \
  --rpc-url $MONAD_RPC_URL_TESTNET \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --json | tee deployments/testnet/mock_weth.json

MOCK_WETH=$(jq -r '.deployedTo' deployments/testnet/mock_weth.json)
echo "Mock WETH: $MOCK_WETH"

# Deploy mock USDC
forge create test/mocks/MockERC20.sol:MockERC20 \
  --constructor-args "USD Coin" "USDC" 6 \
  --rpc-url $MONAD_RPC_URL_TESTNET \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --json | tee deployments/testnet/mock_usdc.json

MOCK_USDC=$(jq -r '.deployedTo' deployments/testnet/mock_usdc.json)
echo "Mock USDC: $MOCK_USDC"

# 3. Mint test tokens
echo "--- Step 3: Mint test tokens ---"

# Mint 1000 WETH to deployer
cast send $MOCK_WETH \
  "mint(address,uint256)" $DEPLOYER_ADDRESS 1000000000000000000000 \
  --rpc-url $MONAD_RPC_URL_TESTNET --private-key $DEPLOYER_PRIVATE_KEY

# Mint 1,000,000 USDC to deployer
cast send $MOCK_USDC \
  "mint(address,uint256)" $DEPLOYER_ADDRESS 1000000000000 \
  --rpc-url $MONAD_RPC_URL_TESTNET --private-key $DEPLOYER_PRIVATE_KEY

# 4. Fund relayer wallet
echo "--- Step 4: Fund relayer ---"
cast send $RELAYER_ADDRESS \
  --value 10ether \
  --rpc-url $MONAD_RPC_URL_TESTNET \
  --private-key $DEPLOYER_PRIVATE_KEY

# 5. Fund liquidation bot wallet
echo "--- Step 5: Fund liquidation bot ---"
cast send $LIQUIDATION_BOT_ADDRESS \
  --value 5ether \
  --rpc-url $MONAD_RPC_URL_TESTNET \
  --private-key $DEPLOYER_PRIVATE_KEY

echo "=== Testnet setup complete ==="
```

### 8.3 Local Development Quick Start

```bash
# One-command local development setup
# Prerequisites: Docker, Foundry, Noir, Python 3.11+, Node.js (for frontend/Noir tooling) installed

# 1. Clone and install
git clone https://github.com/privacy-defi/privacy-middleware.git
cd privacy-middleware
poetry install  # Install Python backend dependencies

# 2. Compile contracts and circuits
forge build
./scripts/compile-circuits.sh
./scripts/generate-vks.sh

# 3. Start infrastructure (Anvil, Postgres, Redis)
docker compose up -d anvil postgres redis

# 4. Deploy contracts to local Anvil
./scripts/deploy-local.sh

# 5. Start all services
docker compose up -d relayer indexer liquidation-bot

# 6. Verify everything is running
curl http://localhost:3001/health  # Relayer
curl http://localhost:3002/health  # Indexer

# 7. Run integration tests
pytest tests/integration/

# 8. Open Grafana dashboards
open http://localhost:3000  # admin/localdev
```

---

## 9. Operational Checklists

### 9.1 Pre-Launch Checklist (Mainnet)

Complete **all** items before enabling mainnet deposits.

**Smart Contracts (10 items):**

- [ ] 1. All contracts deployed to mainnet with correct constructor args
- [ ] 2. Deployment verified on block explorer (source code matches)
- [ ] 3. Admin ownership transferred to multisig (3-of-5)
- [ ] 4. Timelock contract deployed and set as admin proxy (48h for adapters, 7d for VKs)
- [ ] 5. All adapters registered with correct protocol IDs
- [ ] 6. All denomination sets configured for each supported asset
- [ ] 7. Protocol fee set and fee recipient configured
- [ ] 8. PrivacyVault starts in paused state (unpause only after all checks pass)
- [ ] 9. Deposit cap set to Alpha phase limit ($100K)
- [ ] 10. Emergency pause multisig (4-of-5) tested and confirmed working

**ZK Circuits (6 items):**

- [ ] 11. All 5 circuits compiled with production Noir version
- [ ] 12. All 5 verification keys uploaded to ZKVerifier
- [ ] 13. VK hashes recorded in `artifacts/vks/*.sha256` and published
- [ ] 14. Client circuit artifacts uploaded to CDN with SRI hashes
- [ ] 15. End-to-end proof generation and on-chain verification tested for all 5 operations
- [ ] 16. Circuit audit report reviewed and all findings addressed

**Off-chain Services (8 items):**

- [ ] 17. Relayer deployed to production Kubernetes cluster (2+ replicas)
- [ ] 18. Relayer wallet funded with sufficient gas (10+ ETH)
- [ ] 19. Relayer authorized on Relayer.sol contract
- [ ] 20. Indexer deployed and fully synced to current chain head
- [ ] 21. Indexer Merkle root matches on-chain root (verified)
- [ ] 22. Liquidation bot deployed and monitoring positions
- [ ] 23. Liquidation key securely provisioned (threshold decryption if applicable)
- [ ] 24. All service health endpoints returning healthy

**Monitoring & Alerting (6 items):**

- [ ] 25. Prometheus scraping all services and on-chain exporter
- [ ] 26. All P0 and P1 alert rules configured and tested (fire a test alert)
- [ ] 27. PagerDuty/OpsGenie integration verified (test page received by on-call)
- [ ] 28. Grafana dashboards provisioned (System Overview, Relayer, Indexer, On-Chain)
- [ ] 29. On-chain monitoring exporter tracking pause status, VK changes, admin actions, TVL
- [ ] 30. Log aggregation configured (no sensitive data in logs verified)

**Security (6 items):**

- [ ] 31. Smart contract audit completed by reputable firm (all Critical/High findings fixed)
- [ ] 32. ZK circuit audit completed by ZK-specialized firm
- [ ] 33. All secrets stored in production secrets backend (Vault/KMS), not env files
- [ ] 34. Deployer private key securely destroyed or locked in cold storage after deployment
- [ ] 35. Bug bounty program launched (Immunefi or equivalent)
- [ ] 36. Incident response communication channels established (Signal war room, public status page)

**Operational Readiness (4 items):**

- [ ] 37. On-call rotation established (minimum 2 engineers per shift)
- [ ] 38. Runbook reviewed by all on-call engineers (this document)
- [ ] 39. Disaster recovery procedures tested in staging (pause, unpause, migration)
- [ ] 40. Backup and restore procedure tested (PostgreSQL dump + restore verified)

### 9.2 Daily Operations Checklist

Performed by the on-call engineer each morning.

- [ ] Check Grafana System Overview dashboard -- no anomalies
- [ ] Verify Relayer wallet balance > 2 ETH (top up if below 5 ETH)
- [ ] Verify Indexer is within 2 blocks of chain head
- [ ] Verify Liquidation Bot is monitoring positions (check metrics endpoint)
- [ ] Review overnight alerts in Slack `#privacy-defi-alerts`
- [ ] Check contract pause status is `false` (PrivacyVault is operational)
- [ ] Verify no unexpected admin transactions in the last 24 hours
- [ ] Check TVL tracking -- no abnormal changes
- [ ] Verify backup completed successfully in the last 6 hours
- [ ] Review Relayer error rate -- should be below 1%

### 9.3 Weekly Operations Checklist

Performed by the DevOps lead each Monday.

- [ ] Review all P3 alerts and create tickets for recurring issues
- [ ] Check disk utilization across all services (Indexer DB growth)
- [ ] Review Relayer fee revenue vs gas costs (ensure profitability or acceptable subsidy)
- [ ] Verify Merkle tree utilization trend (plan expansion if >60%)
- [ ] Check Kubernetes node health and resource utilization
- [ ] Verify PostgreSQL query performance (slow query log review)
- [ ] Rotate Relayer wallet if balance is accumulating tokens (sweep to treasury)
- [ ] Review and test one disaster recovery procedure (rotating focus each week)
- [ ] Check for upstream dependency updates (Noir, Foundry, Python security patches)
- [ ] Verify CDN cache hit rates for circuit artifacts
- [ ] Review access logs for the Relayer API (anomalous traffic patterns)
- [ ] Verify multi-region failover readiness (EU database replica lag)

### 9.4 Post-Incident Review Checklist

Complete within 7 days of any P0 or P1 incident.

- [ ] **Timeline:** Document minute-by-minute timeline from detection to resolution
- [ ] **Root cause:** Identify the root cause (not just the trigger)
- [ ] **Impact assessment:** Quantify impact (funds at risk, funds lost, users affected, downtime duration)
- [ ] **Detection:** How was the incident detected? Could it have been detected sooner?
- [ ] **Response:** Was the response timely? Were the right people paged?
- [ ] **Runbook adequacy:** Did this runbook have the needed procedures? What was missing?
- [ ] **Threat model update:** Does the threat model need updating based on this incident?
- [ ] **Alert gap:** Should new alert rules be added?
- [ ] **Preventive actions:** What changes prevent recurrence? (Code fix, process change, monitoring)
- [ ] **Action items:** Create tickets for all preventive actions with owners and deadlines
- [ ] **Communication:** Was the public communication timely and transparent?
- [ ] **Publish post-mortem:** Publish a public post-mortem report (redacting exploit details if still sensitive)

---

## 10. Secrets Management

### 10.1 Secrets Inventory

| Secret | Description | Criticality | Compromise Impact |
|---|---|---|---|
| **Deployer Private Key** | Wallet that deployed all contracts | Critical | Can call admin functions if ownership not transferred |
| **Admin Multisig Keys** | Individual signer keys for the 3/5 multisig | Critical | 3 compromised keys = full system control |
| **Relayer Private Key** | Wallet that pays gas for relayed txs | High | Drain relayer gas funds; impersonate relayer |
| **Liquidation Bot Key** | Wallet that submits liquidation txs | High | Drain bot gas funds |
| **Liquidation Decryption Key** | Decrypts all position metadata | Critical | Full position privacy break (T-OFF-05) |
| **PostgreSQL Credentials** | Indexer database username/password | Medium | Read/corrupt Merkle tree cache |
| **Redis Password** | Relayer queue access | Medium | Corrupt relayer tx queue |
| **Monad RPC API Key** | Authenticated RPC access | Low | Rate limit exhaustion |
| **Explorer API Key** | Block explorer verification | Low | Cannot verify new deployments |
| **PagerDuty/OpsGenie Key** | Alert integration | Medium | Suppress or forge alerts |
| **Slack Webhook URL** | Alert notifications | Low | Spam alert channels |
| **AWS Access Keys** | S3 backup access, KMS | High | Delete backups, access encrypted secrets |
| **Vault Token** | HashiCorp Vault access | Critical | Access all secrets |
| **CDN API Key** | CloudFront cache management | Low | Cache poisoning of circuit artifacts |
| **Timelock Proposer Key** | Can propose timelocked operations | High | Propose malicious upgrades (still subject to delay) |

### 10.2 Storage Backends

#### Development: `.env` Files

```
SECRETS_BACKEND=env
# All secrets in .env file (gitignored)
# NEVER use in production
```

#### Staging: HashiCorp Vault

```bash
# Initialize Vault paths
vault secrets enable -path=privacy-defi kv-v2

# Store secrets
vault kv put privacy-defi/relayer \
  private_key="0x..." \
  min_balance="1000000000000000000"

vault kv put privacy-defi/indexer \
  database_url="postgresql://..."

vault kv put privacy-defi/liquidation \
  bot_private_key="0x..." \
  decryption_key="0x..."

# Create policies
vault policy write relayer-policy - <<EOF
path "privacy-defi/data/relayer" {
  capabilities = ["read"]
}
EOF

vault policy write indexer-policy - <<EOF
path "privacy-defi/data/indexer" {
  capabilities = ["read"]
}
EOF

vault policy write liquidation-policy - <<EOF
path "privacy-defi/data/liquidation" {
  capabilities = ["read"]
}
EOF

# Kubernetes auth (pods authenticate via service account)
vault auth enable kubernetes
vault write auth/kubernetes/config \
  kubernetes_host="https://kubernetes.default.svc"

vault write auth/kubernetes/role/relayer \
  bound_service_account_names=relayer-sa \
  bound_service_account_namespaces=privacy-defi \
  policies=relayer-policy \
  ttl=1h
```

#### Production: AWS KMS + HashiCorp Vault

```bash
# High-value keys (admin, liquidation decryption) use AWS KMS
# with envelope encryption

# Create KMS key for the liquidation decryption key
aws kms create-key \
  --description "Privacy DeFi - Liquidation Decryption Key" \
  --key-usage ENCRYPT_DECRYPT \
  --key-spec SYMMETRIC_DEFAULT \
  --tags TagKey=Service,TagValue=privacy-defi \
  --region us-east-1

# Enable key rotation
aws kms enable-key-rotation --key-id $KMS_KEY_ID

# Encrypt the liquidation key and store the ciphertext in Vault
ENCRYPTED=$(aws kms encrypt \
  --key-id $KMS_KEY_ID \
  --plaintext fileb://<(echo -n "$LIQUIDATION_KEY_PRIVATE") \
  --query CiphertextBlob \
  --output text)

vault kv put privacy-defi/liquidation \
  encrypted_decryption_key="$ENCRYPTED" \
  kms_key_id="$KMS_KEY_ID"
```

### 10.3 Key Rotation Procedures

| Secret | Rotation Frequency | Procedure |
|---|---|---|
| Relayer Private Key | Every 90 days or on compromise | Generate new key, fund it, authorize on-chain, de-authorize old, update Vault |
| Liquidation Bot Key | Every 90 days or on compromise | Generate new key, fund it, update Vault, restart bot |
| Liquidation Decryption Key | Every 180 days or on compromise | Generate new keypair, re-encrypt all active positions, update contract public key |
| PostgreSQL Password | Every 90 days | Rotate in managed DB, update Vault, restart Indexer |
| Redis Password | Every 90 days | Rotate in managed Redis, update Vault, restart Relayer |
| Vault Token | Every 30 days (auto-renewable) | Vault handles via TTL and renewal |
| AWS Access Keys | Every 90 days | Rotate in IAM, update CI/CD |
| Admin Multisig Signers | On personnel change | Add new signer, remove old signer (on-chain multisig tx) |

**Relayer Key Rotation Script:**

```bash
#!/bin/bash
# scripts/rotate-relayer-key.sh
set -euo pipefail

echo "=== Relayer Key Rotation ==="

# 1. Generate new wallet
NEW_KEY=$(cast wallet new --json | jq -r '.private_key')
NEW_ADDR=$(cast wallet address $NEW_KEY)
echo "New relayer address: $NEW_ADDR"

# 2. Fund new wallet from treasury
cast send $NEW_ADDR --value 10ether \
  --rpc-url $MONAD_RPC_URL --private-key $TREASURY_KEY
echo "Funded $NEW_ADDR with 10 ETH"

# 3. Authorize new relayer on-chain
cast send $RELAYER_CONTRACT_ADDRESS \
  "addRelayer(address)" $NEW_ADDR \
  --rpc-url $MONAD_RPC_URL --private-key $ADMIN_KEY
echo "Authorized $NEW_ADDR on Relayer.sol"

# 4. Update secret in Vault
vault kv put privacy-defi/relayer \
  private_key="$NEW_KEY" \
  address="$NEW_ADDR"
echo "Updated Vault with new key"

# 5. Rolling restart of relayer pods (picks up new secret)
kubectl rollout restart deployment/relayer -n privacy-defi
kubectl rollout status deployment/relayer -n privacy-defi

# 6. Verify new relayer is working
sleep 30
curl -s https://relayer.privacy-defi.example.com/health | jq .wallet.address
echo "Expected: $NEW_ADDR"

# 7. De-authorize old relayer
OLD_ADDR=$(cat /tmp/old_relayer_addr)
cast send $RELAYER_CONTRACT_ADDRESS \
  "removeRelayer(address)" $OLD_ADDR \
  --rpc-url $MONAD_RPC_URL --private-key $ADMIN_KEY
echo "De-authorized $OLD_ADDR"

# 8. Sweep remaining funds from old wallet
OLD_BALANCE=$(cast balance $OLD_ADDR --rpc-url $MONAD_RPC_URL)
echo "Old wallet balance: $OLD_BALANCE"
# cast send $TREASURY_ADDRESS --value $OLD_BALANCE --rpc-url $MONAD_RPC_URL --private-key $OLD_KEY

echo "=== Rotation complete ==="
```

### 10.4 Access Control Matrix

| Role | Admin Keys | Relayer Key | Liq. Key | Liq. Decrypt Key | DB Creds | Redis | AWS KMS | Vault Admin |
|---|---|---|---|---|---|---|---|---|
| **CTO / Security Lead** | Read (via multisig) | No | No | No | No | No | Admin | Admin |
| **Smart Contract Dev** | Signer (1 of 5) | No | No | No | No | No | No | No |
| **DevOps Lead** | No | Read | Read | No | Read | Read | Read | Read |
| **On-Call Engineer** | No | No | No | No | Read | Read | No | Read |
| **ZK Engineer** | No | No | No | No | No | No | No | No |
| **Liquidation Operator** | No | No | Read | Read (via threshold) | No | No | Read (own share) | No |
| **CI/CD Pipeline** | No | No | No | No | Read | Read | No | Read (scoped) |

**Principles:**

1. **Least privilege:** Each role has access only to the secrets required for its function.
2. **No single point of failure:** Admin keys require 3-of-5 multisig. Liquidation key uses 3-of-5 threshold decryption.
3. **Audit trail:** All secret access is logged via Vault audit backend and AWS CloudTrail.
4. **Break-glass:** Emergency access procedure requires 2 security leads to approve via separate channels (Vault emergency policy).

### 10.5 Secrets in CI/CD

```yaml
# .github/workflows/deploy.yml (excerpt)
jobs:
  deploy-testnet:
    runs-on: ubuntu-latest
    permissions:
      id-token: write  # For OIDC auth to AWS/Vault
    steps:
      - uses: actions/checkout@v4

      - name: Authenticate to HashiCorp Vault
        uses: hashicorp/vault-action@v3
        with:
          url: ${{ secrets.VAULT_ADDR }}
          method: jwt
          role: ci-deploy-testnet
          secrets: |
            privacy-defi/data/deployer private_key | DEPLOYER_PRIVATE_KEY ;
            privacy-defi/data/relayer private_key | RELAYER_PRIVATE_KEY ;

      - name: Deploy contracts
        run: ./scripts/deploy.sh
        env:
          MONAD_RPC_URL: ${{ vars.MONAD_RPC_URL_TESTNET }}
          # DEPLOYER_PRIVATE_KEY injected by Vault action above

      # IMPORTANT: Secrets are masked in logs automatically by vault-action
      # NEVER echo or print secret values in CI logs
```

---

## Appendix A: Quick Reference Commands

```bash
# === Contract Interaction ===
# Check if vault is paused
cast call $PRIVACY_VAULT_ADDRESS "paused()(bool)" --rpc-url $MONAD_RPC_URL

# Emergency pause (requires admin key)
cast send $PRIVACY_VAULT_ADDRESS "pause()" --rpc-url $MONAD_RPC_URL --private-key $ADMIN_KEY

# Check Merkle tree state
cast call $POSITION_MANAGER_ADDRESS "getRoot()(bytes32)" --rpc-url $MONAD_RPC_URL
cast call $POSITION_MANAGER_ADDRESS "getLeafIndex()(uint256)" --rpc-url $MONAD_RPC_URL

# Check relayer authorization
cast call $RELAYER_CONTRACT_ADDRESS "authorizedRelayers(address)(bool)" $RELAYER_ADDRESS --rpc-url $MONAD_RPC_URL

# Check adapter registration
cast call $PRIVACY_VAULT_ADDRESS "adapters(uint256)(address)" 0 --rpc-url $MONAD_RPC_URL

# === Service Health ===
curl -s https://relayer.privacy-defi.example.com/health | jq .
curl -s https://indexer.privacy-defi.example.com/health | jq .

# === Kubernetes ===
kubectl get pods -n privacy-defi
kubectl logs -n privacy-defi deployment/relayer --tail=100 -f
kubectl rollout restart deployment/relayer -n privacy-defi
kubectl rollout undo deployment/relayer -n privacy-defi

# === Database ===
PGPASSWORD=$PG_PASS psql -h $PG_HOST -U indexer -d privacy_indexer \
  -c "SELECT * FROM sync_state;"
PGPASSWORD=$PG_PASS psql -h $PG_HOST -U indexer -d privacy_indexer \
  -c "SELECT COUNT(*) FROM merkle_leaves;"
PGPASSWORD=$PG_PASS psql -h $PG_HOST -U indexer -d privacy_indexer \
  -c "SELECT COUNT(*) FROM nullifiers;"

# === Redis ===
redis-cli -h $REDIS_HOST INFO keyspace
redis-cli -h $REDIS_HOST LLEN "celery"
```

---

## Appendix B: Glossary

| Term | Definition |
|---|---|
| **VK** | Verification Key -- the public key used to verify a ZK proof on-chain |
| **Nullifier** | A unique value published when a note is spent; prevents double-spending |
| **Merkle Root** | The root hash of the commitment tree; proves note membership |
| **Health Factor** | Ratio of collateral value to debt value; < 1.0 means liquidatable |
| **Anonymity Set** | The number of notes that could plausibly be the one being spent |
| **SRI** | Subresource Integrity -- browser-verifiable hash of loaded scripts |
| **TWAP** | Time-Weighted Average Price -- manipulation-resistant oracle pricing |
| **RTO** | Recovery Time Objective -- max acceptable downtime |
| **RPO** | Recovery Point Objective -- max acceptable data loss window |

---

*End of Deployment & DevOps Runbook*
