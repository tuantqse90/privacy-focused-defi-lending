#!/usr/bin/env bash
# =============================================================================
# start-mainnet-services.sh — Start backend services for Monad mainnet
# =============================================================================
# Usage:
#   ./scripts/start-mainnet-services.sh          # Start all services
#   ./scripts/start-mainnet-services.sh --down    # Stop all services
#
# Reads contract addresses from deployments/monad-mainnet-latest.json or
# environment variables. Starts Docker Compose with the mainnet override.
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SERVICES_DIR="$PROJECT_ROOT/services"
DEPLOYMENTS_DIR="$PROJECT_ROOT/deployments"
ARTIFACT="$DEPLOYMENTS_DIR/monad-mainnet-latest.json"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Handle --down flag
if [[ "${1:-}" == "--down" ]]; then
    echo -e "${YELLOW}Stopping mainnet services...${NC}"
    cd "$SERVICES_DIR"
    docker compose -f docker-compose.yml -f docker-compose.mainnet.yml down
    echo -e "${GREEN}Services stopped.${NC}"
    exit 0
fi

echo -e "${RED}=== Starting MAINNET Services ===${NC}"

# ---------------------------------------------------------------------------
# Load contract addresses
# ---------------------------------------------------------------------------
if [[ -f "$ARTIFACT" ]]; then
    echo "Loading addresses from $ARTIFACT"
    export PRIVACY_VAULT_ADDRESS=$(jq -r '.contracts.PrivacyVault // empty' "$ARTIFACT")
    export POSITION_MANAGER_ADDRESS=$(jq -r '.contracts.PositionManager // empty' "$ARTIFACT")
    export RELAYER_ADDRESS=$(jq -r '.contracts.Relayer // empty' "$ARTIFACT")
    echo "  PrivacyVault:    $PRIVACY_VAULT_ADDRESS"
    echo "  PositionManager: $POSITION_MANAGER_ADDRESS"
    echo "  Relayer:         $RELAYER_ADDRESS"
else
    echo -e "${YELLOW}No deployment artifact found at $ARTIFACT${NC}"
    echo "Using environment variables (PRIVACY_VAULT_ADDRESS, etc.)"
fi

# Check required env vars
if [[ -z "${MONAD_MAINNET_RPC_URL:-}" ]]; then
    echo -e "${RED}ERROR: MONAD_MAINNET_RPC_URL not set${NC}"
    exit 1
fi

if [[ -z "${PRIVACY_VAULT_ADDRESS:-}" ]]; then
    echo -e "${RED}ERROR: PRIVACY_VAULT_ADDRESS not set (deploy contracts first)${NC}"
    exit 1
fi

if [[ -z "${MONAD_CHAIN_ID:-}" ]]; then
    echo -e "${YELLOW}MONAD_CHAIN_ID not set, defaulting to chain ID from RPC...${NC}"
    export MONAD_CHAIN_ID=$(cast chain-id --rpc-url "$MONAD_MAINNET_RPC_URL" 2>/dev/null || echo "")
    if [[ -z "$MONAD_CHAIN_ID" ]]; then
        echo -e "${RED}ERROR: Cannot determine chain ID${NC}"
        exit 1
    fi
    echo "  Chain ID: $MONAD_CHAIN_ID"
fi

# Export defaults for optional vars
export RELAYER_PRIVATE_KEY="${RELAYER_PRIVATE_KEY:-}"
export LIQUIDATION_BOT_PRIVATE_KEY="${LIQUIDATION_BOT_PRIVATE_KEY:-}"

# ---------------------------------------------------------------------------
# Start services
# ---------------------------------------------------------------------------
echo ""
echo -e "${YELLOW}Starting Docker Compose (mainnet mode)...${NC}"

cd "$SERVICES_DIR"
docker compose -f docker-compose.yml -f docker-compose.mainnet.yml up -d

echo ""
echo -e "${YELLOW}Waiting for services to be healthy...${NC}"

# Wait for health endpoints
MAX_WAIT=60
for port_label in "8001:indexer" "8000:relayer" "8002:liquidation-bot"; do
    port="${port_label%%:*}"
    label="${port_label##*:}"
    elapsed=0
    while [[ $elapsed -lt $MAX_WAIT ]]; do
        if curl -sf "http://localhost:$port/health" > /dev/null 2>&1; then
            echo -e "  ${GREEN}$label (port $port): healthy${NC}"
            break
        fi
        sleep 2
        elapsed=$((elapsed + 2))
    done
    if [[ $elapsed -ge $MAX_WAIT ]]; then
        echo -e "  ${YELLOW}$label (port $port): not responding after ${MAX_WAIT}s (may still be starting)${NC}"
    fi
done

echo ""
echo -e "${GREEN}=== Mainnet services started ===${NC}"
echo ""
echo "Service endpoints:"
echo "  Relayer:         http://localhost:8000"
echo "  Indexer:         http://localhost:8001"
echo "  Liquidation Bot: http://localhost:8002"
echo ""
echo "Logs: cd services && docker compose -f docker-compose.yml -f docker-compose.mainnet.yml logs -f"
echo "Stop: ./scripts/start-mainnet-services.sh --down"
