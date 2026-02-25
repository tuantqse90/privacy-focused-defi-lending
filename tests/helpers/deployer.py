"""Deploy contracts via forge script and parse output addresses.

Runs `forge script DeployUpgradeable.s.sol` against a local Anvil instance,
parses the console.log output for contract addresses, and returns
a dict mapping contract name → checksummed address.
"""

import json as _json_mod
import os
import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

from web3 import Web3

# Project root → contracts directory
CONTRACTS_DIR = Path(__file__).resolve().parent.parent.parent / "contracts"
DEPLOYMENTS_DIR = Path(__file__).resolve().parent.parent.parent / "deployments"


@dataclass(frozen=True)
class DeployedAddresses:
    zk_verifier: str
    position_manager: str
    privacy_vault: str
    relayer: str
    morpho_adapter: str
    liquidation_key_registry: str = ""
    timelock_controller: str = ""
    view_key_registry: str = ""


@dataclass(frozen=True)
class DeploymentArtifact:
    """Parsed deployment artifact from deployments/<network>-latest.json."""
    network: str
    chain_id: int
    timestamp: str
    deployer: str
    contracts: dict[str, str] = field(default_factory=dict)

    @classmethod
    def from_json(cls, path: str | Path) -> "DeploymentArtifact":
        """Load a deployment artifact from a JSON file."""
        with open(path) as f:
            data = _json_mod.load(f)
        contracts = {
            k: Web3.to_checksum_address(v)
            for k, v in data.get("contracts", {}).items()
            if v
        }
        return cls(
            network=data["network"],
            chain_id=data["chain_id"],
            timestamp=data["timestamp"],
            deployer=Web3.to_checksum_address(data["deployer"]),
            contracts=contracts,
        )

    def to_deployed_addresses(self) -> "DeployedAddresses":
        """Convert to DeployedAddresses for compatibility."""
        return DeployedAddresses(
            zk_verifier=self.contracts.get("ZKVerifier", ""),
            position_manager=self.contracts.get("PositionManager", ""),
            privacy_vault=self.contracts.get("PrivacyVault", ""),
            relayer=self.contracts.get("Relayer", ""),
            morpho_adapter=self.contracts.get("MorphoAdapter", ""),
            liquidation_key_registry=self.contracts.get("LiquidationKeyRegistry", ""),
            timelock_controller=self.contracts.get("TimelockController", ""),
            view_key_registry=self.contracts.get("ViewKeyRegistry", ""),
        )


def load_testnet_deployment(network: str = "monad-testnet") -> DeploymentArtifact:
    """Load the latest deployment artifact for a network.

    Looks for deployments/<network>-latest.json first, then falls back to
    environment variables (PRIVACY_VAULT_ADDRESS, etc.).

    Raises:
        FileNotFoundError: If no artifact file and no env vars are set.
    """
    artifact_path = DEPLOYMENTS_DIR / f"{network}-latest.json"
    if artifact_path.exists():
        return DeploymentArtifact.from_json(artifact_path)

    # Fallback: construct from env vars
    env_contracts = {}
    env_map = {
        "ZKVerifier": "ZK_VERIFIER_ADDRESS",
        "PrivacyVault": "PRIVACY_VAULT_ADDRESS",
        "PositionManager": "POSITION_MANAGER_ADDRESS",
        "Relayer": "RELAYER_ADDRESS",
        "MorphoAdapter": "MORPHO_ADAPTER_ADDRESS",
        "TimelockController": "TIMELOCK_CONTROLLER_ADDRESS",
        "LiquidationKeyRegistry": "LIQUIDATION_KEY_REGISTRY_ADDRESS",
        "ViewKeyRegistry": "VIEW_KEY_REGISTRY_ADDRESS",
    }
    for name, env_var in env_map.items():
        addr = os.environ.get(env_var, "")
        if addr:
            env_contracts[name] = Web3.to_checksum_address(addr)

    if not env_contracts:
        raise FileNotFoundError(
            f"No deployment artifact at {artifact_path} and no env vars set. "
            f"Run scripts/deploy-testnet.sh first."
        )

    return DeploymentArtifact(
        network=network,
        chain_id=int(os.environ.get("MONAD_CHAIN_ID", "10143")),
        timestamp="",
        deployer=os.environ.get("DEPLOYER_ADDRESS", ""),
        contracts=env_contracts,
    )


def deploy_contracts(
    rpc_url: str,
    deployer_private_key: str,
    deploy_circuit_verifiers: bool = False,
) -> DeployedAddresses:
    """Run forge script DeployUpgradeable.s.sol and parse deployed addresses.

    Args:
        rpc_url: Anvil RPC URL (e.g. http://127.0.0.1:8546).
        deployer_private_key: Hex private key for the deployer account.
        deploy_circuit_verifiers: If True, deploy real Noir-generated circuit
            verifiers instead of legacy placeholder VKs.

    Returns:
        DeployedAddresses with checksummed contract addresses.

    Raises:
        RuntimeError: If forge script fails or addresses cannot be parsed.
    """
    env = os.environ.copy()
    # vm.envUint expects hex string WITH "0x" prefix
    key = deployer_private_key if deployer_private_key.startswith("0x") else f"0x{deployer_private_key}"
    env["DEPLOYER_PRIVATE_KEY"] = key

    if deploy_circuit_verifiers:
        env["DEPLOY_CIRCUIT_VERIFIERS"] = "true"

    result = subprocess.run(
        [
            "forge", "script",
            "script/DeployUpgradeable.s.sol",
            "--fork-url", rpc_url,
            "--broadcast",
            "-vvv",
        ],
        cwd=str(CONTRACTS_DIR),
        capture_output=True,
        text=True,
        env=env,
        timeout=300,
    )

    if result.returncode != 0:
        raise RuntimeError(
            f"forge script failed (exit {result.returncode}):\n"
            f"stdout: {result.stdout[-2000:]}\n"
            f"stderr: {result.stderr[-2000:]}"
        )

    output = result.stdout + result.stderr

    return _parse_addresses(output)


def _parse_addresses(output: str) -> DeployedAddresses:
    """Parse console.log address lines from forge script output."""
    # Pattern: "  ContractName: 0x<40hex>"
    address_re = re.compile(r"(\w+):\s+(0x[0-9a-fA-F]{40})")

    found: dict[str, str] = {}
    for match in address_re.finditer(output):
        name = match.group(1)
        addr = Web3.to_checksum_address(match.group(2))
        found[name] = addr

    required = ["ZKVerifier", "PositionManager", "PrivacyVault", "Relayer", "MorphoAdapter"]
    missing = [r for r in required if r not in found]
    if missing:
        raise RuntimeError(
            f"Could not parse addresses for: {missing}\n"
            f"Found: {found}\n"
            f"Output tail: {output[-1000:]}"
        )

    return DeployedAddresses(
        zk_verifier=found["ZKVerifier"],
        position_manager=found["PositionManager"],
        privacy_vault=found["PrivacyVault"],
        relayer=found["Relayer"],
        morpho_adapter=found["MorphoAdapter"],
        liquidation_key_registry=found.get("LiquidationKeyRegistry", ""),
        timelock_controller=found.get("TimelockController", ""),
        view_key_registry=found.get("ViewKeyRegistry", ""),
    )


def deploy_mock_erc20(w3: Web3, deployer_address: str, deployer_key: str) -> str:
    """Deploy MockERC20 using compiled bytecode from forge output.

    Returns the checksummed contract address.
    """
    import json

    artifact_path = CONTRACTS_DIR / "out" / "MockERC20.sol" / "MockERC20.json"
    if not artifact_path.exists():
        # Ensure contracts are compiled
        subprocess.run(
            ["forge", "build"],
            cwd=str(CONTRACTS_DIR),
            check=True,
            capture_output=True,
            timeout=120,
        )

    with open(artifact_path) as f:
        artifact = json.load(f)

    contract = w3.eth.contract(abi=artifact["abi"], bytecode=artifact["bytecode"]["object"])

    tx = contract.constructor("Mock Token", "MTK").build_transaction(
        {
            "from": deployer_address,
            "nonce": w3.eth.get_transaction_count(deployer_address),
            "gas": 2_000_000,
            "gasPrice": w3.eth.gas_price,
        }
    )

    signed = w3.eth.account.sign_transaction(tx, deployer_key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    if receipt["status"] != 1:
        raise RuntimeError("MockERC20 deployment failed")

    return Web3.to_checksum_address(receipt["contractAddress"])


@dataclass(frozen=True)
class BenchmarkAddresses:
    """Minimal addresses for gas benchmarking (no timelock, MockLendingAdapter)."""
    mock_verifier: str
    position_manager: str
    privacy_vault: str
    mock_adapter: str
    token: str


def _deploy_contract(
    w3: Web3,
    artifact_name: str,
    deployer_address: str,
    deployer_key: str,
    constructor_args: tuple = (),
    gas: int = 5_000_000,
    timeout: int = 120,
) -> str:
    """Deploy a contract from forge output. Returns checksummed address."""
    import json as _json

    artifact_path = CONTRACTS_DIR / "out" / f"{artifact_name}.sol" / f"{artifact_name}.json"
    if not artifact_path.exists():
        subprocess.run(
            ["forge", "build"], cwd=str(CONTRACTS_DIR),
            check=True, capture_output=True, timeout=300,
        )

    with open(artifact_path) as f:
        artifact = _json.load(f)

    contract = w3.eth.contract(abi=artifact["abi"], bytecode=artifact["bytecode"]["object"])
    tx = contract.constructor(*constructor_args).build_transaction({
        "from": deployer_address,
        "nonce": w3.eth.get_transaction_count(deployer_address),
        "gas": gas,
        "gasPrice": w3.eth.gas_price,
    })

    # Try to estimate gas for more accurate limit
    try:
        estimated = w3.eth.estimate_gas(tx)
        tx["gas"] = int(estimated * 1.3)
        tx["nonce"] = w3.eth.get_transaction_count(deployer_address)
    except Exception:
        pass  # Use provided gas limit as fallback

    signed = w3.eth.account.sign_transaction(tx, deployer_key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=timeout)
    if receipt["status"] != 1:
        raise RuntimeError(f"{artifact_name} deployment failed (gas: {receipt['gasUsed']})")
    return Web3.to_checksum_address(receipt["contractAddress"])


def _send_tx(
    w3: Web3,
    to: str,
    data: bytes,
    deployer_address: str,
    deployer_key: str,
    gas: int = 500_000,
    timeout: int = 60,
) -> dict:
    """Send a raw transaction. Returns receipt."""
    tx = {
        "from": deployer_address,
        "to": Web3.to_checksum_address(to),
        "nonce": w3.eth.get_transaction_count(deployer_address),
        "gas": gas,
        "gasPrice": w3.eth.gas_price,
        "data": data,
    }
    # Try to estimate gas for a tighter limit
    try:
        estimated = w3.eth.estimate_gas(tx)
        tx["gas"] = int(estimated * 1.3)
        tx["nonce"] = w3.eth.get_transaction_count(deployer_address)
    except Exception:
        pass  # Use provided gas limit as fallback
    signed = w3.eth.account.sign_transaction(tx, deployer_key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=timeout)
    if receipt["status"] != 1:
        raise RuntimeError(f"Transaction to {to} failed (gas: {receipt['gasUsed']})")
    return receipt


def deploy_benchmark_contracts(
    w3: Web3,
    deployer_address: str,
    deployer_key: str,
    deposit_amount: int = 10**18,
) -> BenchmarkAddresses:
    """Deploy a minimal contract stack for gas benchmarking.

    Unlike deploy_contracts() which uses forge script + TimelockController,
    this deploys directly via web3.py with:
    - MockZKVerifier (always-true verifier)
    - MockLendingAdapter (no-op, no real protocol dependency)
    - Deployer as owner (no timelock, so admin calls work immediately)
    - MockERC20 with denomination and approval pre-configured

    Suitable for Monad testnet gas benchmarking where we can't impersonate
    TimelockController.
    """
    import json as _json

    # 1. Deploy MockZKVerifier
    verifier_addr = _deploy_contract(
        w3, "MockZKVerifier", deployer_address, deployer_key, gas=2_000_000,
    )

    # 2. Deploy implementations
    vault_impl_addr = _deploy_contract(
        w3, "PrivacyVaultUpgradeable", deployer_address, deployer_key, gas=8_000_000,
    )
    pm_impl_addr = _deploy_contract(
        w3, "PositionManagerUpgradeable", deployer_address, deployer_key, gas=8_000_000,
    )

    # 3. Deploy ERC1967Proxy for vault — need to predict PM proxy address
    #    Vault init needs PM address; PM init needs vault address → predict
    erc1967_path = CONTRACTS_DIR / "out" / "ERC1967Proxy.sol" / "ERC1967Proxy.json"
    with open(erc1967_path) as f:
        proxy_artifact = _json.load(f)

    # Deploy vault proxy first — PM address will be the next contract deployed
    nonce_for_vault_proxy = w3.eth.get_transaction_count(deployer_address)
    # Vault proxy at nonce_for_vault_proxy, PM proxy at nonce_for_vault_proxy+1
    # But we need PM address for vault init... deploy vault with placeholder then update?
    # Actually: deploy PM proxy first with predicted vault address.
    # vault_proxy will be at nonce+1, pm_proxy at nonce+0

    # Predict vault proxy address (will be deployed second)
    predicted_vault = Web3.to_checksum_address(
        Web3.keccak(
            b'\xd6\x94' + bytes.fromhex(deployer_address[2:]) +
            (nonce_for_vault_proxy + 1).to_bytes(
                max(1, (nonce_for_vault_proxy + 1).bit_length() // 8 + (1 if (nonce_for_vault_proxy + 1).bit_length() % 8 else 0)), "big"
            )
        )[12:]
    )

    # Actually, RLP encoding of nonce is tricky. Let me use a simpler approach:
    # Deploy PM proxy first with a temporary vault = deployer, then update vault via init.
    # But PM.initialize can only be called once...
    #
    # Simplest approach: deploy vault proxy first with a dummy PM, then deploy PM proxy,
    # then vault can't change its PM...
    #
    # Actually, let's just deploy them in the right order using web3's create address logic.
    # For nonce-based CREATE: address = keccak256(rlp([sender, nonce]))[12:]

    # Let me use a different approach: deploy PM first, pointing to a predicted vault addr.
    from eth_abi import encode

    # Approach: deploy PM proxy first, then vault proxy.
    # We predict vault proxy address = computeCreateAddress(deployer, nonce + 1)

    # RLP encode address + nonce for CREATE address prediction
    nonce_val = nonce_for_vault_proxy + 1  # vault proxy will be 2nd deploy
    if nonce_val == 0:
        rlp_nonce = b'\x80'
    elif nonce_val < 0x80:
        rlp_nonce = nonce_val.to_bytes(1, 'big')
    else:
        nonce_bytes = nonce_val.to_bytes((nonce_val.bit_length() + 7) // 8, 'big')
        rlp_nonce = bytes([0x80 + len(nonce_bytes)]) + nonce_bytes

    addr_bytes = bytes.fromhex(deployer_address[2:])
    rlp_addr = bytes([0x80 + len(addr_bytes)]) + addr_bytes

    total_len = len(rlp_addr) + len(rlp_nonce)
    rlp_encoded = bytes([0xc0 + total_len]) + rlp_addr + rlp_nonce

    predicted_vault = Web3.to_checksum_address(
        Web3.keccak(rlp_encoded)[12:]
    )

    # Deploy PM proxy (pointing to predicted vault address)
    pm_init_data = encode(
        ["address", "address"],
        [Web3.to_checksum_address(predicted_vault), Web3.to_checksum_address(deployer_address)]
    )
    pm_init_selector = Web3.keccak(text="initialize(address,address)")[:4]
    pm_init_calldata = pm_init_selector + pm_init_data

    proxy_contract = w3.eth.contract(
        abi=proxy_artifact["abi"],
        bytecode=proxy_artifact["bytecode"]["object"],
    )
    pm_proxy_tx = proxy_contract.constructor(
        Web3.to_checksum_address(pm_impl_addr), pm_init_calldata
    ).build_transaction({
        "from": deployer_address,
        "nonce": w3.eth.get_transaction_count(deployer_address),
        "gas": 10_000_000,
        "gasPrice": w3.eth.gas_price,
    })
    try:
        est = w3.eth.estimate_gas(pm_proxy_tx)
        pm_proxy_tx["gas"] = int(est * 1.3)
        pm_proxy_tx["nonce"] = w3.eth.get_transaction_count(deployer_address)
    except Exception:
        pass
    signed = w3.eth.account.sign_transaction(pm_proxy_tx, deployer_key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
    if receipt["status"] != 1:
        raise RuntimeError(f"PM proxy deploy failed (gas: {receipt['gasUsed']})")
    pm_proxy_addr = Web3.to_checksum_address(receipt["contractAddress"])

    # Deploy vault proxy (pointing to PM proxy)
    vault_init_data = encode(
        ["address", "address", "address", "address"],
        [
            Web3.to_checksum_address(verifier_addr),
            Web3.to_checksum_address(pm_proxy_addr),
            Web3.to_checksum_address(deployer_address),  # relayer = deployer
            Web3.to_checksum_address(deployer_address),   # owner = deployer
        ]
    )
    vault_init_selector = Web3.keccak(text="initialize(address,address,address,address)")[:4]
    vault_init_calldata = vault_init_selector + vault_init_data

    vault_proxy_tx = proxy_contract.constructor(
        Web3.to_checksum_address(vault_impl_addr), vault_init_calldata
    ).build_transaction({
        "from": deployer_address,
        "nonce": w3.eth.get_transaction_count(deployer_address),
        "gas": 5_000_000,
        "gasPrice": w3.eth.gas_price,
    })
    try:
        est = w3.eth.estimate_gas(vault_proxy_tx)
        vault_proxy_tx["gas"] = int(est * 1.3)
        vault_proxy_tx["nonce"] = w3.eth.get_transaction_count(deployer_address)
    except Exception:
        pass
    signed = w3.eth.account.sign_transaction(vault_proxy_tx, deployer_key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
    if receipt["status"] != 1:
        raise RuntimeError(f"Vault proxy deploy failed (gas: {receipt['gasUsed']})")
    vault_proxy_addr = Web3.to_checksum_address(receipt["contractAddress"])

    assert vault_proxy_addr == predicted_vault, (
        f"Vault proxy address mismatch: {vault_proxy_addr} != {predicted_vault}"
    )

    # 4. Deploy MockLendingAdapter
    adapter_addr = _deploy_contract(
        w3, "MockLendingAdapter", deployer_address, deployer_key, gas=2_000_000,
    )

    # 5. Deploy MockERC20
    token_addr = deploy_mock_erc20(w3, deployer_address, deployer_key)

    # 6. Register adapter (deployer is owner, no timelock)
    from helpers.contract_client import VaultClient, ERC20Client

    vault_client = VaultClient(w3, vault_proxy_addr)
    register_data = vault_client.contract.encode_abi(
        "registerAdapter", [0, Web3.to_checksum_address(adapter_addr)]
    )
    _send_tx(w3, vault_proxy_addr, register_data, deployer_address, deployer_key)

    # 7. Set denomination
    denom_data = vault_client.contract.encode_abi(
        "setAllowedDenomination",
        [Web3.to_checksum_address(token_addr), deposit_amount, True],
    )
    _send_tx(w3, vault_proxy_addr, denom_data, deployer_address, deployer_key)

    # 8. Set VKs on MockZKVerifier (it doesn't check but needs to be callable)
    from helpers.contract_client import _load_abi
    try:
        verifier_abi = _load_abi("MockZKVerifier")
    except FileNotFoundError:
        verifier_abi = [
            {
                "type": "function",
                "name": "setVerificationKey",
                "inputs": [
                    {"name": "circuitId", "type": "uint256"},
                    {"name": "vk", "type": "bytes"},
                ],
                "outputs": [],
                "stateMutability": "nonpayable",
            },
        ]
    verifier_contract = w3.eth.contract(
        address=Web3.to_checksum_address(verifier_addr), abi=verifier_abi,
    )
    for circuit_id in range(5):
        vk_data = verifier_contract.encode_abi("setVerificationKey", [circuit_id, b"\x00"])
        _send_tx(w3, verifier_addr, vk_data, deployer_address, deployer_key, gas=200_000)

    return BenchmarkAddresses(
        mock_verifier=verifier_addr,
        position_manager=pm_proxy_addr,
        privacy_vault=vault_proxy_addr,
        mock_adapter=adapter_addr,
        token=token_addr,
    )


def deploy_mock_adapter(w3: Web3, deployer_address: str, deployer_key: str) -> str:
    """Deploy MockLendingAdapter (no-op adapter) using compiled bytecode.

    The real MorphoAdapter calls morpho.supply() which fails on Anvil because
    MORPHO_POOL_ADDRESS defaults to an EOA. MockLendingAdapter is a no-op that
    just tracks call counts, making it suitable for E2E testing.

    Returns the checksummed contract address.
    """
    import json

    artifact_path = CONTRACTS_DIR / "out" / "MockLendingAdapter.sol" / "MockLendingAdapter.json"
    if not artifact_path.exists():
        subprocess.run(
            ["forge", "build"],
            cwd=str(CONTRACTS_DIR),
            check=True,
            capture_output=True,
            timeout=120,
        )

    with open(artifact_path) as f:
        artifact = json.load(f)

    contract = w3.eth.contract(abi=artifact["abi"], bytecode=artifact["bytecode"]["object"])

    tx = contract.constructor().build_transaction(
        {
            "from": deployer_address,
            "nonce": w3.eth.get_transaction_count(deployer_address),
            "gas": 2_000_000,
            "gasPrice": w3.eth.gas_price,
        }
    )

    signed = w3.eth.account.sign_transaction(tx, deployer_key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    if receipt["status"] != 1:
        raise RuntimeError("MockLendingAdapter deployment failed")

    return Web3.to_checksum_address(receipt["contractAddress"])


def deploy_v2_implementation(
    w3: Web3,
    contract_name: str,
    deployer_address: str,
    deployer_key: str,
    gas: int = 8_000_000,
    timeout: int = 120,
) -> str:
    """Deploy a V2 implementation contract (e.g., PrivacyVaultUpgradeable).

    Used for UUPS upgrade testing — deploys a fresh implementation without proxy.
    Returns the checksummed address of the new implementation.
    """
    return _deploy_contract(
        w3, contract_name, deployer_address, deployer_key,
        gas=gas, timeout=timeout,
    )


def upgrade_proxy(
    w3: Web3,
    proxy_address: str,
    new_impl_address: str,
    owner_address: str,
    owner_key: str,
    timeout: int = 120,
) -> dict:
    """Upgrade a UUPS proxy to a new implementation.

    Calls upgradeToAndCall(newImpl, "") on the proxy. The caller must be the
    proxy's owner (or authorized upgrader). For testnet testing, the deployer
    is typically the direct owner (no timelock).

    Returns the transaction receipt.
    """
    # upgradeToAndCall(address newImplementation, bytes memory data)
    selector = Web3.keccak(text="upgradeToAndCall(address,bytes)")[:4]
    from eth_abi import encode
    calldata = selector + encode(
        ["address", "bytes"],
        [Web3.to_checksum_address(new_impl_address), b""],
    )
    return _send_tx(
        w3,
        to=proxy_address,
        data=calldata,
        deployer_address=owner_address,
        deployer_key=owner_key,
        gas=1_000_000,
        timeout=timeout,
    )
