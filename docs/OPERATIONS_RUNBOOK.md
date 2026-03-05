# ShadowLend Operations Runbook

## Table of Contents

1. [Emergency: Pause the Vault](#1-emergency-pause-the-vault)
2. [Resume: Unpause the Vault](#2-resume-unpause-the-vault)
3. [Upgrade Contracts (UUPS)](#3-upgrade-contracts-uups)
4. [Add a New Lending Adapter](#4-add-a-new-lending-adapter)
5. [Monitor Gas Usage](#5-monitor-gas-usage)
6. [Deploy to a New Network](#6-deploy-to-a-new-network)
7. [Start/Stop Services](#7-startstop-services)
8. [Health Check](#8-health-check)
9. [Rollback an Upgrade](#9-rollback-an-upgrade)

---

## 1. Emergency: Pause the Vault

The vault uses an asymmetric guardian model: the **pause guardian** (or owner) can pause instantly, but only the **owner (TimelockController)** can unpause.

### Who can pause?
- Pause guardian EOA (fast, no timelock)
- TimelockController (owner)

### Steps

```bash
# Load environment
source .env.testnet  # or .env for mainnet

# Check current pause state
cast call $PRIVACY_VAULT_ADDRESS "paused()(bool)" --rpc-url $MONAD_RPC_URL

# Pause (as guardian)
cast send $PRIVACY_VAULT_ADDRESS "pause()" \
  --private-key $PAUSE_GUARDIAN_PRIVATE_KEY \
  --rpc-url $MONAD_RPC_URL

# Verify paused
cast call $PRIVACY_VAULT_ADDRESS "paused()(bool)" --rpc-url $MONAD_RPC_URL
# Expected: true
```

### When to pause
- Suspicious large withdrawals detected (circuit breaker should auto-pause)
- Oracle price feed malfunction
- ZK verifier vulnerability discovered
- Ongoing exploit in progress

---

## 2. Resume: Unpause the Vault

Only the **owner (TimelockController)** can unpause. This requires a 48-hour timelock.

### Steps

```bash
# 1. Encode the unpause calldata
CALLDATA=$(cast calldata "unpause()")

# 2. Schedule on TimelockController (starts 48h timer)
cast send $TIMELOCK_ADDRESS \
  "schedule(address,uint256,bytes,bytes32,bytes32,uint256)" \
  $PRIVACY_VAULT_ADDRESS 0 $CALLDATA \
  0x0000000000000000000000000000000000000000000000000000000000000000 \
  0x0000000000000000000000000000000000000000000000000000000000000000 \
  172800 \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --rpc-url $MONAD_RPC_URL

# 3. Wait 48 hours, then execute
cast send $TIMELOCK_ADDRESS \
  "execute(address,uint256,bytes,bytes32,bytes32)" \
  $PRIVACY_VAULT_ADDRESS 0 $CALLDATA \
  0x0000000000000000000000000000000000000000000000000000000000000000 \
  0x0000000000000000000000000000000000000000000000000000000000000000 \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --rpc-url $MONAD_RPC_URL

# 4. Verify
cast call $PRIVACY_VAULT_ADDRESS "paused()(bool)" --rpc-url $MONAD_RPC_URL
# Expected: false
```

> **Tip:** If urgent, consider deploying a new implementation with unpaused state and upgrading immediately. But this bypasses the pause safety — use with extreme caution.

---

## 3. Upgrade Contracts (UUPS)

Only `PrivacyVault` and `PositionManager` are upgradeable (UUPS proxy pattern). All other contracts are immutable.

### Prerequisites
- New implementation contract deployed and verified
- `NEW_IMPL_ADDRESS` environment variable set

### Using the upgrade script

```bash
# Phase 1: Schedule upgrade (starts 48h timer)
NEW_IMPL_ADDRESS=0x... ./scripts/upgrade-testnet.sh schedule vault

# Phase 2: Execute upgrade (after 48h)
NEW_IMPL_ADDRESS=0x... ./scripts/upgrade-testnet.sh execute vault

# For PositionManager:
NEW_IMPL_ADDRESS=0x... ./scripts/upgrade-testnet.sh schedule pm
NEW_IMPL_ADDRESS=0x... ./scripts/upgrade-testnet.sh execute pm
```

### Manual upgrade

```bash
# 1. Deploy new implementation
forge create src/PrivacyVaultUpgradeable.sol:PrivacyVaultUpgradeable \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --rpc-url $MONAD_RPC_URL

# 2. Build upgrade calldata
UPGRADE_CALLDATA=$(cast calldata "upgradeToAndCall(address,bytes)" $NEW_IMPL_ADDRESS 0x)

# 3. Schedule via timelock
cast send $TIMELOCK_ADDRESS \
  "schedule(address,uint256,bytes,bytes32,bytes32,uint256)" \
  $PRIVACY_VAULT_ADDRESS 0 $UPGRADE_CALLDATA \
  0x0000000000000000000000000000000000000000000000000000000000000000 \
  0x0000000000000000000000000000000000000000000000000000000000000000 \
  172800 \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --rpc-url $MONAD_RPC_URL

# 4. Execute after 48h
cast send $TIMELOCK_ADDRESS \
  "execute(address,uint256,bytes,bytes32,bytes32)" \
  $PRIVACY_VAULT_ADDRESS 0 $UPGRADE_CALLDATA \
  0x0000000000000000000000000000000000000000000000000000000000000000 \
  0x0000000000000000000000000000000000000000000000000000000000000000 \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --rpc-url $MONAD_RPC_URL
```

### Post-upgrade validation
```bash
# Check implementation address changed
cast storage $PRIVACY_VAULT_ADDRESS 0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc --rpc-url $MONAD_RPC_URL

# Run health check
./scripts/healthcheck-testnet.sh

# Verify existing state preserved
cast call $PRIVACY_VAULT_ADDRESS "zkVerifier()(address)" --rpc-url $MONAD_RPC_URL
cast call $POSITION_MANAGER_ADDRESS "nextLeafIndex()(uint256)" --rpc-url $MONAD_RPC_URL
```

---

## 4. Add a New Lending Adapter

Adapters implement `ILendingAdapter` and are registered on the vault by protocol ID.

### Steps

1. **Write the adapter** — implement `ILendingAdapter`:
   - `supply(asset, amount)`, `borrow(asset, amount, recipient)`
   - `repay(asset, amount)`, `withdraw(asset, amount, recipient)`
   - `liquidate(collateral, debt, amount, borrower)` → `collateralSeized`
   - `getOraclePrice(asset)`, `getLiquidationThreshold(asset)`
   - `getLiquidationBonus(asset)`, `getCloseFactor()`
   - `protocolName()` → string

2. **Deploy the adapter**:
   ```bash
   forge create src/adapters/NewAdapter.sol:NewAdapter \
     --constructor-args $POOL_ADDRESS $ORACLE_ADDRESS \
     --private-key $DEPLOYER_PRIVATE_KEY \
     --rpc-url $MONAD_RPC_URL
   ```

3. **Register on vault** (requires timelock if owner is TimelockController):
   ```bash
   # Choose next protocol ID (0=Morpho, 1=Curvance, 2=TownSquare, 3=new)
   CALLDATA=$(cast calldata "setAdapter(uint8,address)" 3 $NEW_ADAPTER_ADDRESS)

   # Schedule via timelock
   cast send $TIMELOCK_ADDRESS \
     "schedule(address,uint256,bytes,bytes32,bytes32,uint256)" \
     $PRIVACY_VAULT_ADDRESS 0 $CALLDATA \
     0x0000000000000000000000000000000000000000000000000000000000000000 \
     0x0000000000000000000000000000000000000000000000000000000000000000 \
     172800 \
     --private-key $DEPLOYER_PRIVATE_KEY \
     --rpc-url $MONAD_RPC_URL
   ```

4. **Verify registration**:
   ```bash
   cast call $PRIVACY_VAULT_ADDRESS "adapters(uint8)(address)" 3 --rpc-url $MONAD_RPC_URL
   ```

---

## 5. Monitor Gas Usage

### Quick snapshot
```bash
cd contracts
forge snapshot --match-contract GasBenchmark
cat .gas-snapshot
```

### CI gas regression check (5% tolerance)
```bash
forge snapshot --check --tolerance 5
```

### Full gas report
```bash
./scripts/gas-report.sh --full
```

This runs 4 steps:
1. `forge snapshot` — creates `.gas-snapshot`
2. `forge test --gas-report` — per-function breakdown
3. Anvil Python benchmarks → `gas_results.json`
4. Monad testnet benchmarks (needs `MONAD_RPC_URL` + key)

### Expected gas ranges

| Operation | Anvil (local) | Monad (mainnet) |
|-----------|--------------|-----------------|
| Deposit (cold) | ~3.1M | ~4.5M |
| Deposit (warm) | ~2.6M | ~4.5M |
| Borrow | ~2.6M | ~4.5M |
| Repay | ~2.6M | ~4.5M |
| Withdraw | ~2.6M | ~4.5M |
| Liquidate | ~2.6M | ~4.5M |

> Poseidon Merkle tree insertion dominates at ~85-90% of each operation.
> All operations stay under 10M gas (Monad block gas limit: 400M+).

### Grafana dashboard
- URL: `http://localhost:3000` (admin/shadowlend)
- Dashboard: "ShadowLend Contracts" — gas per operation, Merkle tree depth, proof verification costs

---

## 6. Deploy to a New Network

```bash
# 1. Create .env file
cp .env.testnet .env.newnetwork
# Edit: MONAD_RPC_URL, DEPLOYER_PRIVATE_KEY, chain-specific values

# 2. Fund deployer (need ~0.5+ native token)

# 3. Deploy
source .env.newnetwork
./scripts/deploy-testnet.sh
# Artifact written to deployments/monad-testnet-YYYYMMDD-HHMMSS.json

# 4. Health check
./scripts/healthcheck-testnet.sh

# 5. Start services
./scripts/start-testnet-services.sh
```

---

## 7. Start/Stop Services

### Local development (Anvil)
```bash
cd services
docker compose up -d          # Start all (Anvil + Postgres + Redis + 3 services)
docker compose down            # Stop all
docker compose logs -f relayer # Follow relayer logs
```

### Testnet/Mainnet
```bash
./scripts/start-testnet-services.sh       # Start (loads addresses from artifact)
./scripts/start-testnet-services.sh --down # Stop
```

### Individual service restart
```bash
docker compose restart relayer
docker compose restart indexer
docker compose restart liquidation-bot
```

### Health endpoints
- Relayer: `http://localhost:8000/health`
- Indexer: `http://localhost:8001/health`
- Liquidation Bot: `http://localhost:8002/health`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3000`

---

## 8. Health Check

```bash
./scripts/healthcheck-testnet.sh
```

Runs 8 checks:
1. **RPC connectivity** — chain ID matches expected
2. **Bytecode presence** — all 8+ contracts have code deployed
3. **Vault config** — zkVerifier, positionManager, owner, paused state
4. **PM config** — nextLeafIndex, current root, vault address
5. **Relayer** — vault address configured correctly
6. **Adapter** — protocol 0 adapter registered
7. **Verification keys** — 5 circuit VKs registered
8. **Denominations** — 4 tiers configured

Output: color-coded PASS/FAIL/WARN with summary count.

---

## 9. Rollback an Upgrade

If an upgrade causes issues, deploy the previous implementation and upgrade again.

```bash
# 1. Get the old implementation address (from deployment artifact)
cat deployments/monad-mainnet-latest.json | jq '.contracts.VaultImplementation'

# 2. Cancel pending timelock operation (if not yet executed)
cast send $TIMELOCK_ADDRESS "cancel(bytes32)" $OPERATION_ID \
  --private-key $DEPLOYER_PRIVATE_KEY \
  --rpc-url $MONAD_RPC_URL

# 3. Schedule rollback to old implementation
NEW_IMPL_ADDRESS=$OLD_IMPL_ADDRESS ./scripts/upgrade-testnet.sh schedule vault

# 4. Execute after 48h
NEW_IMPL_ADDRESS=$OLD_IMPL_ADDRESS ./scripts/upgrade-testnet.sh execute vault
```

> **Critical:** The 48-hour timelock applies to rollbacks too. For faster response, pause the vault immediately (see Section 1), then schedule the rollback.
