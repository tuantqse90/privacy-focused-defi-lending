#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SUBGRAPH_DIR="$(dirname "$SCRIPT_DIR")"
SUBGRAPH_NAME="${SUBGRAPH_NAME:-shadowlend-subgraph}"

usage() {
  echo "Usage: $0 [--local | --studio] [--create]"
  echo ""
  echo "Options:"
  echo "  --local    Deploy to local Graph Node (http://localhost:8020/)"
  echo "  --studio   Deploy to Subgraph Studio"
  echo "  --create   Create the subgraph before deploying (local only)"
  echo ""
  echo "Environment:"
  echo "  GRAPH_NODE_URL   Local Graph Node admin URL (default: http://localhost:8020/)"
  echo "  SUBGRAPH_NAME    Subgraph name (default: shadowlend-subgraph)"
  echo "  DEPLOY_KEY       Studio deploy key (required for --studio)"
  exit 1
}

MODE=""
CREATE=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --local)  MODE="local";  shift ;;
    --studio) MODE="studio"; shift ;;
    --create) CREATE=true;   shift ;;
    -h|--help) usage ;;
    *) echo "Unknown option: $1"; usage ;;
  esac
done

if [[ -z "$MODE" ]]; then
  echo "Error: specify --local or --studio"
  usage
fi

cd "$SUBGRAPH_DIR"

echo "==> Installing dependencies..."
npm install

echo "==> Running codegen..."
npx graph codegen

echo "==> Building subgraph..."
npx graph build

if [[ "$MODE" == "local" ]]; then
  GRAPH_NODE_URL="${GRAPH_NODE_URL:-http://localhost:8020/}"

  if [[ "$CREATE" == true ]]; then
    echo "==> Creating subgraph on local node..."
    npx graph create --node "$GRAPH_NODE_URL" "$SUBGRAPH_NAME"
  fi

  echo "==> Deploying to local Graph Node at $GRAPH_NODE_URL..."
  npx graph deploy --node "$GRAPH_NODE_URL" \
    --ipfs http://localhost:5001 \
    "$SUBGRAPH_NAME" \
    --version-label "v$(date +%Y%m%d%H%M%S)"

elif [[ "$MODE" == "studio" ]]; then
  if [[ -z "${DEPLOY_KEY:-}" ]]; then
    echo "Error: DEPLOY_KEY env var required for Studio deployment"
    exit 1
  fi

  echo "==> Authenticating with Subgraph Studio..."
  npx graph auth --studio "$DEPLOY_KEY"

  echo "==> Deploying to Subgraph Studio..."
  npx graph deploy "$SUBGRAPH_NAME" --studio
fi

echo "==> Done!"
