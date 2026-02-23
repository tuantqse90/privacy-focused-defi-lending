"""Tests for the Web3Service."""

from unittest.mock import MagicMock, patch


def test_get_gas_price():
    """get_gas_price should return gas price from web3."""
    with patch("src.services.web3_service.Web3") as MockWeb3:
        mock_w3 = MagicMock()
        mock_w3.eth.gas_price = 20_000_000_000
        MockWeb3.return_value = mock_w3
        MockWeb3.HTTPProvider.return_value = MagicMock()
        MockWeb3.to_checksum_address.return_value = "0x" + "11" * 20

        from src.services.web3_service import Web3Service

        service = Web3Service(
            rpc_url="http://localhost:8545",
            private_key="0x" + "ff" * 32,
            relayer_contract_address="0x" + "11" * 20,
            chain_id=31337,
        )
        assert service.get_gas_price() == 20_000_000_000


def test_get_balance():
    """get_balance should return relayer account balance."""
    with patch("src.services.web3_service.Web3") as MockWeb3:
        mock_w3 = MagicMock()
        mock_w3.eth.get_balance.return_value = 5 * 10**18
        MockWeb3.return_value = mock_w3
        MockWeb3.HTTPProvider.return_value = MagicMock()
        MockWeb3.to_checksum_address.return_value = "0x" + "11" * 20

        from src.services.web3_service import Web3Service

        service = Web3Service(
            rpc_url="http://localhost:8545",
            private_key="0x" + "ff" * 32,
            relayer_contract_address="0x" + "11" * 20,
            chain_id=31337,
        )
        assert service.get_balance() == 5 * 10**18


def test_get_latest_block():
    """get_latest_block should return block number."""
    with patch("src.services.web3_service.Web3") as MockWeb3:
        mock_w3 = MagicMock()
        mock_w3.eth.block_number = 999
        MockWeb3.return_value = mock_w3
        MockWeb3.HTTPProvider.return_value = MagicMock()
        MockWeb3.to_checksum_address.return_value = "0x" + "11" * 20

        from src.services.web3_service import Web3Service

        service = Web3Service(
            rpc_url="http://localhost:8545",
            private_key="0x" + "ff" * 32,
            relayer_contract_address="0x" + "11" * 20,
            chain_id=31337,
        )
        assert service.get_latest_block() == 999
