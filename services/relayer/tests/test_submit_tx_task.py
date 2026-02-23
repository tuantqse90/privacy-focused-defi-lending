"""Tests for the submit_relay_tx Celery task."""

from unittest.mock import MagicMock, patch

import pytest


def test_successful_submission():
    """Task should submit relay and return tx hash."""
    mock_web3 = MagicMock()
    mock_web3.submit_relay.return_value = "0x" + "ab" * 32

    mock_settings = MagicMock()
    mock_settings.rpc_url = "http://localhost:8545"
    mock_settings.relayer_private_key = "0x" + "ff" * 32
    mock_settings.relayer_contract_address = "0x" + "11" * 20
    mock_settings.chain_id = 31337

    with patch("src.services.web3_service.Web3Service", return_value=mock_web3), \
         patch("src.config.settings", mock_settings):
        from src.tasks.submit_tx import submit_relay_tx

        result = submit_relay_tx(
            op_type=1,
            proof_hex="0x" + "aa" * 64,
            public_inputs_hex=["0x" + "00" * 32] * 11,
            relay_nonce_hex="0x" + "bb" * 32,
        )

    assert result["tx_hash"] == "0x" + "ab" * 32
    assert result["status"] == "submitted"
    mock_web3.submit_relay.assert_called_once()


def test_retry_on_error():
    """Task should raise on Web3 exceptions (retry in Celery worker context)."""
    mock_web3 = MagicMock()
    mock_web3.submit_relay.side_effect = Exception("nonce too low")

    mock_settings = MagicMock()
    mock_settings.rpc_url = "http://localhost:8545"
    mock_settings.relayer_private_key = "0x" + "ff" * 32
    mock_settings.relayer_contract_address = "0x" + "11" * 20
    mock_settings.chain_id = 31337

    with patch("src.services.web3_service.Web3Service", return_value=mock_web3), \
         patch("src.config.settings", mock_settings):
        from src.tasks.submit_tx import submit_relay_tx

        with pytest.raises(Exception):
            submit_relay_tx(
                op_type=1,
                proof_hex="0x" + "aa" * 64,
                public_inputs_hex=["0x" + "00" * 32] * 11,
                relay_nonce_hex="0x" + "bb" * 32,
            )


def test_hex_conversion():
    """Task should correctly convert hex strings to bytes."""
    mock_web3 = MagicMock()
    mock_web3.submit_relay.return_value = "0x" + "cd" * 32

    mock_settings = MagicMock()
    mock_settings.rpc_url = "http://localhost:8545"
    mock_settings.relayer_private_key = "0x" + "ff" * 32
    mock_settings.relayer_contract_address = "0x" + "11" * 20
    mock_settings.chain_id = 31337

    with patch("src.services.web3_service.Web3Service", return_value=mock_web3), \
         patch("src.config.settings", mock_settings):
        from src.tasks.submit_tx import submit_relay_tx

        submit_relay_tx(
            op_type=2,
            proof_hex="0xaabb",
            public_inputs_hex=["0x" + "01" * 32] * 7,
            relay_nonce_hex="0x" + "cc" * 32,
        )

    call_args = mock_web3.submit_relay.call_args
    assert call_args[0][0] == 2  # op_type
    assert call_args[0][1] == bytes.fromhex("aabb")  # proof
    assert len(call_args[0][2]) == 7  # public_inputs
    assert call_args[0][3] == bytes.fromhex("cc" * 32)  # nonce
