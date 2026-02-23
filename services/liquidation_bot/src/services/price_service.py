"""Price service — fetches oracle prices and risk parameters from adapter contracts."""

import structlog
from web3 import Web3

logger = structlog.get_logger()

ADAPTER_ABI = [
    {
        "name": "getOraclePrice",
        "type": "function",
        "inputs": [{"name": "asset", "type": "address"}],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    {
        "name": "getLiquidationThreshold",
        "type": "function",
        "inputs": [{"name": "asset", "type": "address"}],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    {
        "name": "getLiquidationBonus",
        "type": "function",
        "inputs": [{"name": "asset", "type": "address"}],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
    {
        "name": "getCloseFactor",
        "type": "function",
        "inputs": [],
        "outputs": [{"name": "", "type": "uint256"}],
        "stateMutability": "view",
    },
]


class PriceService:
    """Fetches on-chain oracle prices and risk parameters from lending adapters."""

    def __init__(self, w3: Web3, adapter_addresses: dict[int, str]) -> None:
        self.w3 = w3
        self.adapters: dict[int, object] = {}
        for protocol_id, address in adapter_addresses.items():
            self.adapters[protocol_id] = w3.eth.contract(
                address=Web3.to_checksum_address(address),
                abi=ADAPTER_ABI,
            )

    def get_oracle_price(self, protocol_id: int, asset: str) -> int:
        """Get the oracle price for an asset on a given protocol (18 decimals)."""
        adapter = self._get_adapter(protocol_id)
        return adapter.functions.getOraclePrice(
            Web3.to_checksum_address(asset)
        ).call()

    def get_liquidation_threshold(self, protocol_id: int, asset: str) -> int:
        """Get the liquidation threshold (basis points, e.g. 8250 = 82.5%)."""
        adapter = self._get_adapter(protocol_id)
        return adapter.functions.getLiquidationThreshold(
            Web3.to_checksum_address(asset)
        ).call()

    def get_liquidation_bonus(self, protocol_id: int, asset: str) -> int:
        """Get the liquidation bonus (basis points, e.g. 500 = 5%)."""
        adapter = self._get_adapter(protocol_id)
        return adapter.functions.getLiquidationBonus(
            Web3.to_checksum_address(asset)
        ).call()

    def get_close_factor(self, protocol_id: int) -> int:
        """Get the close factor (basis points, e.g. 5000 = 50%)."""
        adapter = self._get_adapter(protocol_id)
        return adapter.functions.getCloseFactor().call()

    def _get_adapter(self, protocol_id: int):
        if protocol_id not in self.adapters:
            raise ValueError(f"Unknown protocol ID: {protocol_id}")
        return self.adapters[protocol_id]
