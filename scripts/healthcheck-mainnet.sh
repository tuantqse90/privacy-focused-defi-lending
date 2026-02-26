#!/usr/bin/env bash
# =============================================================================
# healthcheck-mainnet.sh — Post-deployment health check for Monad mainnet
# =============================================================================
# Stricter than testnet: FAILs (not WARNs) on placeholder VKs, missing circuit
# verifiers, mismatched Morpho address, oracle failures, and timelock config.
#
# Usage:
#   ./scripts/healthcheck-mainnet.sh
#
# Required env vars:
#   MONAD_MAINNET_RPC_URL — Monad mainnet RPC endpoint
#
# Reads contract addresses from deployments/monad-mainnet-latest.json or
# individual env vars.
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ARTIFACT="$PROJECT_ROOT/deployments/monad-mainnet-latest.json"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

PASS=0
FAIL=0
WARN=0

pass() {
    echo -e "  ${GREEN}[PASS]${NC} $1"
    PASS=$((PASS + 1))
}

fail() {
    echo -e "  ${RED}[FAIL]${NC} $1"
    FAIL=$((FAIL + 1))
}

warn() {
    echo -e "  ${YELLOW}[WARN]${NC} $1"
    WARN=$((WARN + 1))
}

# ---------------------------------------------------------------------------
# Load addresses
# ---------------------------------------------------------------------------
if [[ -z "${MONAD_MAINNET_RPC_URL:-}" ]]; then
    echo -e "${RED}ERROR: MONAD_MAINNET_RPC_URL not set${NC}"
    exit 1
fi

RPC="$MONAD_MAINNET_RPC_URL"

if [[ -f "$ARTIFACT" ]]; then
    echo "Loading addresses from $ARTIFACT"
    ZK_VERIFIER=$(jq -r '.contracts.ZKVerifier // empty' "$ARTIFACT")
    PRIVACY_VAULT=$(jq -r '.contracts.PrivacyVault // empty' "$ARTIFACT")
    POSITION_MANAGER=$(jq -r '.contracts.PositionManager // empty' "$ARTIFACT")
    RELAYER=$(jq -r '.contracts.Relayer // empty' "$ARTIFACT")
    MORPHO_ADAPTER=$(jq -r '.contracts.MorphoAdapter // empty' "$ARTIFACT")
    TIMELOCK=$(jq -r '.contracts.TimelockController // empty' "$ARTIFACT")
    LIQ_KEY_REG=$(jq -r '.contracts.LiquidationKeyRegistry // empty' "$ARTIFACT")
    VIEW_KEY_REG=$(jq -r '.contracts.ViewKeyRegistry // empty' "$ARTIFACT")
else
    echo "No artifact found, using environment variables"
    ZK_VERIFIER="${ZK_VERIFIER_ADDRESS:-}"
    PRIVACY_VAULT="${PRIVACY_VAULT_ADDRESS:-}"
    POSITION_MANAGER="${POSITION_MANAGER_ADDRESS:-}"
    RELAYER="${RELAYER_ADDRESS:-}"
    MORPHO_ADAPTER="${MORPHO_ADAPTER_ADDRESS:-}"
    TIMELOCK="${TIMELOCK_CONTROLLER_ADDRESS:-}"
    LIQ_KEY_REG="${LIQUIDATION_KEY_REGISTRY_ADDRESS:-}"
    VIEW_KEY_REG="${VIEW_KEY_REGISTRY_ADDRESS:-}"
fi

echo ""
echo -e "${RED}=== Monad MAINNET Health Check ===${NC}"
echo ""

# ---------------------------------------------------------------------------
# 1. RPC connectivity + chain ID
# ---------------------------------------------------------------------------
echo -e "${YELLOW}[1/10] RPC Connectivity${NC}"

CHAIN_ID=$(cast chain-id --rpc-url "$RPC" 2>/dev/null || echo "0")
if [[ "$CHAIN_ID" != "0" ]]; then
    pass "Chain ID = $CHAIN_ID"
else
    fail "Cannot connect to RPC at $RPC"
fi

BLOCK=$(cast block-number --rpc-url "$RPC" 2>/dev/null || echo "0")
if [[ "$BLOCK" -gt 0 ]]; then
    pass "Block number: $BLOCK"
else
    fail "Cannot read block number"
fi

# ---------------------------------------------------------------------------
# 2. Bytecode at all contract addresses
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[2/10] Contract Bytecode${NC}"

check_bytecode() {
    local name=$1
    local addr=$2
    if [[ -z "$addr" ]]; then
        fail "$name: address not set"
        return
    fi
    local code
    code=$(cast code "$addr" --rpc-url "$RPC" 2>/dev/null || echo "0x")
    if [[ "$code" != "0x" ]] && [[ ${#code} -gt 4 ]]; then
        pass "$name ($addr): bytecode present (${#code} chars)"
    else
        fail "$name ($addr): no bytecode"
    fi
}

check_bytecode "ZKVerifier" "$ZK_VERIFIER"
check_bytecode "PrivacyVault (proxy)" "$PRIVACY_VAULT"
check_bytecode "PositionManager (proxy)" "$POSITION_MANAGER"
check_bytecode "Relayer" "$RELAYER"
check_bytecode "MorphoAdapter" "$MORPHO_ADAPTER"
check_bytecode "TimelockController" "$TIMELOCK"
check_bytecode "LiquidationKeyRegistry" "$LIQ_KEY_REG"
check_bytecode "ViewKeyRegistry" "$VIEW_KEY_REG"

# ---------------------------------------------------------------------------
# 3. Circuit verifiers — FAIL if not all set (mainnet requires real verifiers)
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[3/10] Circuit Verifiers (Mainnet Enforcement)${NC}"

if [[ -n "$ZK_VERIFIER" ]]; then
    ALL_SET=$(cast call "$ZK_VERIFIER" "allCircuitVerifiersSet()(bool)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ "$ALL_SET" == "true" ]]; then
        pass "allCircuitVerifiersSet() = true"
    else
        fail "allCircuitVerifiersSet() = false — MAINNET REQUIRES real circuit verifiers"
    fi

    # Check for placeholder VKs (FAIL on mainnet, not WARN)
    for circuit_id in 0 1 2 3 4; do
        CIRCUIT_NAMES=("deposit" "borrow" "repay" "withdraw" "liquidate")
        VK=$(cast call "$ZK_VERIFIER" "verificationKeys(uint256)(bytes)" "$circuit_id" --rpc-url "$RPC" 2>/dev/null || echo "")
        if [[ "$VK" == "0x00" ]] || [[ ${#VK} -le 6 ]]; then
            VERIFIER_ADDR=$(cast call "$ZK_VERIFIER" "circuitVerifiers(uint256)(address)" "$circuit_id" --rpc-url "$RPC" 2>/dev/null || echo "")
            if [[ "$VERIFIER_ADDR" != "0x0000000000000000000000000000000000000000" ]] && [[ -n "$VERIFIER_ADDR" ]]; then
                pass "Circuit[${circuit_id}] (${CIRCUIT_NAMES[$circuit_id]}): real verifier at $VERIFIER_ADDR"
            else
                fail "Circuit[${circuit_id}] (${CIRCUIT_NAMES[$circuit_id]}): placeholder VK and no circuit verifier"
            fi
        else
            pass "VK[${circuit_id}] (${CIRCUIT_NAMES[$circuit_id]}): set (${#VK} chars)"
        fi
    done
else
    fail "ZK_VERIFIER address not set"
fi

# ---------------------------------------------------------------------------
# 4. Vault configuration
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[4/10] PrivacyVault Configuration${NC}"

if [[ -n "$PRIVACY_VAULT" ]]; then
    VAULT_VERIFIER=$(cast call "$PRIVACY_VAULT" "zkVerifier()(address)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$VAULT_VERIFIER" ]] && [[ "$VAULT_VERIFIER" != "0x0000000000000000000000000000000000000000" ]]; then
        pass "Vault.zkVerifier = $VAULT_VERIFIER"
    else
        fail "Vault.zkVerifier not set"
    fi

    VAULT_PM=$(cast call "$PRIVACY_VAULT" "positionManager()(address)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$VAULT_PM" ]] && [[ "$VAULT_PM" != "0x0000000000000000000000000000000000000000" ]]; then
        pass "Vault.positionManager = $VAULT_PM"
    else
        fail "Vault.positionManager not set"
    fi

    # Vault owner MUST be TimelockController on mainnet
    VAULT_OWNER=$(cast call "$PRIVACY_VAULT" "owner()(address)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$VAULT_OWNER" ]]; then
        if [[ -n "$TIMELOCK" ]] && [[ "$(echo "$VAULT_OWNER" | tr '[:upper:]' '[:lower:]')" == "$(echo "$TIMELOCK" | tr '[:upper:]' '[:lower:]')" ]]; then
            pass "Vault.owner = TimelockController"
        else
            fail "Vault.owner = $VAULT_OWNER (MUST be TimelockController: $TIMELOCK)"
        fi
    else
        fail "Cannot read Vault.owner"
    fi

    VAULT_PAUSED=$(cast call "$PRIVACY_VAULT" "paused()(bool)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ "$VAULT_PAUSED" == "false" ]]; then
        pass "Vault.paused = false"
    elif [[ "$VAULT_PAUSED" == "true" ]]; then
        warn "Vault.paused = true (contract is paused!)"
    else
        fail "Cannot read Vault.paused"
    fi
else
    fail "PRIVACY_VAULT address not set"
fi

# ---------------------------------------------------------------------------
# 5. PositionManager configuration
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[5/10] PositionManager Configuration${NC}"

if [[ -n "$POSITION_MANAGER" ]]; then
    NEXT_LEAF=$(cast call "$POSITION_MANAGER" "nextLeafIndex()(uint256)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$NEXT_LEAF" ]]; then
        pass "PM.nextLeafIndex = $NEXT_LEAF"
    else
        fail "Cannot read PM.nextLeafIndex"
    fi

    PM_OWNER=$(cast call "$POSITION_MANAGER" "owner()(address)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$PM_OWNER" ]]; then
        if [[ -n "$TIMELOCK" ]] && [[ "$(echo "$PM_OWNER" | tr '[:upper:]' '[:lower:]')" == "$(echo "$TIMELOCK" | tr '[:upper:]' '[:lower:]')" ]]; then
            pass "PM.owner = TimelockController"
        else
            fail "PM.owner = $PM_OWNER (MUST be TimelockController: $TIMELOCK)"
        fi
    else
        fail "Cannot read PM.owner"
    fi
else
    fail "POSITION_MANAGER address not set"
fi

# ---------------------------------------------------------------------------
# 6. Timelock delay — must be >= 48 hours (172800 seconds)
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[6/10] TimelockController Configuration${NC}"

if [[ -n "$TIMELOCK" ]]; then
    DELAY_RAW=$(cast call "$TIMELOCK" "getMinDelay()(uint256)" --rpc-url "$RPC" 2>/dev/null || echo "0")
    DELAY=$(echo "$DELAY_RAW" | sed 's/ \[.*\]//')
    if [[ "$DELAY" -ge 172800 ]]; then
        pass "Timelock minDelay = ${DELAY}s (>= 48h)"
    else
        fail "Timelock minDelay = ${DELAY}s (MUST be >= 172800s / 48h)"
    fi
else
    fail "TIMELOCK address not set"
fi

# ---------------------------------------------------------------------------
# 7. MorphoAdapter — FAIL if morpho() == deployer (placeholder)
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[7/10] MorphoAdapter Configuration${NC}"

if [[ -n "$MORPHO_ADAPTER" ]]; then
    ADAPTER_MORPHO=$(cast call "$MORPHO_ADAPTER" "morpho()(address)" --rpc-url "$RPC" 2>/dev/null || echo "")
    DEPLOYER_ADDRESS_CHECK=$(cast wallet address "$DEPLOYER_PRIVATE_KEY" 2>/dev/null || echo "")

    if [[ -n "$ADAPTER_MORPHO" ]]; then
        if [[ -n "$DEPLOYER_ADDRESS_CHECK" ]] && [[ "$(echo "$ADAPTER_MORPHO" | tr '[:upper:]' '[:lower:]')" == "$(echo "$DEPLOYER_ADDRESS_CHECK" | tr '[:upper:]' '[:lower:]')" ]]; then
            fail "MorphoAdapter.morpho() = deployer EOA (placeholder, not real Morpho)"
        else
            pass "MorphoAdapter.morpho() = $ADAPTER_MORPHO"
        fi
    else
        fail "Cannot read MorphoAdapter.morpho()"
    fi
else
    fail "MORPHO_ADAPTER address not set"
fi

# ---------------------------------------------------------------------------
# 8. Oracle price check — FAIL if getOraclePrice(WETH) reverts or out of range
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[8/10] Oracle Price Check${NC}"

WETH_ADDR="${WETH_ADDRESS:-}"
if [[ -n "$MORPHO_ADAPTER" ]] && [[ -n "$WETH_ADDR" ]]; then
    PRICE_RAW=$(cast call "$MORPHO_ADAPTER" "getOraclePrice(address)(uint256)" "$WETH_ADDR" --rpc-url "$RPC" 2>/dev/null || echo "REVERT")
    PRICE=$(echo "$PRICE_RAW" | sed 's/ \[.*\]//')
    if [[ "$PRICE" == "REVERT" ]]; then
        fail "getOraclePrice(WETH) reverted — oracle not configured or stale"
    else
        # Convert from 18 decimals to human-readable USD
        PRICE_USD=$(awk "BEGIN { printf \"%.2f\", $PRICE / 1e18 }" 2>/dev/null || echo "0")
        echo "  ETH price: \$$PRICE_USD"

        # Sanity range: $100 - $100,000
        MIN_PRICE="100000000000000000000"   # 100e18
        MAX_PRICE="100000000000000000000000" # 100000e18
        if awk "BEGIN { exit !($PRICE >= $MIN_PRICE && $PRICE <= $MAX_PRICE) }"; then
            pass "ETH price \$$PRICE_USD in sanity range (\$100–\$100k)"
        else
            fail "ETH price \$$PRICE_USD outside sanity range (\$100–\$100k)"
        fi
    fi
else
    if [[ -z "$WETH_ADDR" ]]; then
        warn "WETH_ADDRESS not set, skipping oracle price check"
    else
        fail "MORPHO_ADAPTER address not set"
    fi
fi

# ---------------------------------------------------------------------------
# 9. Adapter registration
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[9/10] Adapter Registration${NC}"

if [[ -n "$PRIVACY_VAULT" ]]; then
    ADAPTER_0=$(cast call "$PRIVACY_VAULT" "adapters(uint256)(address)" 0 --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$ADAPTER_0" ]] && [[ "$ADAPTER_0" != "0x0000000000000000000000000000000000000000" ]]; then
        pass "Adapter[0] = $ADAPTER_0"
    else
        fail "No adapter registered at protocol ID 0"
    fi
else
    fail "Cannot check adapters (vault address not set)"
fi

# ---------------------------------------------------------------------------
# 10. Denominations (optional)
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[10/10] Denominations${NC}"

if [[ -n "${TOKEN_ADDRESS:-}" ]] && [[ -n "$PRIVACY_VAULT" ]]; then
    for denom in "100000000000000000" "1000000000000000000" "10000000000000000000" "100000000000000000000"; do
        ALLOWED=$(cast call "$PRIVACY_VAULT" "allowedDenominations(address,uint256)(bool)" "$TOKEN_ADDRESS" "$denom" --rpc-url "$RPC" 2>/dev/null || echo "")
        DENOM_ETH=$(cast from-wei "$denom" 2>/dev/null || echo "$denom")
        if [[ "$ALLOWED" == "true" ]]; then
            pass "Denomination $DENOM_ETH: allowed"
        else
            warn "Denomination $DENOM_ETH: not allowed"
        fi
    done
else
    warn "TOKEN_ADDRESS not set, skipping denomination checks"
fi

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo ""
echo -e "${BLUE}=== Mainnet Health Check Summary ===${NC}"
echo -e "  ${GREEN}PASS: $PASS${NC}  ${RED}FAIL: $FAIL${NC}  ${YELLOW}WARN: $WARN${NC}"
echo ""

if [[ $FAIL -gt 0 ]]; then
    echo -e "${RED}Mainnet health check FAILED ($FAIL failures)${NC}"
    exit 1
else
    echo -e "${GREEN}Mainnet health check PASSED${NC}"
    exit 0
fi
