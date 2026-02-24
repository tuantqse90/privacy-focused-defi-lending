"""Root conftest — session-scoped fixtures for all integration tests.

Lifecycle:
  1. Start Anvil subprocess (session scope)
  2. Deploy all contracts via forge script (session scope)
  3. Deploy MockERC20 and configure denominations (session scope)
  4. Snapshot/revert per test for isolation (function scope, NOT autouse)

Pure Python tests (privacy/test_anonymity_set, privacy/test_commitment,
performance/test_merkle_bench) do not request any Anvil fixtures and
can run without Foundry installed.
"""

import shutil

import pytest
from web3 import Web3

from fixtures.wallets import ALICE, BOB, CHARLIE, DEPLOYER, RELAYER_OPERATOR
from helpers.anvil import AnvilProcess
from helpers.contract_client import ERC20Client, LiquidationKeyRegistryClient, PMClient, RelayerClient, VaultClient
from helpers.deployer import DeployedAddresses, deploy_contracts, deploy_mock_adapter, deploy_mock_erc20

ANVIL_PORT = 8546
DEPOSIT_AMOUNT = 10**18  # 1 token


def _has_binary(name: str) -> bool:
    return shutil.which(name) is not None


# ---------------------------------------------------------------------------
# Session fixtures — start once, shared across tests that need Anvil
# ---------------------------------------------------------------------------


@pytest.fixture(scope="session")
def anvil():
    """Start and stop Anvil for the entire test session."""
    if not _has_binary("anvil"):
        pytest.skip("anvil not installed")
    proc = AnvilProcess()
    proc.start(port=ANVIL_PORT)
    yield proc
    proc.stop()


@pytest.fixture(scope="session")
def w3(anvil: AnvilProcess) -> Web3:
    """Web3 instance connected to the Anvil node."""
    return Web3(Web3.HTTPProvider(anvil.rpc_url))


@pytest.fixture(scope="session")
def addresses(anvil: AnvilProcess) -> DeployedAddresses:
    """Deploy all contracts via forge script. Returns deployed addresses."""
    if not _has_binary("forge"):
        pytest.skip("forge not installed")
    return deploy_contracts(anvil.rpc_url, DEPLOYER.private_key)


@pytest.fixture(scope="session")
def token_address(w3: Web3) -> str:
    """Deploy MockERC20 and return its address."""
    return deploy_mock_erc20(w3, DEPLOYER.address, DEPLOYER.private_key)


@pytest.fixture(scope="session")
def setup_env(
    w3: Web3,
    addresses: DeployedAddresses,
    token_address: str,
) -> None:
    """One-time setup: deploy mock adapter, set denominations, authorize relayer, fund users.

    The deploy script registers MorphoAdapter with a placeholder Morpho address (deployer EOA).
    MorphoAdapter.supply() would call morpho.supply() on an EOA and revert. We replace it
    with MockLendingAdapter (no-op) for E2E testing.
    """
    vault = VaultClient(w3, addresses.privacy_vault)
    relayer = RelayerClient(w3, addresses.relayer)
    token = ERC20Client(w3, token_address)

    # Deploy MockLendingAdapter and re-register as protocolId 0
    mock_adapter_addr = deploy_mock_adapter(w3, DEPLOYER.address, DEPLOYER.private_key)
    tx = vault.contract.functions.registerAdapter(
        0, Web3.to_checksum_address(mock_adapter_addr)
    ).build_transaction(
        {
            "from": DEPLOYER.address,
            "nonce": w3.eth.get_transaction_count(DEPLOYER.address),
            "gas": 200_000,
            "gasPrice": w3.eth.gas_price,
        }
    )
    signed = w3.eth.account.sign_transaction(tx, DEPLOYER.private_key)
    tx_hash = w3.eth.send_raw_transaction(signed.rawTransaction)
    w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    # Set allowed denomination
    vault.set_denomination(
        token_address, DEPOSIT_AMOUNT, True, DEPLOYER.address, DEPLOYER.private_key
    )

    # Authorize relayer operator
    relayer.add_relayer(
        RELAYER_OPERATOR.address, DEPLOYER.address, DEPLOYER.private_key
    )

    # Mint tokens to alice, bob, charlie and approve vault
    for account in [ALICE, BOB, CHARLIE]:
        token.mint(
            account.address, 100 * DEPOSIT_AMOUNT, DEPLOYER.address, DEPLOYER.private_key
        )
        token.approve(
            addresses.privacy_vault,
            2**256 - 1,
            account.address,
            account.private_key,
        )


# ---------------------------------------------------------------------------
# Function-scope fixture — snapshot/revert for test isolation
# NOT autouse — only activated by subdirectory conftest files
# ---------------------------------------------------------------------------


@pytest.fixture
def anvil_snapshot(anvil: AnvilProcess, w3: Web3, setup_env: None):
    """Snapshot before test, revert after — ensures test isolation.

    Tests that interact with Anvil should request this fixture
    (via subdirectory autouse conftest or directly).
    """
    snap = anvil.snapshot(w3)
    yield
    anvil.revert(w3, snap)


# ---------------------------------------------------------------------------
# Convenience fixtures — pre-built clients
# ---------------------------------------------------------------------------


@pytest.fixture
def vault(w3: Web3, addresses: DeployedAddresses) -> VaultClient:
    return VaultClient(w3, addresses.privacy_vault)


@pytest.fixture
def pm(w3: Web3, addresses: DeployedAddresses) -> PMClient:
    return PMClient(w3, addresses.position_manager)


@pytest.fixture
def relayer_contract(w3: Web3, addresses: DeployedAddresses) -> RelayerClient:
    return RelayerClient(w3, addresses.relayer)


@pytest.fixture
def token(w3: Web3, token_address: str) -> ERC20Client:
    return ERC20Client(w3, token_address)


@pytest.fixture
def lkr(w3: Web3, addresses: DeployedAddresses) -> LiquidationKeyRegistryClient:
    if not addresses.liquidation_key_registry:
        pytest.skip("LiquidationKeyRegistry not deployed")
    return LiquidationKeyRegistryClient(w3, addresses.liquidation_key_registry)
