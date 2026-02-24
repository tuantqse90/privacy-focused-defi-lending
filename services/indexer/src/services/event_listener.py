"""Event listener — polls PrivacyVault and PositionManager events."""

import structlog
from web3 import Web3
from web3.contract import Contract

logger = structlog.get_logger()

# Minimal ABIs for event polling
POSITION_MANAGER_EVENTS_ABI = [
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "commitment", "type": "bytes32"},
            {"indexed": False, "name": "index", "type": "uint256"},
            {"indexed": False, "name": "newRoot", "type": "bytes32"},
        ],
        "name": "LeafInserted",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "nullifier", "type": "bytes32"},
        ],
        "name": "NullifierMarked",
        "type": "event",
    },
]

PRIVACY_VAULT_EVENTS_ABI = [
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "commitment", "type": "bytes32"},
            {"indexed": True, "name": "asset", "type": "address"},
            {"indexed": False, "name": "protocolId", "type": "uint256"},
        ],
        "name": "Deposit",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "nullifier", "type": "bytes32"},
            {"indexed": True, "name": "newCommitment", "type": "bytes32"},
            {"indexed": False, "name": "protocolId", "type": "uint256"},
        ],
        "name": "Borrow",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "nullifier", "type": "bytes32"},
            {"indexed": True, "name": "newCommitment", "type": "bytes32"},
            {"indexed": False, "name": "protocolId", "type": "uint256"},
        ],
        "name": "Repay",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "nullifier", "type": "bytes32"},
            {"indexed": True, "name": "newCommitment", "type": "bytes32"},
            {"indexed": False, "name": "protocolId", "type": "uint256"},
        ],
        "name": "Withdrawal",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "nullifier", "type": "bytes32"},
            {"indexed": True, "name": "newCommitment", "type": "bytes32"},
            {"indexed": False, "name": "protocolId", "type": "uint256"},
        ],
        "name": "Liquidation",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "commitment", "type": "bytes32"},
            {"indexed": False, "name": "encryptedData", "type": "bytes"},
        ],
        "name": "EncryptedNoteData",
        "type": "event",
    },
]


class EventListener:
    """Polls on-chain events from PrivacyVault and PositionManager."""

    def __init__(
        self,
        w3: Web3,
        vault_address: str,
        position_manager_address: str,
    ) -> None:
        self.w3 = w3
        self.vault_contract: Contract = w3.eth.contract(
            address=Web3.to_checksum_address(vault_address),
            abi=PRIVACY_VAULT_EVENTS_ABI,
        )
        self.pm_contract: Contract = w3.eth.contract(
            address=Web3.to_checksum_address(position_manager_address),
            abi=POSITION_MANAGER_EVENTS_ABI,
        )

    def get_latest_block(self) -> int:
        """Return the latest block number."""
        return self.w3.eth.block_number

    def fetch_leaf_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch LeafInserted events from PositionManager."""
        logs = self.pm_contract.events.LeafInserted().get_logs(
            fromBlock=from_block, toBlock=to_block
        )
        results = []
        for log in logs:
            results.append({
                "commitment": "0x" + log.args.commitment.hex(),
                "index": log.args.index,
                "new_root": "0x" + log.args.newRoot.hex(),
                "block_number": log.blockNumber,
                "tx_hash": "0x" + log.transactionHash.hex(),
                "log_index": log.logIndex,
            })
        return results

    def fetch_nullifier_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch NullifierMarked events from PositionManager."""
        logs = self.pm_contract.events.NullifierMarked().get_logs(
            fromBlock=from_block, toBlock=to_block
        )
        results = []
        for log in logs:
            results.append({
                "nullifier": "0x" + log.args.nullifier.hex(),
                "block_number": log.blockNumber,
                "tx_hash": "0x" + log.transactionHash.hex(),
                "log_index": log.logIndex,
            })
        return results

    def fetch_encrypted_note_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch EncryptedNoteData events from PrivacyVault."""
        logs = self.vault_contract.events.EncryptedNoteData().get_logs(
            fromBlock=from_block, toBlock=to_block
        )
        results = []
        for log in logs:
            results.append({
                "commitment": "0x" + log.args.commitment.hex(),
                "encrypted_data": bytes(log.args.encryptedData),
                "block_number": log.blockNumber,
                "tx_hash": "0x" + log.transactionHash.hex(),
                "log_index": log.logIndex,
            })
        return results

    def fetch_protocol_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch all protocol events (Deposit, Borrow, Repay, Withdrawal, Liquidation)."""
        results = []

        for event_name in ["Deposit", "Borrow", "Repay", "Withdrawal", "Liquidation"]:
            event = getattr(self.vault_contract.events, event_name)
            logs = event().get_logs(fromBlock=from_block, toBlock=to_block)

            for log in logs:
                entry = {
                    "event_type": event_name,
                    "block_number": log.blockNumber,
                    "tx_hash": "0x" + log.transactionHash.hex(),
                    "log_index": log.logIndex,
                    "protocol_id": log.args.get("protocolId"),
                }
                if event_name == "Deposit":
                    entry["commitment"] = "0x" + log.args.commitment.hex()
                    entry["nullifier"] = None
                else:
                    entry["nullifier"] = "0x" + log.args.nullifier.hex()
                    entry["commitment"] = "0x" + log.args.newCommitment.hex()
                results.append(entry)

        # Sort by block then log_index for deterministic ordering
        results.sort(key=lambda e: (e["block_number"], e["log_index"]))
        return results
