#!/usr/bin/env bash
# copy-circuit-artifacts.sh — Copies compiled Noir circuit artifacts to frontend/public/circuits/
# Strips debug_symbols and file_map to reduce artifact size (~30% smaller).
#
# Usage: ./scripts/copy-circuit-artifacts.sh [--no-strip]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CIRCUITS_DIR="$PROJECT_ROOT/circuits"
OUTPUT_DIR="$PROJECT_ROOT/frontend/public/circuits"
STRIP=true

for arg in "$@"; do
  case "$arg" in
    --no-strip) STRIP=false ;;
    *) echo "Unknown argument: $arg"; exit 1 ;;
  esac
done

CIRCUIT_NAMES=("deposit" "borrow" "repay" "withdraw" "liquidate")

echo "=== Copying circuit artifacts ==="
echo "Source: $CIRCUITS_DIR"
echo "Output: $OUTPUT_DIR"
echo "Strip debug info: $STRIP"
echo ""

mkdir -p "$OUTPUT_DIR"

copied=0
for name in "${CIRCUIT_NAMES[@]}"; do
  src="$CIRCUITS_DIR/$name/target/$name.json"

  if [ ! -f "$src" ]; then
    echo "WARN: $src not found — skipping (run 'nargo compile' first)"
    continue
  fi

  dst="$OUTPUT_DIR/$name.json"

  if [ "$STRIP" = true ]; then
    # Strip debug_symbols and file_map using Node.js (available in project)
    node -e "
      const fs = require('fs');
      const artifact = JSON.parse(fs.readFileSync('$src', 'utf8'));
      delete artifact.debug_symbols;
      delete artifact.file_map;
      fs.writeFileSync('$dst', JSON.stringify(artifact));
    "
    src_size=$(wc -c < "$src" | tr -d ' ')
    dst_size=$(wc -c < "$dst" | tr -d ' ')
    reduction=$(( (src_size - dst_size) * 100 / src_size ))
    echo "OK: $name.json ($src_size → $dst_size bytes, -${reduction}%)"
  else
    cp "$src" "$dst"
    echo "OK: $name.json (copied as-is)"
  fi

  copied=$((copied + 1))
done

echo ""
echo "Done: $copied / ${#CIRCUIT_NAMES[@]} artifacts copied to $OUTPUT_DIR"
