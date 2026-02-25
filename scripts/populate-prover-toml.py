#!/usr/bin/env python3
"""Compute derived fields for Noir circuit Prover.toml files.

Uses the project's Poseidon BN254 implementation to compute commitments,
nullifiers, and Merkle roots matching the Noir circuits exactly.

Usage:
    python scripts/populate-prover-toml.py --circuit deposit --output circuits/deposit/Prover.toml
    python scripts/populate-prover-toml.py --circuit borrow --output circuits/borrow/Prover.toml
    python scripts/populate-prover-toml.py --circuit deposit --format hex  # print values only
"""

import argparse
import json
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
CONSTANTS_PATH = REPO_ROOT / "scripts" / "poseidon_constants_extracted.json"

P = 21888242871839275222246405745257275088548364400416034343698204186575808495617

# Action nonce constants (must match circuits/lib/src/lib.nr)
ACTION_BORROW = 1
ACTION_REPAY = 2
ACTION_WITHDRAW = 3
ACTION_LIQUIDATE = 4

# Scale factor for fixed-point arithmetic (1e18)
SCALE_FACTOR = 1000000000000000000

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


def zero_merkle_path():
    """Return 20 zero siblings for a leaf at index 0."""
    return [0] * 20


def _format_array(values_list):
    """Format a list of hex strings as a TOML array."""
    items = ", ".join('"' + v + '"' for v in values_list)
    return "[" + items + "]"


# ---------------------------------------------------------------------------
# Deposit Generator
# ---------------------------------------------------------------------------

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


# ---------------------------------------------------------------------------
# Borrow Generator
# ---------------------------------------------------------------------------

def generate_borrow_prover_toml():
    """Generate Prover.toml for the borrow circuit.

    Old state: amt=1e18, debt=0
    Borrow 0.3e18, fee=0.01e18
    New state: amt=0.99e18, debt=0.3e18
    HF check: 0.99e18 * 2e18 * 0.825e18 >= 0.3e18 * 1e18 * 1e18
    """
    secret_key = 0x1234
    owner = compute_owner(secret_key)
    asset = 0xdead
    amount = 1000000000000000000  # 1e18
    debt = 0
    debt_asset = 0xbeef
    protocol = 0
    nonce = 0xabcd
    new_nonce = 0xabce
    borrow_amount = 300000000000000000  # 0.3e18
    relayer_fee = 10000000000000000  # 0.01e18
    max_relayer_fee = 50000000000000000  # 0.05e18
    oracle_price_collateral = 2000000000000000000  # 2e18
    oracle_price_debt = 1000000000000000000  # 1e18
    liquidation_threshold = 825000000000000000  # 0.825e18
    recipient = 0x7777
    merkle_index = 0
    merkle_path = zero_merkle_path()

    old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce)
    merkle_root = compute_merkle_root(old_commitment, merkle_index, merkle_path)
    nullifier = compute_nullifier(secret_key, old_commitment, ACTION_BORROW)

    new_amount = amount - relayer_fee
    new_debt = debt + borrow_amount
    new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce)

    values = {
        "secret_key": to_hex(secret_key),
        "asset": to_hex(asset),
        "amount": to_hex(amount),
        "debt": to_hex(debt),
        "debt_asset": to_hex(debt_asset),
        "protocol": to_hex(protocol),
        "nonce": to_hex(nonce),
        "merkle_path": [to_hex(s) for s in merkle_path],
        "merkle_index": to_hex(merkle_index),
        "new_nonce": to_hex(new_nonce),
        "merkle_root": to_hex(merkle_root),
        "nullifier": to_hex(nullifier),
        "new_commitment": to_hex(new_commitment),
        "borrow_amount": to_hex(borrow_amount),
        "recipient": to_hex(recipient),
        "protocol_id": to_hex(protocol),
        "oracle_price_collateral": to_hex(oracle_price_collateral),
        "oracle_price_debt": to_hex(oracle_price_debt),
        "liquidation_threshold": to_hex(liquidation_threshold),
        "relayer_fee": to_hex(relayer_fee),
        "max_relayer_fee": to_hex(max_relayer_fee),
    }

    toml_lines = []
    # Private inputs (matching Noir param order)
    toml_lines.append(f'secret_key = "{values["secret_key"]}"')
    toml_lines.append(f'asset = "{values["asset"]}"')
    toml_lines.append(f'amount = "{values["amount"]}"')
    toml_lines.append(f'debt = "{values["debt"]}"')
    toml_lines.append(f'debt_asset = "{values["debt_asset"]}"')
    toml_lines.append(f'protocol = "{values["protocol"]}"')
    toml_lines.append(f'nonce = "{values["nonce"]}"')
    toml_lines.append("merkle_path = " + _format_array(values["merkle_path"]))
    for key in ["merkle_index", "new_nonce",
                "merkle_root", "nullifier", "new_commitment", "borrow_amount",
                "recipient", "protocol_id", "oracle_price_collateral",
                "oracle_price_debt", "liquidation_threshold",
                "relayer_fee", "max_relayer_fee"]:
        toml_lines.append(f'{key} = "{values[key]}"')

    return "\n".join(toml_lines) + "\n", values


# ---------------------------------------------------------------------------
# Repay Generator
# ---------------------------------------------------------------------------

def generate_repay_prover_toml():
    """Generate Prover.toml for the repay circuit.

    Old state: amt=1e18, debt=0.3e18
    Repay 0.1e18, fee=0.01e18
    New state: amt=0.99e18, debt=0.2e18
    """
    secret_key = 0x1234
    owner = compute_owner(secret_key)
    asset = 0xdead
    amount = 1000000000000000000  # 1e18
    debt = 300000000000000000  # 0.3e18
    debt_asset = 0xbeef
    protocol = 0
    nonce = 0xabcd
    new_nonce = 0xabce
    repay_amount = 100000000000000000  # 0.1e18
    relayer_fee = 10000000000000000  # 0.01e18
    max_relayer_fee = 50000000000000000  # 0.05e18
    merkle_index = 0
    merkle_path = zero_merkle_path()

    old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce)
    merkle_root = compute_merkle_root(old_commitment, merkle_index, merkle_path)
    nullifier = compute_nullifier(secret_key, old_commitment, ACTION_REPAY)

    new_amount = amount - relayer_fee
    new_debt = debt - repay_amount
    new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce)

    values = {
        "secret_key": to_hex(secret_key),
        "asset": to_hex(asset),
        "amount": to_hex(amount),
        "debt": to_hex(debt),
        "debt_asset": to_hex(debt_asset),
        "protocol": to_hex(protocol),
        "nonce": to_hex(nonce),
        "merkle_path": [to_hex(s) for s in merkle_path],
        "merkle_index": to_hex(merkle_index),
        "new_nonce": to_hex(new_nonce),
        "merkle_root": to_hex(merkle_root),
        "nullifier": to_hex(nullifier),
        "new_commitment": to_hex(new_commitment),
        "protocol_id": to_hex(protocol),
        "repay_amount": to_hex(repay_amount),
        "relayer_fee": to_hex(relayer_fee),
        "max_relayer_fee": to_hex(max_relayer_fee),
    }

    toml_lines = []
    # Private inputs (matching Noir param order)
    toml_lines.append(f'secret_key = "{values["secret_key"]}"')
    toml_lines.append(f'asset = "{values["asset"]}"')
    toml_lines.append(f'amount = "{values["amount"]}"')
    toml_lines.append(f'debt = "{values["debt"]}"')
    toml_lines.append(f'debt_asset = "{values["debt_asset"]}"')
    toml_lines.append(f'protocol = "{values["protocol"]}"')
    toml_lines.append(f'nonce = "{values["nonce"]}"')
    toml_lines.append("merkle_path = " + _format_array(values["merkle_path"]))
    for key in ["merkle_index", "new_nonce",
                "merkle_root", "nullifier", "new_commitment",
                "protocol_id", "repay_amount",
                "relayer_fee", "max_relayer_fee"]:
        toml_lines.append(f'{key} = "{values[key]}"')

    return "\n".join(toml_lines) + "\n", values


# ---------------------------------------------------------------------------
# Withdraw Generator
# ---------------------------------------------------------------------------

def generate_withdraw_prover_toml():
    """Generate Prover.toml for the withdraw circuit (partial withdrawal).

    Old state: amt=1e18, debt=0
    Withdraw 0.5e18, fee=0.01e18, full=0
    New state: amt=0.49e18, debt=0
    HF: trivially passes (debt=0), use price>0 for the check form.
    """
    secret_key = 0x1234
    owner = compute_owner(secret_key)
    asset = 0xdead
    amount = 1000000000000000000  # 1e18
    debt = 0
    debt_asset = 0xbeef
    protocol = 0
    nonce = 0xabcd
    new_nonce = 0xabce
    withdraw_amount = 500000000000000000  # 0.5e18
    relayer_fee = 10000000000000000  # 0.01e18
    max_relayer_fee = 50000000000000000  # 0.05e18
    oracle_price_collateral = 2000000000000000000  # 2e18
    oracle_price_debt = 1000000000000000000  # 1e18
    liquidation_threshold = 825000000000000000  # 0.825e18
    recipient = 0x7777
    is_full_withdrawal = 0
    merkle_index = 0
    merkle_path = zero_merkle_path()

    old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce)
    merkle_root = compute_merkle_root(old_commitment, merkle_index, merkle_path)
    nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW)

    new_amount = amount - withdraw_amount - relayer_fee
    new_commitment = compute_commitment(owner, asset, new_amount, debt, debt_asset, protocol, new_nonce)

    values = {
        "secret_key": to_hex(secret_key),
        "asset": to_hex(asset),
        "amount": to_hex(amount),
        "debt": to_hex(debt),
        "debt_asset": to_hex(debt_asset),
        "protocol": to_hex(protocol),
        "nonce": to_hex(nonce),
        "merkle_path": [to_hex(s) for s in merkle_path],
        "merkle_index": to_hex(merkle_index),
        "new_nonce": to_hex(new_nonce),
        "merkle_root": to_hex(merkle_root),
        "nullifier": to_hex(nullifier),
        "new_commitment": to_hex(new_commitment),
        "withdraw_amount": to_hex(withdraw_amount),
        "recipient": to_hex(recipient),
        "protocol_id": to_hex(protocol),
        "oracle_price_collateral": to_hex(oracle_price_collateral),
        "oracle_price_debt": to_hex(oracle_price_debt),
        "liquidation_threshold": to_hex(liquidation_threshold),
        "relayer_fee": to_hex(relayer_fee),
        "max_relayer_fee": to_hex(max_relayer_fee),
        "is_full_withdrawal": to_hex(is_full_withdrawal),
    }

    toml_lines = []
    # Private inputs (matching Noir param order)
    toml_lines.append(f'secret_key = "{values["secret_key"]}"')
    toml_lines.append(f'asset = "{values["asset"]}"')
    toml_lines.append(f'amount = "{values["amount"]}"')
    toml_lines.append(f'debt = "{values["debt"]}"')
    toml_lines.append(f'debt_asset = "{values["debt_asset"]}"')
    toml_lines.append(f'protocol = "{values["protocol"]}"')
    toml_lines.append(f'nonce = "{values["nonce"]}"')
    toml_lines.append("merkle_path = " + _format_array(values["merkle_path"]))
    for key in ["merkle_index", "new_nonce",
                "merkle_root", "nullifier", "new_commitment",
                "withdraw_amount", "recipient", "protocol_id",
                "oracle_price_collateral", "oracle_price_debt",
                "liquidation_threshold", "relayer_fee", "max_relayer_fee",
                "is_full_withdrawal"]:
        toml_lines.append(f'{key} = "{values[key]}"')

    return "\n".join(toml_lines) + "\n", values


# ---------------------------------------------------------------------------
# Liquidate Generator
# ---------------------------------------------------------------------------

def generate_liquidate_prover_toml():
    """Generate Prover.toml for the liquidate circuit.

    Old state: amt=0.5e18, debt=0.45e18
    Unhealthy: 0.45e18 > 0.5e18 * 0.825 = 0.4125e18
    Cover 0.1e18 debt, seize 0.105e18 (5% bonus)
    New state: amt=0.395e18, debt=0.35e18
    Division-free seized check: seized * price_c * SCALE = debt_to_cover * price_d * (SCALE + bonus)
    """
    owner = 0x1234  # NOTE: liquidate uses owner directly, not secret_key
    asset = 0xdead
    amount = 500000000000000000  # 0.5e18
    debt = 450000000000000000  # 0.45e18
    debt_asset = 0xbeef
    protocol = 0
    nonce = 0xabcd
    new_nonce = 0xabce
    liquidation_key = 0x5678
    oracle_price_collateral = 1000000000000000000  # 1e18
    oracle_price_debt = 1000000000000000000  # 1e18
    liquidation_threshold = 825000000000000000  # 0.825e18
    liquidation_bonus = 50000000000000000  # 0.05e18 (5%)
    close_factor = 500000000000000000  # 0.5e18 (50%)
    debt_to_cover = 100000000000000000  # 0.1e18
    liquidator_address = 0x7777
    merkle_index = 0
    merkle_path = zero_merkle_path()

    # seized = debt_to_cover * price_d * (SCALE + bonus) / (price_c * SCALE)
    # = 0.1e18 * 1e18 * (1e18 + 0.05e18) / (1e18 * 1e18) = 0.105e18
    seized = 105000000000000000  # 0.105e18

    # Verify division-free: seized * price_c * SCALE == debt_to_cover * price_d * (SCALE + bonus)
    left = seized * oracle_price_collateral * SCALE_FACTOR
    right = debt_to_cover * oracle_price_debt * (SCALE_FACTOR + liquidation_bonus)
    assert left == right, f"Seized calculation mismatch: {left} != {right}"

    old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce)
    merkle_root = compute_merkle_root(old_commitment, merkle_index, merkle_path)
    nullifier = compute_nullifier(liquidation_key, old_commitment, ACTION_LIQUIDATE)

    new_amount = amount - seized
    new_debt = debt - debt_to_cover
    new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce)

    values = {
        "owner": to_hex(owner),
        "asset": to_hex(asset),
        "amount": to_hex(amount),
        "debt": to_hex(debt),
        "debt_asset": to_hex(debt_asset),
        "protocol": to_hex(protocol),
        "nonce": to_hex(nonce),
        "merkle_path": [to_hex(s) for s in merkle_path],
        "merkle_index": to_hex(merkle_index),
        "liquidation_key": to_hex(liquidation_key),
        "seized": to_hex(seized),
        "new_nonce": to_hex(new_nonce),
        "merkle_root": to_hex(merkle_root),
        "nullifier": to_hex(nullifier),
        "new_commitment": to_hex(new_commitment),
        "liquidation_amount": to_hex(seized),
        "debt_to_cover": to_hex(debt_to_cover),
        "protocol_id": to_hex(protocol),
        "liquidator_address": to_hex(liquidator_address),
        "oracle_price_collateral": to_hex(oracle_price_collateral),
        "oracle_price_debt": to_hex(oracle_price_debt),
        "liquidation_threshold": to_hex(liquidation_threshold),
        "liquidation_bonus": to_hex(liquidation_bonus),
        "close_factor": to_hex(close_factor),
    }

    toml_lines = []
    # Private inputs (matching Noir param order)
    toml_lines.append(f'owner = "{values["owner"]}"')
    toml_lines.append(f'asset = "{values["asset"]}"')
    toml_lines.append(f'amount = "{values["amount"]}"')
    toml_lines.append(f'debt = "{values["debt"]}"')
    toml_lines.append(f'debt_asset = "{values["debt_asset"]}"')
    toml_lines.append(f'protocol = "{values["protocol"]}"')
    toml_lines.append(f'nonce = "{values["nonce"]}"')
    toml_lines.append("merkle_path = " + _format_array(values["merkle_path"]))
    for key in ["merkle_index", "liquidation_key", "seized", "new_nonce",
                "merkle_root", "nullifier", "new_commitment",
                "liquidation_amount", "debt_to_cover", "protocol_id",
                "liquidator_address", "oracle_price_collateral",
                "oracle_price_debt", "liquidation_threshold",
                "liquidation_bonus", "close_factor"]:
        toml_lines.append(f'{key} = "{values[key]}"')

    return "\n".join(toml_lines) + "\n", values


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

GENERATORS = {
    "deposit": generate_deposit_prover_toml,
    "borrow": generate_borrow_prover_toml,
    "repay": generate_repay_prover_toml,
    "withdraw": generate_withdraw_prover_toml,
    "liquidate": generate_liquidate_prover_toml,
}


def main():
    parser = argparse.ArgumentParser(description="Generate Prover.toml for Noir circuits")
    parser.add_argument("--circuit", required=True, choices=list(GENERATORS.keys()))
    parser.add_argument("--output", help="Output file path (default: stdout)")
    parser.add_argument("--format", choices=["toml", "hex", "json"], default="toml")
    args = parser.parse_args()

    generator = GENERATORS[args.circuit]
    toml_content, values = generator()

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
            if isinstance(v, list):
                print(f"{k} = [{', '.join(v)}]")
            else:
                print(f"{k} = {v}")


if __name__ == "__main__":
    main()
