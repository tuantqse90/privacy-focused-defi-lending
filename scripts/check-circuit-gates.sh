#!/usr/bin/env bash
# Gate count profiler for Noir ZK circuits.
# Requires: nargo (https://noir-lang.org)
#
# Usage:
#   ./scripts/check-circuit-gates.sh                  # Profile + test all circuits
#   ./scripts/check-circuit-gates.sh --enforce-limits  # Fail if any circuit exceeds threshold
#   ./scripts/check-circuit-gates.sh --test-only       # Only run nargo test (skip profiling)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CIRCUITS_DIR="$PROJECT_ROOT/circuits"

CIRCUITS="deposit borrow repay withdraw liquidate"

# Gate count thresholds (post-optimization estimates).
# These are upper bounds — actual counts should be lower.
get_limit() {
  case "$1" in
    deposit)   echo 2000 ;;
    borrow)    echo 7000 ;;
    repay)     echo 7000 ;;
    withdraw)  echo 7500 ;;
    liquidate) echo 7000 ;;
    *)         echo 0 ;;
  esac
}

ENFORCE_LIMITS=false
TEST_ONLY=false

for arg in "$@"; do
  case "$arg" in
    --enforce-limits) ENFORCE_LIMITS=true ;;
    --test-only)     TEST_ONLY=true ;;
    -h|--help)
      echo "Usage: $0 [--enforce-limits] [--test-only]"
      echo ""
      echo "Options:"
      echo "  --enforce-limits  Fail if any circuit exceeds its gate count threshold"
      echo "  --test-only       Only run nargo test, skip gate profiling"
      exit 0
      ;;
    *)
      echo "Unknown argument: $arg"
      exit 1
      ;;
  esac
done

# ── Check nargo availability ──────────────────────────────────────────────
if ! command -v nargo &>/dev/null; then
  echo "WARNING: nargo not found. Install from https://noir-lang.org"
  echo "Skipping circuit profiling and tests."
  exit 0
fi

NARGO_VERSION=$(nargo --version 2>/dev/null || echo "unknown")
echo "Using nargo: $NARGO_VERSION"
echo ""

# ── Run circuit tests ─────────────────────────────────────────────────────
echo "==================================================================="
echo " Running circuit tests"
echo "==================================================================="

TEST_FAILED=false
for circuit in $CIRCUITS; do
  echo ""
  echo "-- Testing: $circuit --"
  if ! (cd "$CIRCUITS_DIR/$circuit" && nargo test 2>&1); then
    echo "FAIL: $circuit tests failed"
    TEST_FAILED=true
  fi
done

if $TEST_FAILED; then
  echo ""
  echo "ERROR: One or more circuit tests failed."
  exit 1
fi

echo ""
echo "All circuit tests passed."

if $TEST_ONLY; then
  exit 0
fi

# ── Profile gate counts ──────────────────────────────────────────────────
echo ""
echo "==================================================================="
echo " Profiling gate counts"
echo "==================================================================="

# Store results for summary
RESULTS=""
PROFILE_FAILED=false

for circuit in $CIRCUITS; do
  echo ""
  echo "-- Compiling: $circuit --"
  OUTPUT=$(cd "$CIRCUITS_DIR/$circuit" && nargo compile 2>&1) || true

  # Extract gate count from nargo compile output.
  # Format varies by nargo version; try common patterns.
  GATES=""

  # Pattern 1: "Circuit has N gates" or "gates: N"
  if echo "$OUTPUT" | grep -qoE 'gates?[: ]+[0-9]+'; then
    GATES=$(echo "$OUTPUT" | grep -oE 'gates?[: ]+[0-9]+' | grep -oE '[0-9]+' | tail -1)
  fi

  # Pattern 2: nargo info command (newer versions)
  if [ -z "$GATES" ]; then
    INFO_OUTPUT=$(cd "$CIRCUITS_DIR/$circuit" && nargo info 2>&1) || true
    if echo "$INFO_OUTPUT" | grep -qoE '[0-9]+'; then
      GATES=$(echo "$INFO_OUTPUT" | grep -oE '[0-9]+' | tail -1)
    fi
  fi

  LIMIT=$(get_limit "$circuit")

  if [ -n "$GATES" ]; then
    echo "  Gate count: $GATES"
    if $ENFORCE_LIMITS; then
      if [ "$GATES" -gt "$LIMIT" ]; then
        echo "  FAIL: Exceeds limit of $LIMIT gates"
        PROFILE_FAILED=true
      else
        echo "  OK: Within limit of $LIMIT gates"
      fi
    fi
    RESULTS="${RESULTS}${circuit} ${GATES} ${LIMIT}\n"
  else
    echo "  Could not extract gate count from nargo output."
    RESULTS="${RESULTS}${circuit} N/A ${LIMIT}\n"
  fi
done

# ── Summary table ─────────────────────────────────────────────────────────
echo ""
echo "==================================================================="
echo " Gate Count Summary"
echo "==================================================================="
printf "%-12s %10s %10s %s\n" "Circuit" "Gates" "Limit" "Status"
printf "%-12s %10s %10s %s\n" "-----------" "----------" "----------" "------"

echo -e "$RESULTS" | while read -r circuit gates limit; do
  [ -z "$circuit" ] && continue
  if [ "$gates" = "N/A" ]; then
    STATUS="?"
  elif [ "$gates" -le "$limit" ]; then
    STATUS="OK"
  else
    STATUS="FAIL"
  fi
  printf "%-12s %10s %10s %s\n" "$circuit" "$gates" "$limit" "$STATUS"
done

echo ""

if $PROFILE_FAILED; then
  echo "ERROR: One or more circuits exceed gate count limits."
  exit 1
fi

echo "Done."
