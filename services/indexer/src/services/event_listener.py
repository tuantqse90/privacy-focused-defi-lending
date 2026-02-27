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
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "commitment", "type": "bytes32"},
            {"indexed": False, "name": "dataHash", "type": "bytes32"},
        ],
        "name": "EncryptedNoteDataHash",
        "type": "event",
    },
]


VIEW_KEY_REGISTRY_EVENTS_ABI = [
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "depositor", "type": "address"},
            {"indexed": True, "name": "viewKeyPublicKey", "type": "bytes32"},
            {"indexed": False, "name": "keyType", "type": "uint8"},
            {"indexed": False, "name": "keyIndex", "type": "uint256"},
        ],
        "name": "ViewKeyRegistered",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "depositor", "type": "address"},
            {"indexed": True, "name": "keyIndex", "type": "uint256"},
        ],
        "name": "ViewKeyRevoked",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "depositor", "type": "address"},
            {"indexed": True, "name": "auditor", "type": "address"},
            {"indexed": False, "name": "viewKeyPublicKey", "type": "bytes32"},
            {"indexed": False, "name": "delegationIndex", "type": "uint256"},
        ],
        "name": "ViewKeyDelegated",
        "type": "event",
    },
    {
        "anonymous": False,
        "inputs": [
            {"indexed": True, "name": "commitment", "type": "bytes32"},
            {"indexed": True, "name": "depositor", "type": "address"},
        ],
        "name": "DepositorRegistered",
        "type": "event",
    },
]


def _get_event_logs(event, from_block: int, to_block: int) -> list:
    """Fetch event logs with compatibility for web3.py v6 and v7 parameter naming.

    Poetry 1.8.5 ignores Poetry 2.x lockfiles and resolves fresh, which may
    pull web3/eth_utils versions where the decorator converts from_block→fromBlock
    before dispatch. This wrapper tries snake_case first (v7), then camelCase (v6).
    """
    try:
        return event().get_logs(from_block=from_block, to_block=to_block)
    except TypeError:
        return event().get_logs(fromBlock=from_block, toBlock=to_block)


class EventListener:
    """Polls on-chain events from PrivacyVault, PositionManager, and ViewKeyRegistry."""

    def __init__(
        self,
        w3: Web3,
        vault_address: str,
        position_manager_address: str,
        view_key_registry_address: str | None = None,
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
        self.vkr_contract: Contract | None = None
        if view_key_registry_address:
            self.vkr_contract = w3.eth.contract(
                address=Web3.to_checksum_address(view_key_registry_address),
                abi=VIEW_KEY_REGISTRY_EVENTS_ABI,
            )

    def get_latest_block(self) -> int:
        """Return the latest block number."""
        return self.w3.eth.block_number

    def fetch_leaf_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch LeafInserted events from PositionManager."""
        logs = _get_event_logs(
            self.pm_contract.events.LeafInserted, from_block, to_block
        )
        results = []
        for log in logs:
            results.append({
                "commitment": "0x" + log.args.commitment.hex(),
                "index": log.args.index,
                "new_root": "0x" + log.args.newRoot.hex(),
                "block_number": log.block_number,
                "tx_hash": "0x" + log.transaction_hash.hex(),
                "log_index": log.log_index,
            })
        return results

    def fetch_nullifier_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch NullifierMarked events from PositionManager."""
        logs = _get_event_logs(
            self.pm_contract.events.NullifierMarked, from_block, to_block
        )
        results = []
        for log in logs:
            results.append({
                "nullifier": "0x" + log.args.nullifier.hex(),
                "block_number": log.block_number,
                "tx_hash": "0x" + log.transaction_hash.hex(),
                "log_index": log.log_index,
            })
        return results

    def fetch_encrypted_note_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch EncryptedNoteData events from PrivacyVault."""
        logs = _get_event_logs(
            self.vault_contract.events.EncryptedNoteData, from_block, to_block
        )
        results = []
        for log in logs:
            results.append({
                "commitment": "0x" + log.args.commitment.hex(),
                "encrypted_data": bytes(log.args.encryptedData),
                "block_number": log.block_number,
                "tx_hash": "0x" + log.transaction_hash.hex(),
                "log_index": log.log_index,
            })
        return results

    def fetch_encrypted_note_hash_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch EncryptedNoteDataHash events from PrivacyVault (hash-only mode)."""
        logs = _get_event_logs(
            self.vault_contract.events.EncryptedNoteDataHash, from_block, to_block
        )
        results = []
        for log in logs:
            results.append({
                "commitment": "0x" + log.args.commitment.hex(),
                "data_hash": "0x" + log.args.dataHash.hex(),
                "block_number": log.block_number,
                "tx_hash": "0x" + log.transaction_hash.hex(),
                "log_index": log.log_index,
            })
        return results

    def fetch_protocol_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch all protocol events (Deposit, Borrow, Repay, Withdrawal, Liquidation)."""
        results = []

        for event_name in ["Deposit", "Borrow", "Repay", "Withdrawal", "Liquidation"]:
            event = getattr(self.vault_contract.events, event_name)
            logs = _get_event_logs(event, from_block, to_block)

            for log in logs:
                entry = {
                    "event_type": event_name,
                    "block_number": log.block_number,
                    "tx_hash": "0x" + log.transaction_hash.hex(),
                    "log_index": log.log_index,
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

    def fetch_view_key_registered_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch ViewKeyRegistered events from ViewKeyRegistry."""
        if not self.vkr_contract:
            return []
        logs = _get_event_logs(
            self.vkr_contract.events.ViewKeyRegistered, from_block, to_block
        )
        results = []
        for log in logs:
            results.append({
                "depositor": log.args.depositor,
                "view_key_public_key": "0x" + log.args.viewKeyPublicKey.hex(),
                "key_type": log.args.keyType,
                "key_index": log.args.keyIndex,
                "block_number": log.block_number,
                "tx_hash": "0x" + log.transaction_hash.hex(),
            })
        return results

    def fetch_view_key_revoked_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch ViewKeyRevoked events from ViewKeyRegistry."""
        if not self.vkr_contract:
            return []
        logs = _get_event_logs(
            self.vkr_contract.events.ViewKeyRevoked, from_block, to_block
        )
        results = []
        for log in logs:
            results.append({
                "depositor": log.args.depositor,
                "key_index": log.args.keyIndex,
                "block_number": log.block_number,
                "tx_hash": "0x" + log.transaction_hash.hex(),
            })
        return results

    def fetch_view_key_delegated_events(
        self, from_block: int, to_block: int
    ) -> list[dict]:
        """Fetch ViewKeyDelegated events from ViewKeyRegistry."""
        if not self.vkr_contract:
            return []
        logs = _get_event_logs(
            self.vkr_contract.events.ViewKeyDelegated, from_block, to_block
        )
        results = []
        for log in logs:
            results.append({
                "depositor": log.args.depositor,
                "auditor": log.args.auditor,
                "view_key_public_key": "0x" + log.args.viewKeyPublicKey.hex(),
                "delegation_index": log.args.delegationIndex,
                "block_number": log.block_number,
                "tx_hash": "0x" + log.transaction_hash.hex(),
            })
        return results
