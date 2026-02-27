"""Tests for the EventListener class.

All Web3 contract interactions are mocked — no real RPC calls are made.
"""

from unittest.mock import MagicMock, patch

from src.services.event_listener import EventListener


def _make_mock_log(
    *,
    args: dict,
    block_number: int = 100,
    tx_hash: bytes = b"\xaa" * 32,
    log_index: int = 0,
) -> MagicMock:
    """Create a mock event log with the expected attributes."""
    log = MagicMock()
    log.args = MagicMock()

    # Set up args as an object with attribute access
    for key, value in args.items():
        setattr(log.args, key, value)

    # Also support dict-style .get() for protocolId
    log.args.get = lambda k, default=None: args.get(k, default)

    # web3.py v7 uses snake_case attributes
    log.block_number = block_number
    log.transaction_hash = tx_hash
    log.log_index = log_index
    return log


class TestFetchLeafEvents:
    @patch("src.services.event_listener.Web3")
    def test_fetch_leaf_events(self, mock_web3_class):
        """Verify LeafInserted events are parsed correctly."""
        # Set up Web3 mock
        mock_w3 = MagicMock()
        mock_web3_class.to_checksum_address = lambda x: x

        commitment_bytes = b"\x01" * 32
        root_bytes = b"\x02" * 32

        mock_leaf_log = _make_mock_log(
            args={
                "commitment": commitment_bytes,
                "index": 0,
                "newRoot": root_bytes,
            },
            block_number=50,
            tx_hash=b"\xcc" * 32,
            log_index=3,
        )

        # Set up contract mock
        mock_pm_contract = MagicMock()
        mock_pm_contract.events.LeafInserted.return_value.get_logs.return_value = [
            mock_leaf_log
        ]

        mock_vault_contract = MagicMock()
        mock_w3.eth.contract = MagicMock(
            side_effect=[mock_vault_contract, mock_pm_contract]
        )

        listener = EventListener(
            w3=mock_w3,
            vault_address="0x" + "11" * 20,
            position_manager_address="0x" + "22" * 20,
        )

        events = listener.fetch_leaf_events(from_block=1, to_block=100)

        assert len(events) == 1
        event = events[0]
        assert event["commitment"] == "0x" + commitment_bytes.hex()
        assert event["index"] == 0
        assert event["new_root"] == "0x" + root_bytes.hex()
        assert event["block_number"] == 50
        assert event["tx_hash"] == "0x" + (b"\xcc" * 32).hex()
        assert event["log_index"] == 3


class TestFetchNullifierEvents:
    @patch("src.services.event_listener.Web3")
    def test_fetch_nullifier_events(self, mock_web3_class):
        """Verify NullifierMarked events are parsed correctly."""
        mock_w3 = MagicMock()
        mock_web3_class.to_checksum_address = lambda x: x

        nullifier_bytes = b"\xdd" * 32

        mock_null_log = _make_mock_log(
            args={"nullifier": nullifier_bytes},
            block_number=75,
            tx_hash=b"\xee" * 32,
            log_index=1,
        )

        mock_pm_contract = MagicMock()
        mock_pm_contract.events.NullifierMarked.return_value.get_logs.return_value = [
            mock_null_log
        ]

        mock_vault_contract = MagicMock()
        mock_w3.eth.contract = MagicMock(
            side_effect=[mock_vault_contract, mock_pm_contract]
        )

        listener = EventListener(
            w3=mock_w3,
            vault_address="0x" + "11" * 20,
            position_manager_address="0x" + "22" * 20,
        )

        events = listener.fetch_nullifier_events(from_block=1, to_block=100)

        assert len(events) == 1
        event = events[0]
        assert event["nullifier"] == "0x" + nullifier_bytes.hex()
        assert event["block_number"] == 75
        assert event["tx_hash"] == "0x" + (b"\xee" * 32).hex()
        assert event["log_index"] == 1


class TestFetchProtocolEventsSorted:
    @patch("src.services.event_listener.Web3")
    def test_fetch_protocol_events_sorted(self, mock_web3_class):
        """Verify protocol events are sorted by (block_number, log_index)."""
        mock_w3 = MagicMock()
        mock_web3_class.to_checksum_address = lambda x: x

        # Create events out of order across different event types
        deposit_log = _make_mock_log(
            args={
                "commitment": b"\x01" * 32,
                "asset": b"\x00" * 20,
                "protocolId": 1,
            },
            block_number=100,
            tx_hash=b"\xaa" * 32,
            log_index=5,
        )

        borrow_log = _make_mock_log(
            args={
                "nullifier": b"\x02" * 32,
                "newCommitment": b"\x03" * 32,
                "protocolId": 1,
            },
            block_number=100,
            tx_hash=b"\xbb" * 32,
            log_index=2,
        )

        # Set up the vault contract mock
        mock_vault_contract = MagicMock()

        # Deposit returns log at block 100, log_index 5
        mock_vault_contract.events.Deposit.return_value.get_logs.return_value = [
            deposit_log
        ]
        # Borrow returns log at block 100, log_index 2
        mock_vault_contract.events.Borrow.return_value.get_logs.return_value = [
            borrow_log
        ]
        # Other event types return empty
        mock_vault_contract.events.Repay.return_value.get_logs.return_value = []
        mock_vault_contract.events.Withdrawal.return_value.get_logs.return_value = []
        mock_vault_contract.events.Liquidation.return_value.get_logs.return_value = []

        mock_pm_contract = MagicMock()
        mock_w3.eth.contract = MagicMock(
            side_effect=[mock_vault_contract, mock_pm_contract]
        )

        listener = EventListener(
            w3=mock_w3,
            vault_address="0x" + "11" * 20,
            position_manager_address="0x" + "22" * 20,
        )

        events = listener.fetch_protocol_events(from_block=1, to_block=200)

        assert len(events) == 2
        # Borrow (log_index=2) should come before Deposit (log_index=5) due to sorting
        assert events[0]["event_type"] == "Borrow"
        assert events[0]["log_index"] == 2
        assert events[1]["event_type"] == "Deposit"
        assert events[1]["log_index"] == 5

        # Verify Deposit event has commitment and no nullifier
        assert events[1]["commitment"] == "0x" + (b"\x01" * 32).hex()
        assert events[1]["nullifier"] is None

        # Verify Borrow event has both nullifier and commitment
        assert events[0]["nullifier"] == "0x" + (b"\x02" * 32).hex()
        assert events[0]["commitment"] == "0x" + (b"\x03" * 32).hex()
