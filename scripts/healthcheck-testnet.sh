#!/usr/bin/env bash
# =============================================================================
# healthcheck-testnet.sh — Post-deployment health check for Monad testnet
# =============================================================================
# Uses `cast call` (no Python dependency) to verify all contracts are deployed
# and configured correctly.
#
# Usage:
#   ./scripts/healthcheck-testnet.sh
#
# Required env vars:
#   MONAD_RPC_URL — Monad testnet RPC endpoint
#
# Reads contract addresses from deployments/monad-testnet-latest.json or
# individual env vars (PRIVACY_VAULT_ADDRESS, etc.).
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ARTIFACT="$PROJECT_ROOT/deployments/monad-testnet-latest.json"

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
if [[ -z "${MONAD_RPC_URL:-}" ]]; then
    echo -e "${RED}ERROR: MONAD_RPC_URL not set${NC}"
    exit 1
fi

RPC="$MONAD_RPC_URL"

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
    VAULT_IMPL=$(jq -r '.contracts.VaultImplementation // empty' "$ARTIFACT")
    PM_IMPL=$(jq -r '.contracts.PMImplementation // empty' "$ARTIFACT")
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
    VAULT_IMPL="${VAULT_IMPLEMENTATION_ADDRESS:-}"
    PM_IMPL="${PM_IMPLEMENTATION_ADDRESS:-}"
fi

echo ""
echo -e "${BLUE}=== Monad Testnet Health Check ===${NC}"
echo ""

# ---------------------------------------------------------------------------
# 1. RPC connectivity + chain ID
# ---------------------------------------------------------------------------
echo -e "${YELLOW}[1/8] RPC Connectivity${NC}"

CHAIN_ID=$(cast chain-id --rpc-url "$RPC" 2>/dev/null || echo "0")
if [[ "$CHAIN_ID" == "10143" ]]; then
    pass "Chain ID = 10143 (Monad testnet)"
elif [[ "$CHAIN_ID" == "0" ]]; then
    fail "Cannot connect to RPC at $RPC"
else
    warn "Chain ID = $CHAIN_ID (expected 10143)"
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
echo -e "${YELLOW}[2/8] Contract Bytecode${NC}"

check_bytecode() {
    local name=$1
    local addr=$2
    if [[ -z "$addr" ]]; then
        warn "$name: address not set"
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
# 3. Vault configuration
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[3/8] PrivacyVault Configuration${NC}"

if [[ -n "$PRIVACY_VAULT" ]]; then
    # zkVerifier() → address
    VAULT_VERIFIER=$(cast call "$PRIVACY_VAULT" "zkVerifier()(address)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$VAULT_VERIFIER" ]] && [[ "$VAULT_VERIFIER" != "0x0000000000000000000000000000000000000000" ]]; then
        pass "Vault.zkVerifier = $VAULT_VERIFIER"
    else
        fail "Vault.zkVerifier not set"
    fi

    # positionManager() → address
    VAULT_PM=$(cast call "$PRIVACY_VAULT" "positionManager()(address)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$VAULT_PM" ]] && [[ "$VAULT_PM" != "0x0000000000000000000000000000000000000000" ]]; then
        pass "Vault.positionManager = $VAULT_PM"
    else
        fail "Vault.positionManager not set"
    fi

    # owner() → address (should be timelock)
    VAULT_OWNER=$(cast call "$PRIVACY_VAULT" "owner()(address)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$VAULT_OWNER" ]]; then
        if [[ -n "$TIMELOCK" ]] && [[ "$(echo "$VAULT_OWNER" | tr '[:upper:]' '[:lower:]')" == "$(echo "$TIMELOCK" | tr '[:upper:]' '[:lower:]')" ]]; then
            pass "Vault.owner = TimelockController"
        else
            warn "Vault.owner = $VAULT_OWNER (expected TimelockController: $TIMELOCK)"
        fi
    else
        fail "Cannot read Vault.owner"
    fi

    # paused() → bool
    VAULT_PAUSED=$(cast call "$PRIVACY_VAULT" "paused()(bool)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ "$VAULT_PAUSED" == "false" ]]; then
        pass "Vault.paused = false"
    elif [[ "$VAULT_PAUSED" == "true" ]]; then
        warn "Vault.paused = true (contract is paused!)"
    else
        fail "Cannot read Vault.paused"
    fi
else
    fail "PRIVACY_VAULT address not set, skipping vault checks"
fi

# ---------------------------------------------------------------------------
# 4. PositionManager configuration
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[4/8] PositionManager Configuration${NC}"

if [[ -n "$POSITION_MANAGER" ]]; then
    # nextLeafIndex() → uint256
    NEXT_LEAF=$(cast call "$POSITION_MANAGER" "nextLeafIndex()(uint256)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$NEXT_LEAF" ]]; then
        pass "PM.nextLeafIndex = $NEXT_LEAF"
    else
        fail "Cannot read PM.nextLeafIndex"
    fi

    # getRoot() → bytes32
    CURRENT_ROOT=$(cast call "$POSITION_MANAGER" "getRoot()(bytes32)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$CURRENT_ROOT" ]] && [[ "$CURRENT_ROOT" != "0x0000000000000000000000000000000000000000000000000000000000000000" ]]; then
        pass "PM.currentRoot = ${CURRENT_ROOT:0:18}..."
    else
        fail "PM.currentRoot is zero or unreadable"
    fi

    # owner() → address
    PM_OWNER=$(cast call "$POSITION_MANAGER" "owner()(address)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$PM_OWNER" ]]; then
        if [[ -n "$TIMELOCK" ]] && [[ "$(echo "$PM_OWNER" | tr '[:upper:]' '[:lower:]')" == "$(echo "$TIMELOCK" | tr '[:upper:]' '[:lower:]')" ]]; then
            pass "PM.owner = TimelockController"
        else
            warn "PM.owner = $PM_OWNER (expected TimelockController: $TIMELOCK)"
        fi
    else
        fail "Cannot read PM.owner"
    fi
else
    fail "POSITION_MANAGER address not set, skipping PM checks"
fi

# ---------------------------------------------------------------------------
# 5. Relayer configuration
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[5/8] Relayer Configuration${NC}"

if [[ -n "$RELAYER" ]]; then
    RELAYER_VAULT=$(cast call "$RELAYER" "vault()(address)" --rpc-url "$RPC" 2>/dev/null || echo "")
    if [[ -n "$RELAYER_VAULT" ]] && [[ -n "$PRIVACY_VAULT" ]]; then
        if [[ "$(echo "$RELAYER_VAULT" | tr '[:upper:]' '[:lower:]')" == "$(echo "$PRIVACY_VAULT" | tr '[:upper:]' '[:lower:]')" ]]; then
            pass "Relayer.vault = PrivacyVault proxy"
        else
            fail "Relayer.vault = $RELAYER_VAULT (expected $PRIVACY_VAULT)"
        fi
    elif [[ -n "$RELAYER_VAULT" ]]; then
        pass "Relayer.vault = $RELAYER_VAULT"
    else
        fail "Cannot read Relayer.vault"
    fi
else
    fail "RELAYER address not set, skipping relayer checks"
fi

# ---------------------------------------------------------------------------
# 6. Adapter registration
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[6/8] Adapter Registration${NC}"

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
# 7. Verification key presence
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[7/8] Verification Keys${NC}"

if [[ -n "$ZK_VERIFIER" ]]; then
    for circuit_id in 0 1 2 3 4; do
        CIRCUIT_NAMES=("deposit" "borrow" "repay" "withdraw" "liquidate")
        VK=$(cast call "$ZK_VERIFIER" "verificationKeys(uint256)(bytes)" "$circuit_id" --rpc-url "$RPC" 2>/dev/null || echo "")
        if [[ -n "$VK" ]] && [[ "$VK" != "0x" ]]; then
            if [[ "$VK" == "0x00" ]] || [[ ${#VK} -le 6 ]]; then
                warn "VK[${circuit_id}] (${CIRCUIT_NAMES[$circuit_id]}): placeholder (0x00)"
            else
                pass "VK[${circuit_id}] (${CIRCUIT_NAMES[$circuit_id]}): set (${#VK} chars)"
            fi
        else
            fail "VK[${circuit_id}] (${CIRCUIT_NAMES[$circuit_id]}): not set"
        fi
    done
else
    fail "ZK_VERIFIER address not set, skipping VK checks"
fi

# ---------------------------------------------------------------------------
# 8. Denominations (optional)
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}[8/8] Denominations${NC}"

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
echo -e "${BLUE}=== Health Check Summary ===${NC}"
echo -e "  ${GREEN}PASS: $PASS${NC}  ${RED}FAIL: $FAIL${NC}  ${YELLOW}WARN: $WARN${NC}"
echo ""

if [[ $FAIL -gt 0 ]]; then
    echo -e "${RED}Health check FAILED ($FAIL failures)${NC}"
    exit 1
else
    echo -e "${GREEN}Health check PASSED${NC}"
    exit 0
fi
