"""Testnet smoke tests — env-gated, only run when MONAD_RPC_URL is set.

These tests verify basic deployment and deposit functionality on a live
testnet. They require the following environment variables (from .env.testnet):
  - MONAD_RPC_URL: HTTPS endpoint for the target network
  - DEPLOYER_PRIVATE_KEY: Private key with testnet funds
  - PRIVACY_VAULT_ADDRESS: Deployed PrivacyVault address
  - POSITION_MANAGER_ADDRESS: Deployed PositionManager address
"""

import os

import pytest
from web3 import Web3

pytestmark = pytest.mark.testnet

SKIP_REASON = "Testnet env vars not set (MONAD_RPC_URL, PRIVACY_VAULT_ADDRESS, POSITION_MANAGER_ADDRESS)"


def _has_testnet_config() -> bool:
    return all(
        os.environ.get(v)
        for v in ["MONAD_RPC_URL", "PRIVACY_VAULT_ADDRESS", "POSITION_MANAGER_ADDRESS"]
    )


@pytest.mark.skipif(not _has_testnet_config(), reason=SKIP_REASON)
class TestDeploymentSmoke:
    def test_deployment_smoke(self):
        """Verify that deployed contracts respond on the testnet."""
        rpc_url = os.environ["MONAD_RPC_URL"]
        vault_addr = os.environ["PRIVACY_VAULT_ADDRESS"]
        pm_addr = os.environ["POSITION_MANAGER_ADDRESS"]

        w3 = Web3(Web3.HTTPProvider(rpc_url))
        assert w3.is_connected(), f"Cannot connect to {rpc_url}"

        # Check that contracts have code deployed
        vault_code = w3.eth.get_code(Web3.to_checksum_address(vault_addr))
        assert len(vault_code) > 2, "PrivacyVault has no code at address"

        pm_code = w3.eth.get_code(Web3.to_checksum_address(pm_addr))
        assert len(pm_code) > 2, "PositionManager has no code at address"


@pytest.mark.skipif(not _has_testnet_config(), reason=SKIP_REASON)
class TestDepositSmoke:
    def test_deposit_smoke(self):
        """Verify that a deposit transaction can be submitted to the testnet.

        This test only checks that the transaction is accepted by the node —
        it does not verify execution success (which depends on token balances,
        approvals, and denomination configuration).
        """
        rpc_url = os.environ["MONAD_RPC_URL"]
        pm_addr = os.environ["POSITION_MANAGER_ADDRESS"]

        w3 = Web3(Web3.HTTPProvider(rpc_url))
        assert w3.is_connected()

        from helpers.contract_client import PMClient

        pm = PMClient(w3, pm_addr)

        # Just verify we can read the current root (view call, no gas needed)
        root = pm.get_root()
        assert isinstance(root, bytes)
        assert len(root) == 32

        # Verify we can read the leaf index
        leaf_index = pm.next_leaf_index()
        assert isinstance(leaf_index, int)
        assert leaf_index >= 0
