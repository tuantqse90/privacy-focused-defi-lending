"""Monad testnet/mainnet gas benchmarks — env-gated.

Measures actual gas costs on the Monad network and compares with Anvil baselines.

Required env vars:
  - MONAD_RPC_URL: Monad testnet/mainnet RPC endpoint
  - DEPLOYER_PRIVATE_KEY: Private key with funded account

Optional env vars (skip fresh deploy if all set):
  - VAULT_ADDRESS: Deployed PrivacyVault proxy address
  - PM_ADDRESS: Deployed PositionManager proxy address
  - TOKEN_ADDRESS: Deployed ERC20 token address
"""

import json
import os
from datetime import datetime, timezone
from pathlib import Path

import pytest
from web3 import Web3
from web3.exceptions import ContractLogicError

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
from helpers.contract_client import ERC20Client, PMClient, VaultClient

pytestmark = pytest.mark.testnet

SKIP_REASON = "Monad env vars not set (MONAD_RPC_URL, DEPLOYER_PRIVATE_KEY)"
ANVIL_RESULTS_PATH = Path(__file__).parent.parent / "performance" / "gas_results.json"
MONAD_RESULTS_PATH = Path(__file__).parent.parent / "performance" / "gas_results_monad.json"

THRESHOLDS = {
    "deposit_cold": 10_000_000,
    "deposit_warm": 8_000_000,
    "borrow": 10_000_000,
    "repay": 10_000_000,
    "withdraw": 10_000_000,
    "liquidate": 10_000_000,
}

# Minimum MON balance required to run benchmarks (covers deploy + all ops)
MIN_BALANCE_WEI = 2 * 10**18  # 2 MON
# Gas buffer multiplier (1.5x) applied to estimated gas
GAS_BUFFER = 1.5


def _has_monad_config() -> bool:
    return all(
        os.environ.get(v) for v in ["MONAD_RPC_URL", "DEPLOYER_PRIVATE_KEY"]
    )


def _has_deployed_contracts() -> bool:
    return all(
        os.environ.get(v) for v in ["VAULT_ADDRESS", "PM_ADDRESS", "TOKEN_ADDRESS"]
    )


def _send_with_estimate(
    w3: Web3,
    tx_builder,
    sender: str,
    sender_key: str,
    label: str = "",
    timeout: int = 120,
) -> dict:
    """Build, estimate gas, simulate via eth_call, then send a transaction.

    Args:
        w3: Web3 instance
        tx_builder: ContractFunction object (e.g., contract.functions.deposit(...))
        sender: Sender address
        sender_key: Sender private key
        label: Human-readable label for error messages
        timeout: Receipt wait timeout

    Returns:
        Transaction receipt dict

    Raises:
        RuntimeError: If simulation or send fails with revert reason
    """
    # Build with high gas limit for estimation
    tx = tx_builder.build_transaction({
        "from": sender,
        "nonce": w3.eth.get_transaction_count(sender),
        "gas": 30_000_000,
        "gasPrice": w3.eth.gas_price,
    })

    # Simulate via eth_call to catch revert reasons early
    try:
        w3.eth.call({"to": tx["to"], "from": sender, "data": tx["data"]})
    except ContractLogicError as e:
        raise RuntimeError(f"{label} simulation reverted: {e}") from e
    except Exception as e:
        # Some networks return generic errors for reverts
        err_msg = str(e)
        if "revert" in err_msg.lower() or "execution reverted" in err_msg.lower():
            raise RuntimeError(f"{label} simulation reverted: {err_msg}") from e
        # Non-revert errors (e.g. network issues) — continue and let tx fail naturally
        print(f"\n  [WARN] {label} eth_call failed (non-revert): {err_msg}")

    # Estimate gas with buffer
    try:
        estimated = w3.eth.estimate_gas({
            "to": tx["to"],
            "from": sender,
            "data": tx["data"],
            "value": tx.get("value", 0),
        })
        gas_limit = int(estimated * GAS_BUFFER)
    except Exception as e:
        # Fallback: use 10M if estimation fails
        print(f"\n  [WARN] {label} gas estimation failed ({e}), using 10M fallback")
        gas_limit = 10_000_000

    # Rebuild with proper gas limit
    tx["gas"] = gas_limit
    tx["nonce"] = w3.eth.get_transaction_count(sender)

    signed = w3.eth.account.sign_transaction(tx, sender_key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=timeout)

    if receipt["status"] != 1:
        raise RuntimeError(
            f"{label} reverted on-chain (gas_used={receipt['gasUsed']}, "
            f"gas_limit={gas_limit})"
        )

    return receipt


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module")
def monad_w3():
    rpc_url = os.environ["MONAD_RPC_URL"]
    w3 = Web3(Web3.HTTPProvider(rpc_url, request_kwargs={"timeout": 60}))
    assert w3.is_connected(), f"Cannot connect to Monad at {rpc_url}"
    return w3


@pytest.fixture(scope="module")
def deployer_key():
    key = os.environ["DEPLOYER_PRIVATE_KEY"]
    if not key.startswith("0x"):
        key = f"0x{key}"
    return key


@pytest.fixture(scope="module")
def deployer_address(monad_w3, deployer_key):
    account = monad_w3.eth.account.from_key(deployer_key)
    return account.address


@pytest.fixture(scope="module")
def monad_contracts(monad_w3, deployer_address, deployer_key):
    """Deploy or reuse benchmark contracts on Monad.

    Uses deploy_benchmark_contracts() which:
    - Deploys via web3.py (not forge script) with deployer as owner
    - Uses MockLendingAdapter (no real Morpho dependency)
    - No TimelockController (deployer keeps admin access)
    - Pre-configures denominations, adapter, and VKs

    If VAULT_ADDRESS + PM_ADDRESS + TOKEN_ADDRESS are set, uses those instead.
    """
    # Balance check
    balance = monad_w3.eth.get_balance(deployer_address)
    gas_price = monad_w3.eth.gas_price
    print(f"\n  Deployer: {deployer_address}")
    print(f"  Balance: {balance / 10**18:.6f} MON")
    print(f"  Gas price: {gas_price / 10**9:.2f} gwei")

    if _has_deployed_contracts():
        vault_addr = os.environ["VAULT_ADDRESS"]
        pm_addr = os.environ["PM_ADDRESS"]
        token_addr = os.environ["TOKEN_ADDRESS"]
        print(f"  Reusing contracts: vault={vault_addr}, pm={pm_addr}, token={token_addr}")
    else:
        if balance < MIN_BALANCE_WEI:
            pytest.skip(
                f"Insufficient balance: {balance / 10**18:.4f} MON < "
                f"{MIN_BALANCE_WEI / 10**18:.1f} MON minimum. "
                f"Fund {deployer_address} with testnet MON."
            )

        from helpers.deployer import deploy_benchmark_contracts

        addrs = deploy_benchmark_contracts(monad_w3, deployer_address, deployer_key)
        vault_addr = addrs.privacy_vault
        pm_addr = addrs.position_manager
        token_addr = addrs.token

        # Print addresses for reuse
        print(f"\n  Deployed contracts:")
        print(f"    VAULT_ADDRESS={vault_addr}")
        print(f"    PM_ADDRESS={pm_addr}")
        print(f"    TOKEN_ADDRESS={token_addr}")
        print(f"  Set these in .env to skip deploy on next run.")

    # Use a default gas limit (will be overridden by _send_with_estimate)
    vault = VaultClient(monad_w3, vault_addr, gas_limit=10_000_000)
    pm = PMClient(monad_w3, pm_addr)
    token = ERC20Client(monad_w3, token_addr)

    # Validate contract setup via view calls
    try:
        root = pm.get_root()
        assert root is not None, "PM.getRoot() returned None"
        print(f"  PM root: {root.hex()[:16]}...")

        denom_ok = vault.contract.functions.allowedDenominations(
            Web3.to_checksum_address(token_addr), DEPOSIT_AMOUNT
        ).call()
        print(f"  Denomination {DEPOSIT_AMOUNT / 10**18:.1f} allowed: {denom_ok}")

        adapter = vault.contract.functions.adapters(MORPHO_PROTOCOL_ID).call()
        print(f"  Adapter[0]: {adapter}")
        assert adapter != "0x" + "00" * 20, "No adapter registered at protocol 0"
    except Exception as e:
        pytest.fail(f"Contract validation failed: {e}")

    return {
        "vault": vault,
        "pm": pm,
        "token": token,
        "token_address": token_addr,
    }


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestMonadConnection:
    def test_monad_connection(self, monad_w3, deployer_address):
        """Verify RPC connectivity, chain ID, and deployer balance."""
        chain_id = monad_w3.eth.chain_id
        assert chain_id > 0, "Invalid chain ID"
        block = monad_w3.eth.block_number
        assert block >= 0, "Cannot read block number"
        balance = monad_w3.eth.get_balance(deployer_address)
        print(f"\nMonad chain_id={chain_id}, block={block}")
        print(f"Deployer balance: {balance / 10**18:.6f} MON")


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestMonadDepositGas:
    def test_deposit_gas_monad(self, monad_w3, monad_contracts, deployer_address, deployer_key):
        """Measure deposit gas on Monad."""
        vault = monad_contracts["vault"]
        token = monad_contracts["token"]
        token_addr = monad_contracts["token_address"]

        # Mint and approve
        _send_with_estimate(
            monad_w3,
            token.contract.functions.mint(deployer_address, 10 * DEPOSIT_AMOUNT),
            deployer_address, deployer_key, label="mint",
        )
        _send_with_estimate(
            monad_w3,
            token.contract.functions.approve(vault.address, 2**256 - 1),
            deployer_address, deployer_key, label="approve",
        )

        commitment = random_commitment(2000)
        pis = deposit_public_inputs()

        receipt = _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                commitment, DEPOSIT_AMOUNT,
                Web3.to_checksum_address(token_addr),
                MORPHO_PROTOCOL_ID, MOCK_PROOF, pis,
            ),
            deployer_address, deployer_key, label="deposit",
        )

        gas_used = receipt["gasUsed"]
        assert gas_used < THRESHOLDS["deposit_cold"], f"deposit: {gas_used:,} gas"
        print(f"\nMonad deposit gas: {gas_used:,}")


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestMonadBorrowGas:
    def test_borrow_gas_monad(self, monad_w3, monad_contracts, deployer_address, deployer_key):
        """Measure borrow gas on Monad (requires prior deposit)."""
        vault = monad_contracts["vault"]
        pm = monad_contracts["pm"]
        token = monad_contracts["token"]
        token_addr = monad_contracts["token_address"]

        # Setup: deposit
        _send_with_estimate(
            monad_w3,
            token.contract.functions.mint(deployer_address, 10 * DEPOSIT_AMOUNT),
            deployer_address, deployer_key, label="mint",
        )
        _send_with_estimate(
            monad_w3,
            token.contract.functions.approve(vault.address, 2**256 - 1),
            deployer_address, deployer_key, label="approve",
        )
        c = random_commitment(2010)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c, DEPOSIT_AMOUNT,
                Web3.to_checksum_address(token_addr),
                MORPHO_PROTOCOL_ID, MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit-setup",
        )

        root = pm.get_root()
        null = random_nullifier(2010)
        new_c = random_commitment(2011)
        b_pis = borrow_public_inputs(root, null, new_c, DEPOSIT_AMOUNT // 4, deployer_address)

        receipt = _send_with_estimate(
            monad_w3,
            vault.contract.functions.borrow(MOCK_PROOF, b_pis),
            deployer_address, deployer_key, label="borrow",
        )

        gas_used = receipt["gasUsed"]
        assert gas_used < THRESHOLDS["borrow"], f"borrow: {gas_used:,} gas"
        print(f"\nMonad borrow gas: {gas_used:,}")


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestMonadRepayGas:
    def test_repay_gas_monad(self, monad_w3, monad_contracts, deployer_address, deployer_key):
        """Measure repay gas on Monad."""
        vault = monad_contracts["vault"]
        pm = monad_contracts["pm"]
        token = monad_contracts["token"]
        token_addr = monad_contracts["token_address"]

        # Setup: deposit + borrow
        _send_with_estimate(
            monad_w3,
            token.contract.functions.mint(deployer_address, 10 * DEPOSIT_AMOUNT),
            deployer_address, deployer_key, label="mint",
        )
        _send_with_estimate(
            monad_w3,
            token.contract.functions.approve(vault.address, 2**256 - 1),
            deployer_address, deployer_key, label="approve",
        )
        c1 = random_commitment(2020)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c1, DEPOSIT_AMOUNT,
                Web3.to_checksum_address(token_addr),
                MORPHO_PROTOCOL_ID, MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit-setup",
        )

        root1 = pm.get_root()
        null1 = random_nullifier(2020)
        c2 = random_commitment(2021)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.borrow(
                MOCK_PROOF,
                borrow_public_inputs(root1, null1, c2, DEPOSIT_AMOUNT // 4, deployer_address),
            ),
            deployer_address, deployer_key, label="borrow-setup",
        )

        # Repay
        root2 = pm.get_root()
        null2 = random_nullifier(2021)
        c3 = random_commitment(2022)
        r_pis = repay_public_inputs(root2, null2, c3)

        receipt = _send_with_estimate(
            monad_w3,
            vault.contract.functions.repay(
                MOCK_PROOF, r_pis, DEPOSIT_AMOUNT // 4,
                Web3.to_checksum_address(token_addr),
            ),
            deployer_address, deployer_key, label="repay",
        )

        gas_used = receipt["gasUsed"]
        assert gas_used < THRESHOLDS["repay"], f"repay: {gas_used:,} gas"
        print(f"\nMonad repay gas: {gas_used:,}")


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestMonadWithdrawGas:
    def test_withdraw_gas_monad(self, monad_w3, monad_contracts, deployer_address, deployer_key):
        """Measure withdraw gas on Monad."""
        vault = monad_contracts["vault"]
        pm = monad_contracts["pm"]
        token = monad_contracts["token"]
        token_addr = monad_contracts["token_address"]

        # Setup: deposit
        _send_with_estimate(
            monad_w3,
            token.contract.functions.mint(deployer_address, 10 * DEPOSIT_AMOUNT),
            deployer_address, deployer_key, label="mint",
        )
        _send_with_estimate(
            monad_w3,
            token.contract.functions.approve(vault.address, 2**256 - 1),
            deployer_address, deployer_key, label="approve",
        )
        c = random_commitment(2030)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c, DEPOSIT_AMOUNT,
                Web3.to_checksum_address(token_addr),
                MORPHO_PROTOCOL_ID, MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit-setup",
        )

        root = pm.get_root()
        null = random_nullifier(2030)
        new_c = random_commitment(2031)
        w_pis = withdraw_public_inputs(root, null, new_c, DEPOSIT_AMOUNT // 2, deployer_address)

        receipt = _send_with_estimate(
            monad_w3,
            vault.contract.functions.withdraw(MOCK_PROOF, w_pis),
            deployer_address, deployer_key, label="withdraw",
        )

        gas_used = receipt["gasUsed"]
        assert gas_used < THRESHOLDS["withdraw"], f"withdraw: {gas_used:,} gas"
        print(f"\nMonad withdraw gas: {gas_used:,}")


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestMonadLiquidateGas:
    def test_liquidate_gas_monad(self, monad_w3, monad_contracts, deployer_address, deployer_key):
        """Measure liquidate gas on Monad."""
        vault = monad_contracts["vault"]
        pm = monad_contracts["pm"]
        token = monad_contracts["token"]
        token_addr = monad_contracts["token_address"]

        # Setup: deposit
        _send_with_estimate(
            monad_w3,
            token.contract.functions.mint(deployer_address, 10 * DEPOSIT_AMOUNT),
            deployer_address, deployer_key, label="mint",
        )
        _send_with_estimate(
            monad_w3,
            token.contract.functions.approve(vault.address, 2**256 - 1),
            deployer_address, deployer_key, label="approve",
        )
        c = random_commitment(2040)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c, DEPOSIT_AMOUNT,
                Web3.to_checksum_address(token_addr),
                MORPHO_PROTOCOL_ID, MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit-setup",
        )

        root = pm.get_root()
        null = random_nullifier(2040)
        new_c = random_commitment(2041)
        l_pis = liquidate_public_inputs(
            root, null, new_c,
            collateral=DEPOSIT_AMOUNT, debt=DEPOSIT_AMOUNT // 2,
            liquidator=deployer_address,
        )

        receipt = _send_with_estimate(
            monad_w3,
            vault.contract.functions.liquidate(MOCK_PROOF, l_pis),
            deployer_address, deployer_key, label="liquidate",
        )

        gas_used = receipt["gasUsed"]
        assert gas_used < THRESHOLDS["liquidate"], f"liquidate: {gas_used:,} gas"
        print(f"\nMonad liquidate gas: {gas_used:,}")


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestGasComparisonReport:
    def test_gas_comparison_report(self, monad_w3, monad_contracts, deployer_address, deployer_key):
        """Run all operations, compare with Anvil baseline, write JSON report."""
        anvil_data = None
        if ANVIL_RESULTS_PATH.exists():
            anvil_data = json.loads(ANVIL_RESULTS_PATH.read_text())

        vault = monad_contracts["vault"]
        pm = monad_contracts["pm"]
        token = monad_contracts["token"]
        token_addr = monad_contracts["token_address"]
        cs_token = Web3.to_checksum_address(token_addr)

        _send_with_estimate(
            monad_w3,
            token.contract.functions.mint(deployer_address, 100 * DEPOSIT_AMOUNT),
            deployer_address, deployer_key, label="mint",
        )
        _send_with_estimate(
            monad_w3,
            token.contract.functions.approve(vault.address, 2**256 - 1),
            deployer_address, deployer_key, label="approve",
        )

        monad_results = {}

        # Deposit cold
        c1 = random_commitment(2100)
        r1 = _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c1, DEPOSIT_AMOUNT, cs_token, MORPHO_PROTOCOL_ID,
                MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit_cold",
        )
        monad_results["deposit_cold"] = {"gas_used": r1["gasUsed"], "status": r1["status"]}

        # Deposit warm
        c2 = random_commitment(2101)
        r2 = _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c2, DEPOSIT_AMOUNT, cs_token, MORPHO_PROTOCOL_ID,
                MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit_warm",
        )
        monad_results["deposit_warm"] = {"gas_used": r2["gasUsed"], "status": r2["status"]}

        # Borrow
        root = pm.get_root()
        null1 = random_nullifier(2100)
        c3 = random_commitment(2102)
        r3 = _send_with_estimate(
            monad_w3,
            vault.contract.functions.borrow(
                MOCK_PROOF,
                borrow_public_inputs(root, null1, c3, DEPOSIT_AMOUNT // 4, deployer_address),
            ),
            deployer_address, deployer_key, label="borrow",
        )
        monad_results["borrow"] = {"gas_used": r3["gasUsed"], "status": r3["status"]}

        # Repay
        root2 = pm.get_root()
        null2 = random_nullifier(2101)
        c4 = random_commitment(2103)
        r4 = _send_with_estimate(
            monad_w3,
            vault.contract.functions.repay(
                MOCK_PROOF, repay_public_inputs(root2, null2, c4),
                DEPOSIT_AMOUNT // 4, cs_token,
            ),
            deployer_address, deployer_key, label="repay",
        )
        monad_results["repay"] = {"gas_used": r4["gasUsed"], "status": r4["status"]}

        # Withdraw
        root3 = pm.get_root()
        null3 = random_nullifier(2102)
        c5 = random_commitment(2104)
        r5 = _send_with_estimate(
            monad_w3,
            vault.contract.functions.withdraw(
                MOCK_PROOF,
                withdraw_public_inputs(root3, null3, c5, DEPOSIT_AMOUNT // 2, deployer_address),
            ),
            deployer_address, deployer_key, label="withdraw",
        )
        monad_results["withdraw"] = {"gas_used": r5["gasUsed"], "status": r5["status"]}

        # Liquidate (needs a fresh deposit)
        c6_setup = random_commitment(2105)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c6_setup, DEPOSIT_AMOUNT, cs_token, MORPHO_PROTOCOL_ID,
                MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit-for-liquidate",
        )
        root4 = pm.get_root()
        null4 = random_nullifier(2103)
        c6 = random_commitment(2106)
        r6 = _send_with_estimate(
            monad_w3,
            vault.contract.functions.liquidate(
                MOCK_PROOF,
                liquidate_public_inputs(
                    root4, null4, c6, DEPOSIT_AMOUNT,
                    DEPOSIT_AMOUNT // 2, liquidator=deployer_address,
                ),
            ),
            deployer_address, deployer_key, label="liquidate",
        )
        monad_results["liquidate"] = {"gas_used": r6["gasUsed"], "status": r6["status"]}

        # Build comparison report
        comparison = {}
        for op in monad_results:
            entry = {"monad_gas": monad_results[op]["gas_used"]}
            if anvil_data and op in anvil_data.get("operations", {}):
                anvil_gas = anvil_data["operations"][op]["gas_used"]
                entry["anvil_gas"] = anvil_gas
                if anvil_gas > 0:
                    entry["diff_pct"] = round(
                        (monad_results[op]["gas_used"] - anvil_gas) / anvil_gas * 100, 2
                    )
            comparison[op] = entry

        output = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "network": "monad",
            "chain_id": monad_contracts["vault"].w3.eth.chain_id,
            "operations": monad_results,
            "comparison": comparison,
            "thresholds": THRESHOLDS,
        }

        MONAD_RESULTS_PATH.write_text(json.dumps(output, indent=2) + "\n")

        # Print comparison table
        print("\n" + "=" * 70)
        print("GAS COMPARISON: Anvil vs Monad")
        print("=" * 70)
        print(f"  {'Operation':20s} {'Anvil':>12s} {'Monad':>12s} {'Diff':>8s}")
        print("-" * 70)
        for op, data in comparison.items():
            anvil_str = (
                f"{data.get('anvil_gas', 'N/A'):>12,}"
                if "anvil_gas" in data
                else f"{'N/A':>12s}"
            )
            monad_str = f"{data['monad_gas']:>12,}"
            diff_str = (
                f"{data.get('diff_pct', 'N/A'):>7}%"
                if "diff_pct" in data
                else f"{'N/A':>8s}"
            )
            print(f"  {op:20s} {anvil_str} {monad_str} {diff_str}")
        print("=" * 70)
