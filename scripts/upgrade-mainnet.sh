#!/usr/bin/env bash
# =============================================================================
# upgrade-mainnet.sh — UUPS upgrade via TimelockController on Monad mainnet
# =============================================================================
# Usage:
#   ./scripts/upgrade-mainnet.sh schedule vault   # Schedule vault upgrade
#   ./scripts/upgrade-mainnet.sh schedule pm      # Schedule PM upgrade
#   ./scripts/upgrade-mainnet.sh execute vault    # Execute vault upgrade (after delay)
#   ./scripts/upgrade-mainnet.sh execute pm       # Execute PM upgrade (after delay)
#
# Required env vars:
#   MONAD_MAINNET_RPC_URL  — Monad mainnet RPC endpoint
#   DEPLOYER_PRIVATE_KEY   — Proposer/executor private key
#
# Reads TIMELOCK_ADDRESS and PROXY_ADDRESS from deployment artifact.
# The new implementation must be deployed separately first.
# NEW_IMPL_ADDRESS must be set in env.
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CONTRACTS_DIR="$PROJECT_ROOT/contracts"
ARTIFACT="$PROJECT_ROOT/deployments/monad-mainnet-latest.json"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Parse args
ACTION="${1:-}"
TARGET="${2:-}"

if [[ -z "$ACTION" ]] || [[ -z "$TARGET" ]]; then
    echo "Usage: $0 <schedule|execute> <vault|pm>"
    echo ""
    echo "  schedule vault   Schedule PrivacyVault proxy upgrade (starts 48h timer)"
    echo "  schedule pm      Schedule PositionManager proxy upgrade (starts 48h timer)"
    echo "  execute vault    Execute PrivacyVault upgrade (after timelock delay)"
    echo "  execute pm       Execute PositionManager upgrade (after timelock delay)"
    exit 1
fi

if [[ "$ACTION" != "schedule" ]] && [[ "$ACTION" != "execute" ]]; then
    echo -e "${RED}ERROR: Action must be 'schedule' or 'execute'${NC}"
    exit 1
fi

if [[ "$TARGET" != "vault" ]] && [[ "$TARGET" != "pm" ]]; then
    echo -e "${RED}ERROR: Target must be 'vault' or 'pm'${NC}"
    exit 1
fi

# Required env vars
if [[ -z "${MONAD_MAINNET_RPC_URL:-}" ]]; then
    echo -e "${RED}ERROR: MONAD_MAINNET_RPC_URL not set${NC}"
    exit 1
fi
if [[ -z "${DEPLOYER_PRIVATE_KEY:-}" ]]; then
    echo -e "${RED}ERROR: DEPLOYER_PRIVATE_KEY not set${NC}"
    exit 1
fi
if [[ -z "${NEW_IMPL_ADDRESS:-}" ]]; then
    echo -e "${RED}ERROR: NEW_IMPL_ADDRESS not set. Deploy the new implementation first.${NC}"
    echo "  forge create --rpc-url \$MONAD_MAINNET_RPC_URL --private-key \$DEPLOYER_PRIVATE_KEY src/PrivacyVaultUpgradeable.sol:PrivacyVaultUpgradeable"
    exit 1
fi

# Ensure key has 0x prefix
if [[ ! "$DEPLOYER_PRIVATE_KEY" == 0x* ]]; then
    export DEPLOYER_PRIVATE_KEY="0x${DEPLOYER_PRIVATE_KEY}"
fi

# Load addresses from artifact
if [[ -f "$ARTIFACT" ]]; then
    TIMELOCK_ADDRESS=$(jq -r '.contracts.TimelockController // empty' "$ARTIFACT")
    if [[ "$TARGET" == "vault" ]]; then
        PROXY_ADDRESS=$(jq -r '.contracts.PrivacyVault // empty' "$ARTIFACT")
    else
        PROXY_ADDRESS=$(jq -r '.contracts.PositionManager // empty' "$ARTIFACT")
    fi
else
    TIMELOCK_ADDRESS="${TIMELOCK_CONTROLLER_ADDRESS:-}"
    if [[ "$TARGET" == "vault" ]]; then
        PROXY_ADDRESS="${PRIVACY_VAULT_ADDRESS:-}"
    else
        PROXY_ADDRESS="${POSITION_MANAGER_ADDRESS:-}"
    fi
fi

if [[ -z "$TIMELOCK_ADDRESS" ]]; then
    echo -e "${RED}ERROR: TIMELOCK_ADDRESS not found${NC}"
    exit 1
fi
if [[ -z "$PROXY_ADDRESS" ]]; then
    echo -e "${RED}ERROR: PROXY_ADDRESS not found for target '$TARGET'${NC}"
    exit 1
fi

# Set phase
if [[ "$ACTION" == "schedule" ]]; then
    PHASE=1
else
    PHASE=2
fi

echo -e "${RED}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${RED}║          MONAD MAINNET UPGRADE — PRODUCTION                ║${NC}"
echo -e "${RED}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${BLUE}=== UUPS Upgrade: $ACTION $TARGET ===${NC}"
echo "  Proxy:          $PROXY_ADDRESS"
echo "  Timelock:       $TIMELOCK_ADDRESS"
echo "  New Impl:       $NEW_IMPL_ADDRESS"
echo "  Phase:          $PHASE ($ACTION)"
echo ""

# ---------------------------------------------------------------------------
# Mainnet safety confirmation
# ---------------------------------------------------------------------------
echo -e "${RED}WARNING: You are about to $ACTION a MAINNET upgrade.${NC}"
echo -e "${RED}This operation cannot be undone.${NC}"
echo ""
read -r -p "Proceed with '$ACTION $TARGET' on MAINNET? (y/N) " confirm
if [[ "$confirm" != "y" ]] && [[ "$confirm" != "Y" ]]; then
    echo "Aborted."
    exit 0
fi
echo ""

# Export for forge script
export TIMELOCK_ADDRESS
export PROXY_ADDRESS
export NEW_IMPL_ADDRESS
export UPGRADE_PHASE=$PHASE

cd "$CONTRACTS_DIR"

forge script script/UpgradeProxy.s.sol \
    --rpc-url "$MONAD_MAINNET_RPC_URL" \
    --broadcast \
    --slow \
    -vvv

if [[ "$ACTION" == "schedule" ]]; then
    echo ""
    echo -e "${GREEN}Upgrade scheduled. Execution available after timelock delay (48h).${NC}"
    echo ""
    echo "To execute after delay:"
    echo "  NEW_IMPL_ADDRESS=$NEW_IMPL_ADDRESS ./scripts/upgrade-mainnet.sh execute $TARGET"
else
    echo ""
    echo -e "${GREEN}Upgrade executed successfully.${NC}"
fi
