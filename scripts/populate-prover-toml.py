#!/usr/bin/env python3
"""Compute derived fields for Noir circuit Prover.toml files.

Uses the project's Poseidon BN254 implementation to compute commitments,
nullifiers, and Merkle roots matching the Noir circuits exactly.

Usage:
    python scripts/populate-prover-toml.py --circuit deposit --output circuits/deposit/Prover.toml
    python scripts/populate-prover-toml.py --circuit deposit --format hex  # print values only
"""

import argparse
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
CONSTANTS_PATH = REPO_ROOT / "scripts" / "poseidon_constants_extracted.json"

P = 21888242871839275222246405745257275088548364400416034343698204186575808495617

# Load Poseidon constants
with open(CONSTANTS_PATH) as f:
    _all_constants = json.load(f)


def _load_poseidon_params(t: int):
    key = f"t{t}"
    data = _all_constants[key]
    M = [[int(v, 16) for v in row] for row in data["M"]]
    C = [int(v, 16) for v in data["C"]]
    return M, C


def poseidon(inputs: list[int], t: int) -> int:
    """Generic Poseidon hash for width t (t = len(inputs) + 1)."""
    assert len(inputs) == t - 1, f"Expected {t-1} inputs for width {t}, got {len(inputs)}"
    M, C = _load_poseidon_params(t)

    RF = 8
    RP_MAP = {2: 56, 3: 57, 4: 56, 8: 64}
    RP = RP_MAP[t]

    state = [0] + list(inputs)

    for r in range(RF + RP):
        for i in range(t):
            state[i] = (state[i] + C[r * t + i]) % P

        if r < RF // 2 or r >= RF // 2 + RP:
            for i in range(t):
                state[i] = pow(state[i], 5, P)
        else:
            state[0] = pow(state[0], 5, P)

        new_state = [0] * t
        for i in range(t):
            for j in range(t):
                new_state[i] = (new_state[i] + M[i][j] * state[j]) % P
        state = new_state

    return state[0]


def hash_1(a: int) -> int:
    return poseidon([a], t=2)


def hash_2(a: int, b: int) -> int:
    return poseidon([a, b], t=3)


def hash_3(a: int, b: int, c: int) -> int:
    return poseidon([a, b, c], t=4)


def hash_7(a: int, b: int, c: int, d: int, e: int, f: int, g: int) -> int:
    return poseidon([a, b, c, d, e, f, g], t=8)


def compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce):
    return hash_7(owner, asset, amount, debt, debt_asset, protocol, nonce)


def compute_owner(secret_key):
    return hash_1(secret_key)


def compute_nullifier(key, commitment, action_nonce):
    return hash_3(key, commitment, action_nonce)


def compute_merkle_root(leaf, index, path):
    """Compute Merkle root with branchless swap (matching Noir circuit)."""
    current = leaf
    for i in range(20):
        bit = (index >> i) & 1
        sibling = path[i]
        if bit == 0:
            left, right = current, sibling
        else:
            left, right = sibling, current
        current = hash_2(left, right)
    return current


def to_hex(val: int) -> str:
    return hex(val)


def generate_deposit_prover_toml():
    """Generate Prover.toml for the deposit circuit with valid test values."""
    owner_val = 0x1234
    nonce_val = 0xabcd
    amount_val = 1000000000000000000  # 1e18
    asset_val = 0xdead
    protocol_val = 0

    commitment = compute_commitment(owner_val, asset_val, amount_val, 0, 0, protocol_val, nonce_val)

    values = {
        "owner": to_hex(owner_val),
        "nonce": to_hex(nonce_val),
        "commitment": to_hex(commitment),
        "amount": to_hex(amount_val),
        "asset": to_hex(asset_val),
        "protocol": to_hex(protocol_val),
    }

    toml_lines = []
    # Private inputs first
    toml_lines.append(f'owner = "{values["owner"]}"')
    toml_lines.append(f'nonce = "{values["nonce"]}"')
    # Public inputs
    toml_lines.append(f'commitment = "{values["commitment"]}"')
    toml_lines.append(f'amount = "{values["amount"]}"')
    toml_lines.append(f'asset = "{values["asset"]}"')
    toml_lines.append(f'protocol = "{values["protocol"]}"')

    return "\n".join(toml_lines) + "\n", values


def main():
    parser = argparse.ArgumentParser(description="Generate Prover.toml for Noir circuits")
    parser.add_argument("--circuit", required=True, choices=["deposit"])
    parser.add_argument("--output", help="Output file path (default: stdout)")
    parser.add_argument("--format", choices=["toml", "hex", "json"], default="toml")
    args = parser.parse_args()

    if args.circuit == "deposit":
        toml_content, values = generate_deposit_prover_toml()

    if args.format == "toml":
        if args.output:
            with open(args.output, "w") as f:
                f.write(toml_content)
            print(f"Written to {args.output}")
        else:
            print(toml_content)
    elif args.format == "json":
        print(json.dumps(values, indent=2))
    elif args.format == "hex":
        for k, v in values.items():
            print(f"{k} = {v}")


if __name__ == "__main__":
    main()
