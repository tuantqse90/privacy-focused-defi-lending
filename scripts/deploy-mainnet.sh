#!/usr/bin/env bash
# =============================================================================
# deploy-mainnet.sh — Deploy ZK Privacy Middleware to Monad mainnet
# =============================================================================
# Usage:
#   ./scripts/deploy-mainnet.sh              # Full broadcast deployment
#   ./scripts/deploy-mainnet.sh --dry-run    # Simulate without broadcasting
#   ./scripts/deploy-mainnet.sh --verify     # Deploy + verify on explorer
#   ./scripts/deploy-mainnet.sh --yes        # Skip confirmation prompt
#
# Required env vars:
#   MONAD_MAINNET_RPC_URL  — Monad mainnet RPC endpoint
#   DEPLOYER_PRIVATE_KEY   — Funded deployer private key (with 0x prefix)
#   MORPHO_POOL_ADDRESS    — Morpho V2 pool address (REQUIRED for mainnet)
#
# Optional env vars:
#   TOKEN_ADDRESS          — ERC20 token for denominations (skip if unset)
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CONTRACTS_DIR="$PROJECT_ROOT/contracts"
DEPLOYMENTS_DIR="$PROJECT_ROOT/deployments"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

DRY_RUN=false
VERIFY=false
SKIP_CONFIRM=false

# Parse flags
for arg in "$@"; do
    case $arg in
        --dry-run) DRY_RUN=true ;;
        --verify) VERIFY=true ;;
        --yes) SKIP_CONFIRM=true ;;
        --help|-h)
            echo "Usage: $0 [--dry-run] [--verify] [--yes]"
            echo "  --dry-run   Simulate deployment without broadcasting"
            echo "  --verify    Verify contracts on explorer after deployment"
            echo "  --yes       Skip confirmation prompt"
            exit 0
            ;;
        *) echo -e "${RED}Unknown argument: $arg${NC}"; exit 1 ;;
    esac
done

echo -e "${RED}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${RED}║          MONAD MAINNET DEPLOYMENT — PRODUCTION             ║${NC}"
echo -e "${RED}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""

# ---------------------------------------------------------------------------
# Pre-flight checks
# ---------------------------------------------------------------------------
echo -e "${YELLOW}[1/6] Pre-flight checks...${NC}"

# Required env vars
if [[ -z "${MONAD_MAINNET_RPC_URL:-}" ]]; then
    echo -e "${RED}ERROR: MONAD_MAINNET_RPC_URL not set${NC}"
    exit 1
fi

if [[ -z "${DEPLOYER_PRIVATE_KEY:-}" ]]; then
    echo -e "${RED}ERROR: DEPLOYER_PRIVATE_KEY not set${NC}"
    exit 1
fi

if [[ -z "${MORPHO_POOL_ADDRESS:-}" ]]; then
    echo -e "${RED}ERROR: MORPHO_POOL_ADDRESS not set (required for mainnet)${NC}"
    exit 1
fi

# Ensure DEPLOYER_PRIVATE_KEY has 0x prefix
if [[ ! "$DEPLOYER_PRIVATE_KEY" == 0x* ]]; then
    export DEPLOYER_PRIVATE_KEY="0x${DEPLOYER_PRIVATE_KEY}"
fi

# Force circuit verifier deployment on mainnet
export DEPLOY_CIRCUIT_VERIFIERS=true

# Check verifiers-compiled/verifiers.json exists
VERIFIERS_JSON="$CONTRACTS_DIR/verifiers-compiled/verifiers.json"
if [[ ! -f "$VERIFIERS_JSON" ]]; then
    echo -e "${RED}ERROR: $VERIFIERS_JSON not found. Run 'nargo compile && bb prove' first.${NC}"
    exit 1
fi
echo "  Verifiers JSON: found"

# Check forge + cast + jq
for cmd in forge cast jq; do
    if ! command -v "$cmd" &> /dev/null; then
        echo -e "${RED}ERROR: $cmd not found${NC}"
        exit 1
    fi
done

echo "  Forge: $(forge --version | head -1)"
echo "  RPC:   $MONAD_MAINNET_RPC_URL"

# Check deployer balance
DEPLOYER_ADDRESS=$(cast wallet address "$DEPLOYER_PRIVATE_KEY" 2>/dev/null || echo "")
if [[ -z "$DEPLOYER_ADDRESS" ]]; then
    echo -e "${RED}ERROR: Invalid DEPLOYER_PRIVATE_KEY${NC}"
    exit 1
fi

BALANCE_WEI=$(cast balance "$DEPLOYER_ADDRESS" --rpc-url "$MONAD_MAINNET_RPC_URL" 2>/dev/null || echo "0")
BALANCE_ETH=$(cast from-wei "$BALANCE_WEI" 2>/dev/null || echo "0")
echo "  Deployer: $DEPLOYER_ADDRESS"
echo "  Balance:  $BALANCE_ETH MON"

# Check minimum balance (2 MON for mainnet)
MIN_BALANCE="2000000000000000000"
if awk "BEGIN { exit !($BALANCE_WEI < $MIN_BALANCE) }" && [[ "$DRY_RUN" == false ]]; then
    echo -e "${RED}ERROR: Insufficient balance. Need at least 2 MON for mainnet deployment.${NC}"
    exit 1
fi

# Check chain ID
CHAIN_ID=$(cast chain-id --rpc-url "$MONAD_MAINNET_RPC_URL" 2>/dev/null || echo "0")
echo "  Chain ID: $CHAIN_ID"

echo -e "${GREEN}  Pre-flight checks passed.${NC}"
echo ""

# ---------------------------------------------------------------------------
# Confirmation prompt
# ---------------------------------------------------------------------------
if [[ "$DRY_RUN" == false ]] && [[ "$SKIP_CONFIRM" == false ]]; then
    echo -e "${RED}WARNING: You are about to deploy to MAINNET.${NC}"
    echo -e "${RED}This will spend real MON tokens and cannot be undone.${NC}"
    echo ""
    read -r -p "Deploy to MAINNET? (y/N) " confirm
    if [[ "$confirm" != "y" ]] && [[ "$confirm" != "Y" ]]; then
        echo "Aborted."
        exit 0
    fi
    echo ""
fi

# ---------------------------------------------------------------------------
# Build contracts
# ---------------------------------------------------------------------------
echo -e "${YELLOW}[2/6] Building contracts...${NC}"
cd "$CONTRACTS_DIR"
forge build --sizes 2>&1 | tail -5
echo -e "${GREEN}  Build complete.${NC}"
echo ""

# ---------------------------------------------------------------------------
# Deploy
# ---------------------------------------------------------------------------
echo -e "${YELLOW}[3/6] Deploying contracts...${NC}"

FORGE_ARGS=(
    "script" "script/DeployUpgradeable.s.sol"
    "--rpc-url" "$MONAD_MAINNET_RPC_URL"
    "--slow"
    "-vvv"
)

if [[ "$DRY_RUN" == false ]]; then
    FORGE_ARGS+=("--broadcast")
else
    echo -e "${YELLOW}  DRY RUN — no transactions will be broadcast${NC}"
fi

if [[ "$VERIFY" == true ]]; then
    FORGE_ARGS+=("--verify")
fi

# Run forge script and capture output
DEPLOY_OUTPUT=$(forge "${FORGE_ARGS[@]}" 2>&1) || {
    echo -e "${RED}ERROR: Deployment failed${NC}"
    echo "$DEPLOY_OUTPUT" | tail -30
    exit 1
}

echo "$DEPLOY_OUTPUT" | tail -20
echo -e "${GREEN}  Deployment transaction(s) sent.${NC}"
echo ""

# ---------------------------------------------------------------------------
# Parse addresses from output
# ---------------------------------------------------------------------------
echo -e "${YELLOW}[4/6] Parsing deployed addresses...${NC}"

# Parse addresses from console.log output
parse_address() {
    local name=$1
    echo "$DEPLOY_OUTPUT" | grep -oE "${name}:[[:space:]]+0x[0-9a-fA-F]{40}" | head -1 | grep -oE '0x[0-9a-fA-F]{40}'
}

ZK_VERIFIER=$(parse_address "ZKVerifier")
VAULT_IMPL=$(parse_address "VaultImplementation")
PM_IMPL=$(parse_address "PMImplementation")
PRIVACY_VAULT=$(parse_address "PrivacyVault")
POSITION_MANAGER=$(parse_address "PositionManager")
RELAYER=$(parse_address "Relayer")
MORPHO_ADAPTER=$(parse_address "MorphoAdapter")
TIMELOCK=$(parse_address "TimelockController")
LIQ_KEY_REG=$(parse_address "LiquidationKeyRegistry")
VIEW_KEY_REG=$(parse_address "ViewKeyRegistry")

# Verify we got the critical addresses
MISSING=""
[[ -z "$ZK_VERIFIER" ]] && MISSING="$MISSING ZKVerifier"
[[ -z "$PRIVACY_VAULT" ]] && MISSING="$MISSING PrivacyVault"
[[ -z "$POSITION_MANAGER" ]] && MISSING="$MISSING PositionManager"
[[ -z "$RELAYER" ]] && MISSING="$MISSING Relayer"

if [[ -n "$MISSING" ]]; then
    # Try parsing from broadcast JSON as fallback
    BROADCAST_FILE="$CONTRACTS_DIR/broadcast/DeployUpgradeable.s.sol/${CHAIN_ID}/run-latest.json"
    if [[ ! -f "$BROADCAST_FILE" ]]; then
        BROADCAST_FILE="$CONTRACTS_DIR/broadcast/DeployUpgradeable.s.sol/${CHAIN_ID}/dry-run/run-latest.json"
    fi
    if [[ -f "$BROADCAST_FILE" ]]; then
        echo "  Parsing from broadcast JSON: $BROADCAST_FILE"
        _jq_addr() {
            jq -r "[.transactions[] | select(.contractName == \"$1\")] | last | .contractAddress // empty" "$BROADCAST_FILE" 2>/dev/null || echo ""
        }
        [[ -z "$ZK_VERIFIER" ]] && ZK_VERIFIER=$(_jq_addr "ZKVerifier")
        [[ -z "$VAULT_IMPL" ]] && VAULT_IMPL=$(_jq_addr "PrivacyVaultUpgradeable")
        [[ -z "$PM_IMPL" ]] && PM_IMPL=$(_jq_addr "PositionManagerUpgradeable")
        if [[ -z "$PRIVACY_VAULT" ]] || [[ -z "$POSITION_MANAGER" ]]; then
            PROXY_ADDRS=$(jq -r '[.transactions[] | select(.contractName == "ERC1967Proxy")] | .[0].contractAddress // empty, .[1].contractAddress // empty' "$BROADCAST_FILE" 2>/dev/null || echo "")
            VAULT_PROXY=$(echo "$PROXY_ADDRS" | head -1)
            PM_PROXY=$(echo "$PROXY_ADDRS" | tail -1)
            [[ -z "$PRIVACY_VAULT" ]] && PRIVACY_VAULT="$VAULT_PROXY"
            [[ -z "$POSITION_MANAGER" ]] && POSITION_MANAGER="$PM_PROXY"
        fi
        [[ -z "$RELAYER" ]] && RELAYER=$(_jq_addr "Relayer")
        [[ -z "$MORPHO_ADAPTER" ]] && MORPHO_ADAPTER=$(_jq_addr "MorphoAdapter")
        [[ -z "$TIMELOCK" ]] && TIMELOCK=$(_jq_addr "TimelockController")
        [[ -z "$LIQ_KEY_REG" ]] && LIQ_KEY_REG=$(_jq_addr "LiquidationKeyRegistry")
        [[ -z "$VIEW_KEY_REG" ]] && VIEW_KEY_REG=$(_jq_addr "ViewKeyRegistry")
    fi
fi

# Final validation
MISSING=""
[[ -z "$PRIVACY_VAULT" ]] && MISSING="$MISSING PrivacyVault"
[[ -z "$POSITION_MANAGER" ]] && MISSING="$MISSING PositionManager"
[[ -z "$ZK_VERIFIER" ]] && MISSING="$MISSING ZKVerifier"

if [[ -n "$MISSING" ]] && [[ "$DRY_RUN" == false ]]; then
    echo -e "${RED}ERROR: Could not parse addresses for:$MISSING${NC}"
    exit 1
fi

echo "  ZKVerifier:             ${ZK_VERIFIER:-N/A}"
echo "  VaultImplementation:    ${VAULT_IMPL:-N/A}"
echo "  PMImplementation:       ${PM_IMPL:-N/A}"
echo "  PrivacyVault (proxy):   ${PRIVACY_VAULT:-N/A}"
echo "  PositionManager (proxy):${POSITION_MANAGER:-N/A}"
echo "  Relayer:                ${RELAYER:-N/A}"
echo "  MorphoAdapter:          ${MORPHO_ADAPTER:-N/A}"
echo "  TimelockController:     ${TIMELOCK:-N/A}"
echo "  LiquidationKeyRegistry: ${LIQ_KEY_REG:-N/A}"
echo "  ViewKeyRegistry:        ${VIEW_KEY_REG:-N/A}"
echo ""

# ---------------------------------------------------------------------------
# Post-deploy verification
# ---------------------------------------------------------------------------
echo -e "${YELLOW}[5/6] Post-deploy verification...${NC}"

if [[ "$DRY_RUN" == false ]]; then
    # Verify all circuit verifiers are set
    ALL_SET=$(cast call "$ZK_VERIFIER" "allCircuitVerifiersSet()(bool)" --rpc-url "$MONAD_MAINNET_RPC_URL" 2>/dev/null || echo "")
    if [[ "$ALL_SET" == "true" ]]; then
        echo -e "  ${GREEN}[PASS] allCircuitVerifiersSet() = true${NC}"
    else
        echo -e "  ${RED}[FAIL] allCircuitVerifiersSet() = false — circuit verifiers not deployed!${NC}"
        exit 1
    fi

    # Verify MorphoAdapter.morpho() matches MORPHO_POOL_ADDRESS
    if [[ -n "$MORPHO_ADAPTER" ]]; then
        ADAPTER_MORPHO=$(cast call "$MORPHO_ADAPTER" "morpho()(address)" --rpc-url "$MONAD_MAINNET_RPC_URL" 2>/dev/null || echo "")
        if [[ "$(echo "$ADAPTER_MORPHO" | tr '[:upper:]' '[:lower:]')" == "$(echo "$MORPHO_POOL_ADDRESS" | tr '[:upper:]' '[:lower:]')" ]]; then
            echo -e "  ${GREEN}[PASS] MorphoAdapter.morpho() = $MORPHO_POOL_ADDRESS${NC}"
        else
            echo -e "  ${RED}[FAIL] MorphoAdapter.morpho() = $ADAPTER_MORPHO (expected $MORPHO_POOL_ADDRESS)${NC}"
            exit 1
        fi
    fi
else
    echo -e "${YELLOW}  DRY RUN — skipping post-deploy verification${NC}"
fi

echo ""

# ---------------------------------------------------------------------------
# Write deployment artifact
# ---------------------------------------------------------------------------
echo -e "${YELLOW}[6/6] Writing deployment artifact...${NC}"

mkdir -p "$DEPLOYMENTS_DIR"
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
ARTIFACT_NAME="monad-mainnet-$(date -u +"%Y%m%d-%H%M%S").json"
ARTIFACT_PATH="$DEPLOYMENTS_DIR/$ARTIFACT_NAME"
LATEST_LINK="$DEPLOYMENTS_DIR/monad-mainnet-latest.json"

if [[ "$DRY_RUN" == true ]]; then
    echo -e "${YELLOW}  DRY RUN — skipping artifact write${NC}"
else
    cat > "$ARTIFACT_PATH" <<ARTIFACT_EOF
{
  "network": "monad-mainnet",
  "chain_id": $CHAIN_ID,
  "timestamp": "$TIMESTAMP",
  "deployer": "$DEPLOYER_ADDRESS",
  "contracts": {
    "ZKVerifier": "${ZK_VERIFIER:-}",
    "VaultImplementation": "${VAULT_IMPL:-}",
    "PMImplementation": "${PM_IMPL:-}",
    "PrivacyVault": "${PRIVACY_VAULT:-}",
    "PositionManager": "${POSITION_MANAGER:-}",
    "Relayer": "${RELAYER:-}",
    "MorphoAdapter": "${MORPHO_ADAPTER:-}",
    "TimelockController": "${TIMELOCK:-}",
    "LiquidationKeyRegistry": "${LIQ_KEY_REG:-}",
    "ViewKeyRegistry": "${VIEW_KEY_REG:-}"
  }
}
ARTIFACT_EOF

    # Create/update symlink to latest
    ln -sf "$ARTIFACT_NAME" "$LATEST_LINK"

    echo -e "${GREEN}  Artifact written: $ARTIFACT_PATH${NC}"
    echo "  Symlink: $LATEST_LINK -> $ARTIFACT_NAME"
fi

echo ""
echo -e "${GREEN}=== Mainnet Deployment complete ===${NC}"
echo ""
echo "Next steps:"
echo "  1. Run health check:  ./scripts/healthcheck-mainnet.sh"
echo "  2. Configure oracle feeds: setOracle(WETH, CHAINLINK_ETH_USD_FEED)"
echo "  3. Set denominations:  setAllowedDenomination(TOKEN, amount, true)"
echo "  4. Start services:     update .env.mainnet with addresses, docker compose up"
