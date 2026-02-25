"""web3.py wrapper clients for interacting with deployed contracts.

Provides typed helpers for PrivacyVault, PositionManager, Relayer, and ERC20
with minimal ABIs sufficient for E2E testing.
"""

import json
from pathlib import Path
from typing import Any

from web3 import Web3
from web3.contract import Contract

CONTRACTS_DIR = Path(__file__).resolve().parent.parent.parent / "contracts"


def _load_abi(contract_name: str, subdir: str = "") -> list[dict]:
    """Load ABI from forge compilation output."""
    if subdir:
        path = CONTRACTS_DIR / "out" / f"{contract_name}.sol" / f"{contract_name}.json"
    else:
        path = CONTRACTS_DIR / "out" / f"{contract_name}.sol" / f"{contract_name}.json"
    with open(path) as f:
        artifact = json.load(f)
    return artifact["abi"]


# ---------------------------------------------------------------------------
# Minimal ABIs (fallback if forge output not available)
# ---------------------------------------------------------------------------

VAULT_ABI = [
    {
        "type": "function",
        "name": "deposit",
        "inputs": [
            {"name": "commitment", "type": "bytes32"},
            {"name": "amount", "type": "uint256"},
            {"name": "asset", "type": "address"},
            {"name": "protocolId", "type": "uint256"},
            {"name": "proof", "type": "bytes"},
            {"name": "publicInputs", "type": "bytes32[]"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "borrow",
        "inputs": [
            {"name": "proof", "type": "bytes"},
            {"name": "publicInputs", "type": "bytes32[]"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "repay",
        "inputs": [
            {"name": "proof", "type": "bytes"},
            {"name": "publicInputs", "type": "bytes32[]"},
            {"name": "repayAmount", "type": "uint256"},
            {"name": "repayAsset", "type": "address"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "withdraw",
        "inputs": [
            {"name": "proof", "type": "bytes"},
            {"name": "publicInputs", "type": "bytes32[]"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "liquidate",
        "inputs": [
            {"name": "proof", "type": "bytes"},
            {"name": "publicInputs", "type": "bytes32[]"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "setAllowedDenomination",
        "inputs": [
            {"name": "asset", "type": "address"},
            {"name": "amount", "type": "uint256"},
            {"name": "allowed", "type": "bool"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "registerAdapter",
        "inputs": [
            {"name": "protocolId", "type": "uint256"},
            {"name": "adapter", "type": "address"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "allowedDenominations",
        "inputs": [
            {"name": "asset", "type": "address"},
            {"name": "amount", "type": "uint256"},
        ],
        "outputs": [{"name": "", "type": "bool"}],
        "stateMutability": "view",
    },
    # Events
    {
        "type": "event",
        "name": "NoteCreated",
        "inputs": [
            {"name": "commitment", "type": "bytes32", "indexed": True},
            {"name": "leafIndex", "type": "uint256", "indexed": False},
        ],
    },
    {
        "type": "event",
        "name": "NoteNullified",
        "inputs": [
            {"name": "nullifier", "type": "bytes32", "indexed": True},
        ],
    },
    {
        "type": "event",
        "name": "Deposit",
        "inputs": [
            {"name": "commitment", "type": "bytes32", "indexed": True},
            {"name": "asset", "type": "address", "indexed": True},
            {"name": "protocolId", "type": "uint256", "indexed": False},
        ],
    },
    {
        "type": "event",
        "name": "Borrow",
        "inputs": [
            {"name": "nullifier", "type": "bytes32", "indexed": True},
            {"name": "newCommitment", "type": "bytes32", "indexed": True},
            {"name": "protocolId", "type": "uint256", "indexed": False},
        ],
    },
    {
        "type": "event",
        "name": "Repay",
        "inputs": [
            {"name": "nullifier", "type": "bytes32", "indexed": True},
            {"name": "newCommitment", "type": "bytes32", "indexed": True},
            {"name": "protocolId", "type": "uint256", "indexed": False},
        ],
    },
    {
        "type": "event",
        "name": "Withdrawal",
        "inputs": [
            {"name": "nullifier", "type": "bytes32", "indexed": True},
            {"name": "newCommitment", "type": "bytes32", "indexed": True},
            {"name": "protocolId", "type": "uint256", "indexed": False},
        ],
    },
    {
        "type": "event",
        "name": "Liquidation",
        "inputs": [
            {"name": "nullifier", "type": "bytes32", "indexed": True},
            {"name": "newCommitment", "type": "bytes32", "indexed": True},
            {"name": "protocolId", "type": "uint256", "indexed": False},
        ],
    },
    # EncryptedNoteData event
    {
        "type": "event",
        "name": "EncryptedNoteData",
        "inputs": [
            {"name": "commitment", "type": "bytes32", "indexed": True},
            {"name": "encryptedData", "type": "bytes", "indexed": False},
        ],
    },
    # Deposit with encryptedData overload
    {
        "type": "function",
        "name": "deposit",
        "inputs": [
            {"name": "commitment", "type": "bytes32"},
            {"name": "amount", "type": "uint256"},
            {"name": "asset", "type": "address"},
            {"name": "protocolId", "type": "uint256"},
            {"name": "proof", "type": "bytes"},
            {"name": "publicInputs", "type": "bytes32[]"},
            {"name": "encryptedData", "type": "bytes"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    # Batch denomination setter
    {
        "type": "function",
        "name": "setAllowedDenominations",
        "inputs": [
            {"name": "asset", "type": "address"},
            {"name": "amounts", "type": "uint256[]"},
            {"name": "allowed", "type": "bool"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    # Deposit counter
    {
        "type": "function",
        "name": "depositCount",
        "inputs": [
            {"name": "asset", "type": "address"},
            {"name": "amount", "type": "uint256"},
        ],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    # DenominationUpdated event
    {
        "type": "event",
        "name": "DenominationUpdated",
        "inputs": [
            {"name": "asset", "type": "address", "indexed": True},
            {"name": "amount", "type": "uint256", "indexed": True},
            {"name": "allowed", "type": "bool", "indexed": False},
        ],
    },
    # EncryptedNoteDataHash event (hash-only mode)
    {
        "type": "event",
        "name": "EncryptedNoteDataHash",
        "inputs": [
            {"name": "commitment", "type": "bytes32", "indexed": True},
            {"name": "dataHash", "type": "bytes32", "indexed": False},
        ],
    },
    # EncryptedDataModeUpdated event
    {
        "type": "event",
        "name": "EncryptedDataModeUpdated",
        "inputs": [
            {"name": "mode", "type": "uint8", "indexed": False},
        ],
    },
    # setEncryptedDataMode function
    {
        "type": "function",
        "name": "setEncryptedDataMode",
        "inputs": [{"name": "_mode", "type": "uint8"}],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    # encryptedDataMode getter
    {
        "type": "function",
        "name": "encryptedDataMode",
        "inputs": [],
        "outputs": [{"name": "", "type": "uint8"}],
        "stateMutability": "view",
    },
    # batchDeposit
    {
        "type": "function",
        "name": "batchDeposit",
        "inputs": [
            {"name": "commitments", "type": "bytes32[]"},
            {"name": "amounts", "type": "uint256[]"},
            {"name": "assets", "type": "address[]"},
            {"name": "protocolIds", "type": "uint256[]"},
            {"name": "proofs", "type": "bytes[]"},
            {"name": "publicInputs", "type": "bytes32[][]"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    # BatchDeposit event
    {
        "type": "event",
        "name": "BatchDeposit",
        "inputs": [
            {"name": "count", "type": "uint256", "indexed": False},
        ],
    },
    # Errors
    {"type": "error", "name": "InvalidProof", "inputs": []},
    {"type": "error", "name": "NullifierAlreadyUsed", "inputs": []},
    {"type": "error", "name": "MerkleRootNotRecent", "inputs": []},
    {"type": "error", "name": "UnsupportedProtocol", "inputs": []},
    {"type": "error", "name": "InvalidDenomination", "inputs": []},
    {"type": "error", "name": "ZeroDenomination", "inputs": []},
    {"type": "error", "name": "InvalidMode", "inputs": []},
    {"type": "error", "name": "BatchLengthMismatch", "inputs": []},
    {"type": "error", "name": "BatchTooLarge", "inputs": []},
]

LIQUIDATION_KEY_REGISTRY_ABI = [
    {
        "type": "function",
        "name": "setLiquidationKey",
        "inputs": [{"name": "_key", "type": "bytes"}],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "getLiquidationKey",
        "inputs": [],
        "outputs": [{"name": "", "type": "bytes"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "keyVersion",
        "inputs": [],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    {
        "type": "event",
        "name": "LiquidationKeyUpdated",
        "inputs": [
            {"name": "newKey", "type": "bytes", "indexed": False},
            {"name": "version", "type": "uint256", "indexed": False},
        ],
    },
]

PM_ABI = [
    {
        "type": "function",
        "name": "insertLeaf",
        "inputs": [{"name": "commitment", "type": "bytes32"}],
        "outputs": [{"name": "index", "type": "uint256"}],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "insertLeaves",
        "inputs": [{"name": "commitments", "type": "bytes32[]"}],
        "outputs": [{"name": "indices", "type": "uint256[]"}],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "markNullified",
        "inputs": [{"name": "nullifier", "type": "bytes32"}],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "getRoot",
        "inputs": [],
        "outputs": [{"name": "", "type": "bytes32"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "getLeafIndex",
        "inputs": [],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "isKnownRoot",
        "inputs": [{"name": "root", "type": "bytes32"}],
        "outputs": [{"name": "", "type": "bool"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "isNullified",
        "inputs": [{"name": "nullifier", "type": "bytes32"}],
        "outputs": [{"name": "", "type": "bool"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "nextLeafIndex",
        "inputs": [],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    {
        "type": "event",
        "name": "LeafInserted",
        "inputs": [
            {"name": "commitment", "type": "bytes32", "indexed": True},
            {"name": "index", "type": "uint256", "indexed": False},
            {"name": "newRoot", "type": "bytes32", "indexed": False},
        ],
    },
    {
        "type": "event",
        "name": "NullifierMarked",
        "inputs": [
            {"name": "nullifier", "type": "bytes32", "indexed": True},
        ],
    },
    # Public array getters for Merkle tree internals
    {
        "type": "function",
        "name": "zeroHashes",
        "inputs": [{"name": "", "type": "uint256"}],
        "outputs": [{"name": "", "type": "bytes32"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "filledSubtrees",
        "inputs": [{"name": "", "type": "uint256"}],
        "outputs": [{"name": "", "type": "bytes32"}],
        "stateMutability": "view",
    },
]

RELAYER_ABI = [
    {
        "type": "function",
        "name": "relay",
        "inputs": [
            {"name": "opType", "type": "uint256"},
            {"name": "proof", "type": "bytes"},
            {"name": "publicInputs", "type": "bytes32[]"},
            {"name": "relayNonce", "type": "bytes32"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "batchRelay",
        "inputs": [
            {"name": "opTypes", "type": "uint256[]"},
            {"name": "proofs", "type": "bytes[]"},
            {"name": "publicInputs", "type": "bytes32[][]"},
            {"name": "relayNonces", "type": "bytes32[]"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "addRelayer",
        "inputs": [{"name": "relayer", "type": "address"}],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "removeRelayer",
        "inputs": [{"name": "relayer", "type": "address"}],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "authorizedRelayers",
        "inputs": [{"name": "relayer", "type": "address"}],
        "outputs": [{"name": "", "type": "bool"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "usedRelayNonces",
        "inputs": [{"name": "nonce", "type": "bytes32"}],
        "outputs": [{"name": "", "type": "bool"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "vault",
        "inputs": [],
        "outputs": [{"name": "", "type": "address"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "OP_BORROW",
        "inputs": [],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "OP_WITHDRAW",
        "inputs": [],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    # Events
    {
        "type": "event",
        "name": "Relayed",
        "inputs": [
            {"name": "relayer", "type": "address", "indexed": True},
            {"name": "opType", "type": "uint256", "indexed": True},
            {"name": "relayNonce", "type": "bytes32", "indexed": False},
        ],
    },
    # BatchRelayed event
    {
        "type": "event",
        "name": "BatchRelayed",
        "inputs": [
            {"name": "relayer", "type": "address", "indexed": True},
            {"name": "count", "type": "uint256", "indexed": False},
        ],
    },
    # Errors
    {"type": "error", "name": "UnauthorizedRelayer", "inputs": []},
    {"type": "error", "name": "RelayNonceAlreadyUsed", "inputs": []},
    {"type": "error", "name": "RelayFailed", "inputs": []},
    {"type": "error", "name": "BatchRelayLengthMismatch", "inputs": []},
    {"type": "error", "name": "BatchRelayTooLarge", "inputs": []},
]

ERC20_ABI = [
    {
        "type": "function",
        "name": "mint",
        "inputs": [
            {"name": "to", "type": "address"},
            {"name": "amount", "type": "uint256"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "approve",
        "inputs": [
            {"name": "spender", "type": "address"},
            {"name": "amount", "type": "uint256"},
        ],
        "outputs": [{"name": "", "type": "bool"}],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "balanceOf",
        "inputs": [{"name": "account", "type": "address"}],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "allowance",
        "inputs": [
            {"name": "owner", "type": "address"},
            {"name": "spender", "type": "address"},
        ],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "totalSupply",
        "inputs": [],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    {
        "type": "event",
        "name": "Transfer",
        "inputs": [
            {"name": "from", "type": "address", "indexed": True},
            {"name": "to", "type": "address", "indexed": True},
            {"name": "value", "type": "uint256", "indexed": False},
        ],
    },
]


# ---------------------------------------------------------------------------
# Client classes
# ---------------------------------------------------------------------------


class VaultClient:
    """Typed wrapper around PrivacyVault contract."""

    def __init__(self, w3: Web3, address: str, gas_limit: int = 5_000_000) -> None:
        self.w3 = w3
        self.address = Web3.to_checksum_address(address)
        self.gas_limit = gas_limit
        try:
            abi = _load_abi("PrivacyVaultUpgradeable")
        except FileNotFoundError:
            try:
                abi = _load_abi("PrivacyVault")
            except FileNotFoundError:
                abi = VAULT_ABI
        self.contract: Contract = w3.eth.contract(address=self.address, abi=abi)

    def deposit(
        self,
        commitment: bytes,
        amount: int,
        asset: str,
        protocol_id: int,
        proof: bytes,
        public_inputs: list[bytes],
        sender: str,
        sender_key: str,
    ) -> dict:
        tx = self.contract.functions.deposit(
            commitment, amount, asset, protocol_id, proof, public_inputs
        ).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": self.gas_limit,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

    def borrow(
        self,
        proof: bytes,
        public_inputs: list[bytes],
        sender: str,
        sender_key: str,
    ) -> dict:
        tx = self.contract.functions.borrow(proof, public_inputs).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": self.gas_limit,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

    def repay(
        self,
        proof: bytes,
        public_inputs: list[bytes],
        repay_amount: int,
        repay_asset: str,
        sender: str,
        sender_key: str,
    ) -> dict:
        tx = self.contract.functions.repay(
            proof, public_inputs, repay_amount, repay_asset
        ).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": self.gas_limit,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

    def withdraw(
        self,
        proof: bytes,
        public_inputs: list[bytes],
        sender: str,
        sender_key: str,
    ) -> dict:
        tx = self.contract.functions.withdraw(proof, public_inputs).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": self.gas_limit,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

    def liquidate(
        self,
        proof: bytes,
        public_inputs: list[bytes],
        sender: str,
        sender_key: str,
    ) -> dict:
        tx = self.contract.functions.liquidate(proof, public_inputs).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": self.gas_limit,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

    def set_denomination(
        self, asset: str, amount: int, allowed: bool, sender: str, sender_key: str
    ) -> dict:
        tx = self.contract.functions.setAllowedDenomination(
            asset, amount, allowed
        ).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 200_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def set_denominations_batch(
        self, asset: str, amounts: list[int], allowed: bool, sender: str, sender_key: str
    ) -> dict:
        tx = self.contract.functions.setAllowedDenominations(
            asset, amounts, allowed
        ).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 500_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def get_deposit_count(self, asset: str, amount: int) -> int:
        return self.contract.functions.depositCount(asset, amount).call()

    def set_encrypted_data_mode(
        self, mode: int, sender: str, sender_key: str
    ) -> dict:
        tx = self.contract.functions.setEncryptedDataMode(mode).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 200_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def get_encrypted_data_mode(self) -> int:
        return self.contract.functions.encryptedDataMode().call()

    def deposit_with_encrypted_data(
        self,
        commitment: bytes,
        amount: int,
        asset: str,
        protocol_id: int,
        proof: bytes,
        public_inputs: list[bytes],
        encrypted_data: bytes,
        sender: str,
        sender_key: str,
    ) -> dict:
        # Use the 7-param overload selector directly
        # The ABI has both 6-param and 7-param deposit; web3.py picks by arg count
        fn = self.contract.get_function_by_args(
            commitment, amount, asset, protocol_id, proof, public_inputs, encrypted_data
        )
        tx = fn(
            commitment, amount, asset, protocol_id, proof, public_inputs, encrypted_data
        ).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": self.gas_limit,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

    def batch_deposit(
        self,
        commitments: list[bytes],
        amounts: list[int],
        assets: list[str],
        protocol_ids: list[int],
        proofs: list[bytes],
        public_inputs: list[list[bytes]],
        sender: str,
        sender_key: str,
    ) -> dict:
        # Each deposit requires ~2.5M gas for Poseidon Merkle insert through UUPS proxy
        # Stay within typical block gas limits (Anvil default: 30M)
        batch_gas = min(self.gas_limit * len(commitments), 29_000_000)
        tx = self.contract.functions.batchDeposit(
            commitments, amounts, assets, protocol_ids, proofs, public_inputs
        ).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": batch_gas,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)

    def get_events(self, event_name: str, from_block: int = 0) -> list:
        return self.contract.events[event_name]().get_logs(from_block=from_block)


class PMClient:
    """Typed wrapper around PositionManager contract."""

    def __init__(self, w3: Web3, address: str) -> None:
        self.w3 = w3
        self.address = Web3.to_checksum_address(address)
        try:
            abi = _load_abi("PositionManagerUpgradeable")
        except FileNotFoundError:
            try:
                abi = _load_abi("PositionManager")
            except FileNotFoundError:
                abi = PM_ABI
        self.contract: Contract = w3.eth.contract(address=self.address, abi=abi)

    def get_root(self) -> bytes:
        return self.contract.functions.getRoot().call()

    def get_leaf_index(self) -> int:
        return self.contract.functions.getLeafIndex().call()

    def next_leaf_index(self) -> int:
        return self.contract.functions.nextLeafIndex().call()

    def is_known_root(self, root: bytes) -> bool:
        return self.contract.functions.isKnownRoot(root).call()

    def is_nullified(self, nullifier: bytes) -> bool:
        return self.contract.functions.isNullified(nullifier).call()

    def get_zero_hashes(self, depth: int = 20) -> list[bytes]:
        """Read all zeroHashes from on-chain PositionManager state."""
        return [self.contract.functions.zeroHashes(i).call() for i in range(depth)]

    def get_filled_subtrees(self, depth: int = 20) -> list[bytes]:
        """Read all filledSubtrees from on-chain PositionManager state."""
        return [self.contract.functions.filledSubtrees(i).call() for i in range(depth)]

    def get_events(self, event_name: str, from_block: int = 0) -> list:
        return self.contract.events[event_name]().get_logs(from_block=from_block)


class RelayerClient:
    """Typed wrapper around Relayer contract."""

    def __init__(self, w3: Web3, address: str) -> None:
        self.w3 = w3
        self.address = Web3.to_checksum_address(address)
        try:
            abi = _load_abi("Relayer")
        except FileNotFoundError:
            abi = RELAYER_ABI
        self.contract: Contract = w3.eth.contract(address=self.address, abi=abi)

    def relay(
        self,
        op_type: int,
        proof: bytes,
        public_inputs: list[bytes],
        relay_nonce: bytes,
        sender: str,
        sender_key: str,
    ) -> dict:
        tx = self.contract.functions.relay(
            op_type, proof, public_inputs, relay_nonce
        ).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 5_000_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def batch_relay(
        self,
        op_types: list[int],
        proofs: list[bytes],
        public_inputs: list[list[bytes]],
        relay_nonces: list[bytes],
        sender: str,
        sender_key: str,
    ) -> dict:
        tx = self.contract.functions.batchRelay(
            op_types, proofs, public_inputs, relay_nonces
        ).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 25_000_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=60)

    def add_relayer(self, relayer: str, sender: str, sender_key: str) -> dict:
        tx = self.contract.functions.addRelayer(relayer).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 200_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def is_authorized(self, relayer: str) -> bool:
        return self.contract.functions.authorizedRelayers(relayer).call()


class ERC20Client:
    """Typed wrapper around MockERC20 contract."""

    def __init__(self, w3: Web3, address: str) -> None:
        self.w3 = w3
        self.address = Web3.to_checksum_address(address)
        try:
            abi = _load_abi("MockERC20")
        except FileNotFoundError:
            abi = ERC20_ABI
        self.contract: Contract = w3.eth.contract(address=self.address, abi=abi)

    def mint(self, to: str, amount: int, sender: str, sender_key: str) -> dict:
        tx = self.contract.functions.mint(to, amount).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 200_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def approve(self, spender: str, amount: int, sender: str, sender_key: str) -> dict:
        tx = self.contract.functions.approve(spender, amount).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 200_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def balance_of(self, account: str) -> int:
        return self.contract.functions.balanceOf(account).call()


class LiquidationKeyRegistryClient:
    """Typed wrapper around LiquidationKeyRegistry contract."""

    def __init__(self, w3: Web3, address: str) -> None:
        self.w3 = w3
        self.address = Web3.to_checksum_address(address)
        try:
            abi = _load_abi("LiquidationKeyRegistry")
        except FileNotFoundError:
            abi = LIQUIDATION_KEY_REGISTRY_ABI
        self.contract: Contract = w3.eth.contract(address=self.address, abi=abi)

    def set_liquidation_key(
        self, key: bytes, sender: str, sender_key: str
    ) -> dict:
        tx = self.contract.functions.setLiquidationKey(key).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 200_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def get_liquidation_key(self) -> bytes:
        return self.contract.functions.getLiquidationKey().call()

    def key_version(self) -> int:
        return self.contract.functions.keyVersion().call()


# Minimal ABI for ViewKeyRegistry
VIEW_KEY_REGISTRY_ABI = [
    {
        "type": "function",
        "name": "registerDepositor",
        "inputs": [{"name": "commitment", "type": "bytes32"}],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "registerViewKey",
        "inputs": [
            {"name": "viewKeyPublicKey", "type": "bytes32"},
            {"name": "keyType", "type": "uint8"},
            {"name": "validFrom", "type": "uint256"},
            {"name": "validUntil", "type": "uint256"},
            {"name": "scopeHash", "type": "bytes32"},
        ],
        "outputs": [{"name": "keyIndex", "type": "uint256"}],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "revokeViewKey",
        "inputs": [{"name": "keyIndex", "type": "uint256"}],
        "outputs": [],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "delegateViewKey",
        "inputs": [
            {"name": "auditor", "type": "address"},
            {"name": "viewKeyPublicKey", "type": "bytes32"},
            {"name": "expiresAt", "type": "uint256"},
        ],
        "outputs": [{"name": "delegationIndex", "type": "uint256"}],
        "stateMutability": "nonpayable",
    },
    {
        "type": "function",
        "name": "noteDepositor",
        "inputs": [{"name": "", "type": "bytes32"}],
        "outputs": [{"name": "", "type": "address"}],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "getViewKeys",
        "inputs": [{"name": "depositor", "type": "address"}],
        "outputs": [
            {
                "name": "",
                "type": "tuple[]",
                "components": [
                    {"name": "viewKeyPublicKey", "type": "bytes32"},
                    {"name": "keyType", "type": "uint8"},
                    {"name": "validFrom", "type": "uint256"},
                    {"name": "validUntil", "type": "uint256"},
                    {"name": "scopeHash", "type": "bytes32"},
                    {"name": "active", "type": "bool"},
                    {"name": "registeredAt", "type": "uint256"},
                ],
            }
        ],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "getActiveViewKeys",
        "inputs": [{"name": "depositor", "type": "address"}],
        "outputs": [
            {
                "name": "result",
                "type": "tuple[]",
                "components": [
                    {"name": "viewKeyPublicKey", "type": "bytes32"},
                    {"name": "keyType", "type": "uint8"},
                    {"name": "validFrom", "type": "uint256"},
                    {"name": "validUntil", "type": "uint256"},
                    {"name": "scopeHash", "type": "bytes32"},
                    {"name": "active", "type": "bool"},
                    {"name": "registeredAt", "type": "uint256"},
                ],
            }
        ],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "getAuditorDelegations",
        "inputs": [{"name": "auditor", "type": "address"}],
        "outputs": [
            {
                "name": "",
                "type": "tuple[]",
                "components": [
                    {"name": "depositor", "type": "address"},
                    {"name": "auditor", "type": "address"},
                    {"name": "viewKeyPublicKey", "type": "bytes32"},
                    {"name": "delegatedAt", "type": "uint256"},
                    {"name": "expiresAt", "type": "uint256"},
                    {"name": "active", "type": "bool"},
                ],
            }
        ],
        "stateMutability": "view",
    },
    {
        "type": "function",
        "name": "getViewKeyCount",
        "inputs": [{"name": "depositor", "type": "address"}],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
]


class ViewKeyRegistryClient:
    """Typed wrapper around ViewKeyRegistry contract."""

    def __init__(self, w3: Web3, address: str) -> None:
        self.w3 = w3
        self.address = Web3.to_checksum_address(address)
        try:
            abi = _load_abi("ViewKeyRegistry")
        except FileNotFoundError:
            abi = VIEW_KEY_REGISTRY_ABI
        self.contract: Contract = w3.eth.contract(address=self.address, abi=abi)

    def register_depositor(
        self, commitment: bytes, sender: str, sender_key: str
    ) -> dict:
        tx = self.contract.functions.registerDepositor(commitment).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 200_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def register_view_key(
        self,
        view_key_public_key: bytes,
        key_type: int,
        valid_from: int,
        valid_until: int,
        scope_hash: bytes,
        sender: str,
        sender_key: str,
    ) -> dict:
        tx = self.contract.functions.registerViewKey(
            view_key_public_key, key_type, valid_from, valid_until, scope_hash
        ).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 300_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def revoke_view_key(
        self, key_index: int, sender: str, sender_key: str
    ) -> dict:
        tx = self.contract.functions.revokeViewKey(key_index).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 200_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def delegate_view_key(
        self,
        auditor: str,
        view_key_public_key: bytes,
        expires_at: int,
        sender: str,
        sender_key: str,
    ) -> dict:
        tx = self.contract.functions.delegateViewKey(
            auditor, view_key_public_key, expires_at
        ).build_transaction(
            {
                "from": sender,
                "nonce": self.w3.eth.get_transaction_count(sender),
                "gas": 300_000,
                "gasPrice": self.w3.eth.gas_price,
            }
        )
        signed = self.w3.eth.account.sign_transaction(tx, sender_key)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        return self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=30)

    def note_depositor(self, commitment: bytes) -> str:
        return self.contract.functions.noteDepositor(commitment).call()

    def get_view_keys(self, depositor: str) -> list:
        return self.contract.functions.getViewKeys(depositor).call()

    def get_active_view_keys(self, depositor: str) -> list:
        return self.contract.functions.getActiveViewKeys(depositor).call()

    def get_auditor_delegations(self, auditor: str) -> list:
        return self.contract.functions.getAuditorDelegations(auditor).call()

    def get_view_key_count(self, depositor: str) -> int:
        return self.contract.functions.getViewKeyCount(depositor).call()
