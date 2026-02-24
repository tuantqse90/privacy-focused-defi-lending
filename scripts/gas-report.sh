#!/usr/bin/env bash
# Gas benchmark report script for ZK Privacy Middleware
#
# Usage:
#   ./scripts/gas-report.sh              # Forge snapshot only
#   ./scripts/gas-report.sh --check      # CI regression check (5% tolerance)
#   ./scripts/gas-report.sh --anvil      # + Python Anvil benchmarks
#   ./scripts/gas-report.sh --monad      # + Monad testnet (needs MONAD_RPC_URL + DEPLOYER_PRIVATE_KEY)
#   ./scripts/gas-report.sh --full       # All of the above

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS_DIR="$ROOT_DIR/contracts"
TESTS_DIR="$ROOT_DIR/tests"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

run_forge=true
run_check=false
run_anvil=false
run_monad=false

for arg in "$@"; do
    case $arg in
        --check)  run_check=true ;;
        --anvil)  run_anvil=true ;;
        --monad)  run_monad=true ;;
        --full)   run_check=true; run_anvil=true; run_monad=true ;;
        --help|-h)
            echo "Usage: $0 [--check] [--anvil] [--monad] [--full]"
            echo ""
            echo "  (default)   Run forge snapshot for GasBenchmark tests"
            echo "  --check     Run forge snapshot --check with 5% tolerance (CI mode)"
            echo "  --anvil     Run Python Anvil gas benchmarks (generates gas_results.json)"
            echo "  --monad     Run Monad testnet benchmarks (needs MONAD_RPC_URL, DEPLOYER_PRIVATE_KEY)"
            echo "  --full      All of the above"
            exit 0
            ;;
        *)
            echo -e "${RED}Unknown option: $arg${NC}"
            exit 1
            ;;
    esac
done

echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}  ZK Privacy Middleware — Gas Benchmark Report${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
echo ""

# ── Step 1: Forge Gas Snapshot ───────────────────────────────────────────
echo -e "${YELLOW}[1/4] Forge gas snapshot...${NC}"
cd "$CONTRACTS_DIR"

if $run_check && [ -f .gas-snapshot ]; then
    echo "  Running snapshot check (5% tolerance)..."
    if forge snapshot --match-contract GasBenchmark --check --tolerance 5 2>&1; then
        echo -e "  ${GREEN}Gas snapshot check PASSED${NC}"
    else
        echo -e "  ${RED}Gas snapshot check FAILED — gas regression detected${NC}"
        echo "  Run: cd contracts && forge snapshot --match-contract GasBenchmark"
        echo "  to update the baseline."
    fi
else
    echo "  Generating gas snapshot..."
    forge snapshot --match-contract GasBenchmark
    echo -e "  ${GREEN}Snapshot written to contracts/.gas-snapshot${NC}"
fi

# Show snapshot contents
if [ -f .gas-snapshot ]; then
    echo ""
    echo "  Forge Gas Snapshot:"
    echo "  ────────────────────────────────────────────"
    while IFS= read -r line; do
        echo "    $line"
    done < .gas-snapshot
    echo ""
fi

# ── Step 2: Forge Gas Report ─────────────────────────────────────────────
echo -e "${YELLOW}[2/4] Forge gas report (per-contract breakdown)...${NC}"
forge test --match-contract GasBenchmark --gas-report 2>&1 | tail -n 50
echo ""

# ── Step 3: Python Anvil Benchmarks ─────────────────────────────────────
if $run_anvil; then
    echo -e "${YELLOW}[3/4] Python Anvil gas benchmarks...${NC}"
    cd "$TESTS_DIR"

    if command -v poetry &> /dev/null; then
        poetry run pytest performance/test_gas_breakdown.py -v -s --timeout=120
        echo ""

        if [ -f performance/gas_results.json ]; then
            echo -e "  ${GREEN}Results written to tests/performance/gas_results.json${NC}"
            echo ""
            echo "  Anvil Gas Results:"
            echo "  ────────────────────────────────────────────"
            python3 -c "
import json
data = json.load(open('performance/gas_results.json'))
for op, d in data['operations'].items():
    t = data['thresholds'].get(op, 'N/A')
    status = 'PASS' if d['gas_used'] < t else 'FAIL'
    print(f\"    {op:20s} {d['gas_used']:>10,} gas  [{status}]\")
"
            echo ""
        fi
    else
        echo -e "  ${RED}Poetry not found — skipping Python benchmarks${NC}"
    fi
else
    echo -e "${YELLOW}[3/4] Python Anvil benchmarks — skipped (use --anvil)${NC}"
fi

# ── Step 4: Monad Testnet Benchmarks ────────────────────────────────────
if $run_monad; then
    echo -e "${YELLOW}[4/4] Monad testnet gas benchmarks...${NC}"

    if [ -z "${MONAD_RPC_URL:-}" ] || [ -z "${DEPLOYER_PRIVATE_KEY:-}" ]; then
        echo -e "  ${RED}Missing env vars: MONAD_RPC_URL and/or DEPLOYER_PRIVATE_KEY${NC}"
        echo "  Set these environment variables and re-run."
    else
        cd "$TESTS_DIR"
        poetry run pytest testnet/test_gas_bench_monad.py -v -s --timeout=600

        if [ -f performance/gas_results_monad.json ]; then
            echo -e "  ${GREEN}Monad results written to tests/performance/gas_results_monad.json${NC}"
        fi
    fi
else
    echo -e "${YELLOW}[4/4] Monad benchmarks — skipped (use --monad)${NC}"
fi

echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}  Gas benchmark report complete.${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════════════${NC}"
