"""Fee estimation service for relay operations."""

from src.services.web3_service import Web3Service


class FeeService:
    """Estimates relay fees based on gas cost and a configurable multiplier."""

    # Approximate gas costs per operation type
    GAS_ESTIMATES: dict[str, int] = {
        "borrow": 350_000,
        "repay": 300_000,
        "withdraw": 350_000,
        "liquidate": 400_000,
    }

    def __init__(self, web3_service: Web3Service, fee_multiplier: float = 1.2) -> None:
        self.web3_service = web3_service
        self.fee_multiplier = fee_multiplier

    def estimate_fee(self, operation_type: str) -> dict:
        """Return fee estimate for the given operation type."""
        gas = self.GAS_ESTIMATES.get(operation_type, 350_000)
        gas_price = self.web3_service.get_gas_price()
        fee = int(gas * gas_price * self.fee_multiplier)
        return {
            "operation_type": operation_type,
            "estimated_gas": gas,
            "gas_price_wei": gas_price,
            "fee_wei": fee,
        }
