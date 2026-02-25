"""Monad testnet UUPS upgrade validation tests — env-gated.

Deploys a fresh contract stack with deployer-as-owner (no timelock) to test
UUPS upgrade mechanics on real Monad EVM. Verifies state preservation across
upgrades.

Required env vars:
  - MONAD_RPC_URL: Monad testnet RPC endpoint
  - DEPLOYER_PRIVATE_KEY: Private key with funded account
"""

import os

import pytest
from web3 import Web3
from web3.exceptions import ContractLogicError

from fixtures.notes import (
    MOCK_PROOF,
    deposit_public_inputs,
    random_commitment,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from helpers.contract_client import ERC20Client, PMClient, VaultClient

pytestmark = pytest.mark.testnet

SKIP_REASON = "Monad env vars not set (MONAD_RPC_URL, DEPLOYER_PRIVATE_KEY)"
MIN_BALANCE_WEI = 3 * 10**18  # 3 MON (deploy + upgrade + operations)
GAS_BUFFER = 1.5


def _has_monad_config() -> bool:
    return all(
        os.environ.get(v) for v in ["MONAD_RPC_URL", "DEPLOYER_PRIVATE_KEY"]
    )


def _send_with_estimate(
    w3: Web3,
    tx_builder,
    sender: str,
    sender_key: str,
    label: str = "",
    timeout: int = 120,
) -> dict:
    """Build, estimate gas, simulate, then send a transaction."""
    tx = tx_builder.build_transaction({
        "from": sender,
        "nonce": w3.eth.get_transaction_count(sender),
        "gas": 30_000_000,
        "gasPrice": w3.eth.gas_price,
    })

    try:
        w3.eth.call({"to": tx["to"], "from": sender, "data": tx["data"]})
    except ContractLogicError as e:
        raise RuntimeError(f"{label} simulation reverted: {e}") from e
    except Exception as e:
        err_msg = str(e)
        if "revert" in err_msg.lower() or "execution reverted" in err_msg.lower():
            raise RuntimeError(f"{label} simulation reverted: {err_msg}") from e

    try:
        estimated = w3.eth.estimate_gas({
            "to": tx["to"],
            "from": sender,
            "data": tx["data"],
            "value": tx.get("value", 0),
        })
        gas_limit = int(estimated * GAS_BUFFER)
    except Exception:
        gas_limit = 10_000_000

    tx["gas"] = gas_limit
    tx["nonce"] = w3.eth.get_transaction_count(sender)

    signed = w3.eth.account.sign_transaction(tx, sender_key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=timeout)

    if receipt["status"] != 1:
        raise RuntimeError(
            f"{label} reverted on-chain (gas_used={receipt['gasUsed']})"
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
    return monad_w3.eth.account.from_key(deployer_key).address


@pytest.fixture(scope="module")
def upgrade_contracts(monad_w3, deployer_address, deployer_key):
    """Deploy a fresh stack with deployer-as-owner (no timelock) for upgrade testing."""
    balance = monad_w3.eth.get_balance(deployer_address)
    print(f"\n  Deployer: {deployer_address}")
    print(f"  Balance: {balance / 10**18:.6f} MON")

    if balance < MIN_BALANCE_WEI:
        pytest.skip(
            f"Insufficient balance: {balance / 10**18:.4f} MON < "
            f"{MIN_BALANCE_WEI / 10**18:.1f} MON minimum"
        )

    from helpers.deployer import deploy_benchmark_contracts

    addrs = deploy_benchmark_contracts(monad_w3, deployer_address, deployer_key)
    print(f"\n  Deployed for upgrade testing:")
    print(f"    Vault proxy:  {addrs.privacy_vault}")
    print(f"    PM proxy:     {addrs.position_manager}")
    print(f"    Token:        {addrs.token}")

    vault = VaultClient(monad_w3, addrs.privacy_vault, gas_limit=10_000_000)
    pm = PMClient(monad_w3, addrs.position_manager)
    token = ERC20Client(monad_w3, addrs.token)

    # Mint and approve tokens
    _send_with_estimate(
        monad_w3,
        token.contract.functions.mint(deployer_address, 50 * DEPOSIT_AMOUNT),
        deployer_address, deployer_key, label="mint",
    )
    _send_with_estimate(
        monad_w3,
        token.contract.functions.approve(vault.address, 2**256 - 1),
        deployer_address, deployer_key, label="approve",
    )

    return {
        "vault": vault,
        "pm": pm,
        "token": token,
        "token_address": addrs.token,
        "vault_proxy": addrs.privacy_vault,
        "pm_proxy": addrs.position_manager,
    }


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestVaultUpgrade:
    def test_vault_upgrade_preserves_state(
        self, monad_w3, upgrade_contracts, deployer_address, deployer_key
    ):
        """Deposit on V1, upgrade to new impl, verify state preserved."""
        vault = upgrade_contracts["vault"]
        pm = upgrade_contracts["pm"]
        token_addr = upgrade_contracts["token_address"]
        vault_proxy = upgrade_contracts["vault_proxy"]
        cs_token = Web3.to_checksum_address(token_addr)

        # Record initial state
        leaf_before = pm.contract.functions.nextLeafIndex().call()
        root_before = pm.get_root()

        # Deposit on V1
        c1 = random_commitment(4000)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c1, DEPOSIT_AMOUNT, cs_token,
                MORPHO_PROTOCOL_ID, MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit-v1",
        )
        leaf_after_deposit = pm.contract.functions.nextLeafIndex().call()
        root_after_deposit = pm.get_root()
        print(f"\n  V1 deposit: leaf {leaf_before} -> {leaf_after_deposit}")

        # Deploy new implementation (same code, simulates V2)
        from helpers.deployer import deploy_v2_implementation, upgrade_proxy

        new_impl = deploy_v2_implementation(
            monad_w3, "PrivacyVaultUpgradeable",
            deployer_address, deployer_key,
        )
        print(f"  New vault impl: {new_impl}")

        # Upgrade
        receipt = upgrade_proxy(
            monad_w3, vault_proxy, new_impl,
            deployer_address, deployer_key,
        )
        assert receipt["status"] == 1
        print(f"  Upgrade tx gas: {receipt['gasUsed']:,}")

        # Verify state preserved
        leaf_after_upgrade = pm.contract.functions.nextLeafIndex().call()
        root_after_upgrade = pm.get_root()
        verifier_after = vault.contract.functions.zkVerifier().call()
        pm_after = vault.contract.functions.positionManager().call()

        assert leaf_after_upgrade == leaf_after_deposit, (
            f"nextLeafIndex changed: {leaf_after_deposit} -> {leaf_after_upgrade}"
        )
        assert root_after_upgrade == root_after_deposit, "Merkle root changed after upgrade"
        assert verifier_after != "0x" + "00" * 20, "zkVerifier reset after upgrade"
        assert pm_after != "0x" + "00" * 20, "positionManager reset after upgrade"
        print(f"  State preserved after vault upgrade.")


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestPMUpgrade:
    def test_pm_upgrade_preserves_merkle(
        self, monad_w3, upgrade_contracts, deployer_address, deployer_key
    ):
        """Insert leaf, upgrade PM, verify root + nextLeafIndex preserved."""
        vault = upgrade_contracts["vault"]
        pm = upgrade_contracts["pm"]
        pm_proxy = upgrade_contracts["pm_proxy"]
        token_addr = upgrade_contracts["token_address"]
        cs_token = Web3.to_checksum_address(token_addr)

        # Deposit to insert a leaf
        c1 = random_commitment(4010)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c1, DEPOSIT_AMOUNT, cs_token,
                MORPHO_PROTOCOL_ID, MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit-for-pm",
        )

        leaf_before = pm.contract.functions.nextLeafIndex().call()
        root_before = pm.get_root()
        print(f"\n  Pre-upgrade: leaf={leaf_before}, root={root_before.hex()[:16]}...")

        # Deploy new PM implementation
        from helpers.deployer import deploy_v2_implementation, upgrade_proxy

        new_impl = deploy_v2_implementation(
            monad_w3, "PositionManagerUpgradeable",
            deployer_address, deployer_key,
        )
        print(f"  New PM impl: {new_impl}")

        # Upgrade PM proxy
        receipt = upgrade_proxy(
            monad_w3, pm_proxy, new_impl,
            deployer_address, deployer_key,
        )
        assert receipt["status"] == 1
        print(f"  PM upgrade gas: {receipt['gasUsed']:,}")

        # Verify state preserved
        leaf_after = pm.contract.functions.nextLeafIndex().call()
        root_after = pm.get_root()

        assert leaf_after == leaf_before, (
            f"nextLeafIndex changed: {leaf_before} -> {leaf_after}"
        )
        assert root_after == root_before, (
            f"Merkle root changed: {root_before.hex()[:16]} -> {root_after.hex()[:16]}"
        )
        print(f"  PM state preserved after upgrade.")


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestOperationsAfterUpgrade:
    def test_operations_after_upgrade(
        self, monad_w3, upgrade_contracts, deployer_address, deployer_key
    ):
        """Upgrade vault, then perform a new deposit to verify it still works."""
        vault = upgrade_contracts["vault"]
        pm = upgrade_contracts["pm"]
        vault_proxy = upgrade_contracts["vault_proxy"]
        token_addr = upgrade_contracts["token_address"]
        cs_token = Web3.to_checksum_address(token_addr)

        leaf_before = pm.contract.functions.nextLeafIndex().call()

        # Deploy new vault implementation and upgrade
        from helpers.deployer import deploy_v2_implementation, upgrade_proxy

        new_impl = deploy_v2_implementation(
            monad_w3, "PrivacyVaultUpgradeable",
            deployer_address, deployer_key,
        )
        upgrade_proxy(
            monad_w3, vault_proxy, new_impl,
            deployer_address, deployer_key,
        )
        print(f"\n  Vault upgraded to {new_impl}")

        # Perform deposit after upgrade
        c = random_commitment(4020)
        receipt = _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c, DEPOSIT_AMOUNT, cs_token,
                MORPHO_PROTOCOL_ID, MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit-post-upgrade",
        )

        assert receipt["status"] == 1
        leaf_after = pm.contract.functions.nextLeafIndex().call()
        assert leaf_after == leaf_before + 1, (
            f"Deposit after upgrade failed: leaf {leaf_before} -> {leaf_after}"
        )
        print(f"  Post-upgrade deposit OK (gas: {receipt['gasUsed']:,})")
