#!/usr/bin/env bash
# generate-verifiers.sh - Compile Noir circuits and generate Solidity verifier contracts
#
# Prerequisites: nargo 0.36.0, bb 0.58.0 (install via noirup/bbup)
#
# Usage: bash scripts/generate-verifiers.sh
#
# Outputs: contracts/src/verifiers/{Deposit,Borrow,Repay,Withdraw,Liquidate}Verifier.sol

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CIRCUITS_DIR="$REPO_ROOT/circuits"
VERIFIERS_DIR="$REPO_ROOT/contracts/src/verifiers"

CIRCUITS=("deposit" "borrow" "repay" "withdraw" "liquidate")

# Check tools
command -v nargo >/dev/null 2>&1 || { echo "ERROR: nargo not found. Install via: noirup --version 0.36.0"; exit 1; }
command -v bb >/dev/null 2>&1 || { echo "ERROR: bb not found. Install via: bbup --version 0.58.0"; exit 1; }

echo "nargo: $(nargo --version 2>&1 | grep 'nargo version')"
echo "bb: $(bb --version 2>&1)"
echo ""

mkdir -p "$VERIFIERS_DIR"

for circuit in "${CIRCUITS[@]}"; do
    # Capitalize first letter for contract name
    name="$(tr '[:lower:]' '[:upper:]' <<< "${circuit:0:1}")${circuit:1}"

    echo "=== $name ==="

    # 1. Compile circuit
    echo "  Compiling..."
    cd "$CIRCUITS_DIR/$circuit"
    nargo compile 2>&1 | grep -v "^$" || true

    # 2. Generate verification key
    echo "  Generating VK..."
    bb write_vk -b "target/$circuit.json" -o "target/vk" 2>&1 | grep -v WARNING || true

    # 3. Generate Solidity verifier
    echo "  Generating Solidity verifier..."
    bb contract -b "target/$circuit.json" -o "target/verifier.sol" 2>&1

    # 4. Copy and rename to avoid collisions between circuits
    #    Replace: UltraVerificationKey -> {Name}VerificationKey
    #             BaseUltraVerifier    -> {Name}BaseVerifier
    #             UltraVerifier        -> {Name}Verifier
    #    Update pragma to ^0.8.22
    sed \
        -e "s/pragma solidity >=0.8.4;/pragma solidity ^0.8.22;/" \
        -e "s/UltraVerificationKey/${name}VerificationKey/g" \
        -e "s/BaseUltraVerifier/${name}BaseVerifier/g" \
        -e "s/UltraVerifier/${name}Verifier/g" \
        "target/verifier.sol" > "$VERIFIERS_DIR/${name}Verifier.sol"

    echo "  -> $VERIFIERS_DIR/${name}Verifier.sol"
    echo ""
done

echo "All verifier contracts generated successfully."
echo ""
echo "Verifier interface: verify(bytes calldata _proof, bytes32[] calldata _publicInputs) external view returns (bool)"
