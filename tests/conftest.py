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
from helpers.contract_client import ERC20Client, LiquidationKeyRegistryClient, PMClient, RelayerClient, VaultClient, ViewKeyRegistryClient
from helpers.deployer import DeployedAddresses, deploy_contracts, deploy_mock_adapter, deploy_mock_erc20
from helpers.prover import HAS_NARGO, HAS_BB, ProofGenerator

ANVIL_PORT = 8546
ANVIL_PORT_REAL_ZK = 8547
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


def _send_impersonated_tx(w3: Web3, impersonated: str, to: str, data: bytes, gas: int = 500_000) -> dict:
    """Send a transaction from an impersonated account (Anvil-only).

    Funds the impersonated account with ETH if needed and impersonates it.
    """
    # Ensure the impersonated account has ETH for gas
    balance = w3.eth.get_balance(impersonated)
    if balance < 10 * 10**18:
        w3.provider.make_request("anvil_setBalance", [impersonated, hex(100 * 10**18)])
    w3.provider.make_request("anvil_impersonateAccount", [impersonated])
    tx_hash = w3.eth.send_transaction({
        "from": impersonated,
        "to": to,
        "data": data,
        "gas": gas,
        "gasPrice": w3.eth.gas_price,
    })
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)
    w3.provider.make_request("anvil_stopImpersonatingAccount", [impersonated])
    return receipt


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

    After DeployUpgradeable.s.sol, the vault is owned by the TimelockController. Admin calls
    use Anvil impersonation to bypass the timelock for testing.
    """
    vault = VaultClient(w3, addresses.privacy_vault)
    relayer = RelayerClient(w3, addresses.relayer)
    token = ERC20Client(w3, token_address)

    # Determine the vault owner (TimelockController after upgradeable deploy)
    vault_owner = addresses.timelock_controller or DEPLOYER.address

    # Deploy MockLendingAdapter and re-register as protocolId 0
    mock_adapter_addr = deploy_mock_adapter(w3, DEPLOYER.address, DEPLOYER.private_key)
    register_data = vault.contract.encode_abi(
        "registerAdapter", [0, Web3.to_checksum_address(mock_adapter_addr)]
    )
    _send_impersonated_tx(w3, vault_owner, addresses.privacy_vault, register_data)

    # Set allowed denomination via impersonation
    denom_data = vault.contract.encode_abi(
        "setAllowedDenomination", [Web3.to_checksum_address(token_address), DEPOSIT_AMOUNT, True]
    )
    _send_impersonated_tx(w3, vault_owner, addresses.privacy_vault, denom_data)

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
# Vault owner fixture — for admin calls via impersonation
# ---------------------------------------------------------------------------


@pytest.fixture
def vault_owner(w3: Web3, addresses: DeployedAddresses) -> str:
    """The address that owns the vault (timelock or deployer)."""
    return addresses.timelock_controller or DEPLOYER.address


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


@pytest.fixture
def vkr(w3: Web3, addresses: DeployedAddresses) -> ViewKeyRegistryClient:
    if not addresses.view_key_registry:
        pytest.skip("ViewKeyRegistry not deployed")
    return ViewKeyRegistryClient(w3, addresses.view_key_registry)


# ---------------------------------------------------------------------------
# Real ZK proof fixtures — separate Anvil instance with real circuit verifiers
# ---------------------------------------------------------------------------


@pytest.fixture(scope="session")
def real_zk_anvil():
    """Start a separate Anvil instance for real ZK proof tests."""
    if not _has_binary("anvil"):
        pytest.skip("anvil not installed")
    if not HAS_NARGO or not HAS_BB:
        pytest.skip("nargo or bb not installed")
    proc = AnvilProcess()
    proc.start(port=ANVIL_PORT_REAL_ZK)
    yield proc
    proc.stop()


@pytest.fixture(scope="session")
def real_zk_w3(real_zk_anvil: AnvilProcess) -> Web3:
    """Web3 instance for real ZK proof tests."""
    return Web3(Web3.HTTPProvider(real_zk_anvil.rpc_url))


@pytest.fixture(scope="session")
def real_zk_addresses(real_zk_anvil: AnvilProcess) -> DeployedAddresses:
    """Deploy contracts with real circuit verifiers."""
    if not _has_binary("forge"):
        pytest.skip("forge not installed")
    return deploy_contracts(
        real_zk_anvil.rpc_url,
        DEPLOYER.private_key,
        deploy_circuit_verifiers=True,
    )


@pytest.fixture(scope="session")
def real_zk_token_address(real_zk_w3: Web3) -> str:
    """Deploy MockERC20 on the real ZK Anvil instance."""
    return deploy_mock_erc20(real_zk_w3, DEPLOYER.address, DEPLOYER.private_key)


@pytest.fixture(scope="session")
def real_zk_setup(
    real_zk_w3: Web3,
    real_zk_addresses: DeployedAddresses,
    real_zk_token_address: str,
) -> None:
    """One-time setup for real ZK tests: mock adapter, denominations, fund users."""
    vault = VaultClient(real_zk_w3, real_zk_addresses.privacy_vault)
    token = ERC20Client(real_zk_w3, real_zk_token_address)
    vault_owner = real_zk_addresses.timelock_controller or DEPLOYER.address

    mock_adapter_addr = deploy_mock_adapter(real_zk_w3, DEPLOYER.address, DEPLOYER.private_key)
    register_data = vault.contract.encode_abi(
        "registerAdapter", [0, Web3.to_checksum_address(mock_adapter_addr)]
    )
    _send_impersonated_tx(real_zk_w3, vault_owner, real_zk_addresses.privacy_vault, register_data)

    denom_data = vault.contract.encode_abi(
        "setAllowedDenomination",
        [Web3.to_checksum_address(real_zk_token_address), DEPOSIT_AMOUNT, True],
    )
    _send_impersonated_tx(real_zk_w3, vault_owner, real_zk_addresses.privacy_vault, denom_data)

    for account in [ALICE, BOB, CHARLIE]:
        token.mint(
            account.address, 100 * DEPOSIT_AMOUNT, DEPLOYER.address, DEPLOYER.private_key
        )
        token.approve(
            real_zk_addresses.privacy_vault,
            2**256 - 1,
            account.address,
            account.private_key,
        )


@pytest.fixture
def real_zk_snapshot(real_zk_anvil: AnvilProcess, real_zk_w3: Web3, real_zk_setup: None):
    """Snapshot/revert for real ZK tests."""
    snap = real_zk_anvil.snapshot(real_zk_w3)
    yield
    real_zk_anvil.revert(real_zk_w3, snap)


@pytest.fixture
def real_zk_vault(real_zk_w3: Web3, real_zk_addresses: DeployedAddresses) -> VaultClient:
    return VaultClient(real_zk_w3, real_zk_addresses.privacy_vault, gas_limit=10_000_000)


@pytest.fixture
def real_zk_pm(real_zk_w3: Web3, real_zk_addresses: DeployedAddresses) -> PMClient:
    return PMClient(real_zk_w3, real_zk_addresses.position_manager)


@pytest.fixture
def real_zk_token(real_zk_w3: Web3, real_zk_token_address: str) -> ERC20Client:
    return ERC20Client(real_zk_w3, real_zk_token_address)


@pytest.fixture(scope="session")
def proof_generator() -> ProofGenerator:
    """ProofGenerator instance for real ZK proof generation."""
    if not HAS_NARGO or not HAS_BB:
        pytest.skip("nargo or bb not installed")
    return ProofGenerator()
