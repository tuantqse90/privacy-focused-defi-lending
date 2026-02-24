"""Deploy contracts via forge script and parse output addresses.

Runs `forge script Deploy.s.sol` against a local Anvil instance,
parses the console.log output for contract addresses, and returns
a dict mapping contract name → checksummed address.
"""

import os
import re
import subprocess
from dataclasses import dataclass
from pathlib import Path

from web3 import Web3

# Project root → contracts directory
CONTRACTS_DIR = Path(__file__).resolve().parent.parent.parent / "contracts"


@dataclass(frozen=True)
class DeployedAddresses:
    zk_verifier: str
    position_manager: str
    privacy_vault: str
    relayer: str
    morpho_adapter: str
    liquidation_key_registry: str = ""


def deploy_contracts(rpc_url: str, deployer_private_key: str) -> DeployedAddresses:
    """Run forge script Deploy.s.sol and parse deployed addresses.

    Args:
        rpc_url: Anvil RPC URL (e.g. http://127.0.0.1:8546).
        deployer_private_key: Hex private key for the deployer account.

    Returns:
        DeployedAddresses with checksummed contract addresses.

    Raises:
        RuntimeError: If forge script fails or addresses cannot be parsed.
    """
    env = os.environ.copy()
    # vm.envUint expects hex string WITH "0x" prefix
    key = deployer_private_key if deployer_private_key.startswith("0x") else f"0x{deployer_private_key}"
    env["DEPLOYER_PRIVATE_KEY"] = key

    result = subprocess.run(
        [
            "forge", "script",
            "script/Deploy.s.sol",
            "--fork-url", rpc_url,
            "--broadcast",
            "-vvv",
        ],
        cwd=str(CONTRACTS_DIR),
        capture_output=True,
        text=True,
        env=env,
        timeout=120,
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
    tx_hash = w3.eth.send_raw_transaction(signed.rawTransaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    if receipt["status"] != 1:
        raise RuntimeError("MockERC20 deployment failed")

    return Web3.to_checksum_address(receipt["contractAddress"])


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
    tx_hash = w3.eth.send_raw_transaction(signed.rawTransaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    if receipt["status"] != 1:
        raise RuntimeError("MockLendingAdapter deployment failed")

    return Web3.to_checksum_address(receipt["contractAddress"])
