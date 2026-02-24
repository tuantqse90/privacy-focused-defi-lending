"""Gas breakdown — runs all 5 operations sequentially and writes structured JSON.

Outputs gas_results.json with per-operation gas costs and pass/fail thresholds.
This file is gitignored and used by the gas-report script for CI comparisons.
"""

import json
from datetime import datetime, timezone
from pathlib import Path

from fixtures.notes import (
    MOCK_PROOF,
    borrow_public_inputs,
    deposit_public_inputs,
    liquidate_public_inputs,
    random_commitment,
    random_nullifier,
    repay_public_inputs,
    withdraw_public_inputs,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE
from helpers.contract_client import ERC20Client, PMClient, VaultClient

OUTPUT_PATH = Path(__file__).parent / "gas_results.json"

# Thresholds: operations must stay below these gas limits
THRESHOLDS = {
    "deposit_cold": 5_000_000,
    "deposit_warm": 4_000_000,
    "borrow": 5_000_000,
    "repay": 5_000_000,
    "withdraw": 5_000_000,
    "liquidate": 5_000_000,
}


class TestGasBreakdown:
    def test_full_gas_breakdown(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Run all 5 operations sequentially, collect gas data, write JSON."""
        results: dict[str, dict] = {}

        # ── 1. Deposit (cold) ────────────────────────────────────────────
        c1 = random_commitment(900)
        pis = deposit_public_inputs()
        r1 = vault.deposit(
            c1, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )
        results["deposit_cold"] = {
            "gas_used": r1["gasUsed"],
            "status": r1["status"],
        }

        # ── 2. Deposit (warm) ────────────────────────────────────────────
        c2 = random_commitment(901)
        r2 = vault.deposit(
            c2, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )
        results["deposit_warm"] = {
            "gas_used": r2["gasUsed"],
            "status": r2["status"],
        }

        # ── 3. Borrow ────────────────────────────────────────────────────
        root1 = pm.get_root()
        null1 = random_nullifier(900)
        c3 = random_commitment(902)
        b_pis = borrow_public_inputs(
            root1, null1, c3, DEPOSIT_AMOUNT // 4, ALICE.address,
        )
        r3 = vault.borrow(MOCK_PROOF, b_pis, ALICE.address, ALICE.private_key)
        results["borrow"] = {
            "gas_used": r3["gasUsed"],
            "status": r3["status"],
        }

        # ── 4. Repay ─────────────────────────────────────────────────────
        root2 = pm.get_root()
        null2 = random_nullifier(901)
        c4 = random_commitment(903)
        rep_pis = repay_public_inputs(root2, null2, c4)
        r4 = vault.repay(
            MOCK_PROOF, rep_pis, DEPOSIT_AMOUNT // 4, token_address,
            ALICE.address, ALICE.private_key,
        )
        results["repay"] = {
            "gas_used": r4["gasUsed"],
            "status": r4["status"],
        }

        # ── 5. Withdraw (partial) ────────────────────────────────────────
        root3 = pm.get_root()
        null3 = random_nullifier(902)
        c5 = random_commitment(904)
        w_pis = withdraw_public_inputs(
            root3, null3, c5, DEPOSIT_AMOUNT // 2, ALICE.address,
        )
        r5 = vault.withdraw(MOCK_PROOF, w_pis, ALICE.address, ALICE.private_key)
        results["withdraw"] = {
            "gas_used": r5["gasUsed"],
            "status": r5["status"],
        }

        # ── 6. Liquidate ─────────────────────────────────────────────────
        # Need a fresh deposit for liquidation (previous ones consumed)
        c6_setup = random_commitment(905)
        vault.deposit(
            c6_setup, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )

        root4 = pm.get_root()
        null4 = random_nullifier(903)
        c6 = random_commitment(906)
        l_pis = liquidate_public_inputs(
            root4, null4, c6,
            collateral=DEPOSIT_AMOUNT,
            debt=DEPOSIT_AMOUNT // 2,
            liquidator=ALICE.address,
        )
        r6 = vault.liquidate(MOCK_PROOF, l_pis, ALICE.address, ALICE.private_key)
        results["liquidate"] = {
            "gas_used": r6["gasUsed"],
            "status": r6["status"],
        }

        # ── Write JSON output ────────────────────────────────────────────
        output = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "network": "anvil",
            "operations": results,
            "thresholds": THRESHOLDS,
        }

        OUTPUT_PATH.write_text(json.dumps(output, indent=2) + "\n")

        # ── Assertions ───────────────────────────────────────────────────
        for op_name, data in results.items():
            assert data["status"] == 1, f"{op_name} reverted"
            threshold = THRESHOLDS[op_name]
            assert data["gas_used"] < threshold, (
                f"{op_name} used {data['gas_used']} gas (limit {threshold})"
            )

        # Print summary
        print("\n" + "=" * 60)
        print("GAS BREAKDOWN (Anvil)")
        print("=" * 60)
        for op_name, data in results.items():
            status = "PASS" if data["gas_used"] < THRESHOLDS[op_name] else "FAIL"
            print(f"  {op_name:20s} {data['gas_used']:>10,} gas  [{status}]")
        print("=" * 60)
        print(f"Results written to: {OUTPUT_PATH}")
