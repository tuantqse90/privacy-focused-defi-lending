"""Web3 interaction wrapper for the Relayer.sol contract."""

import structlog
from web3 import Web3
from web3.exceptions import TransactionNotFound

logger = structlog.get_logger()

RELAYER_ABI = [
    {
        "name": "relay",
        "type": "function",
        "inputs": [
            {"name": "opType", "type": "uint256"},
            {"name": "proof", "type": "bytes"},
            {"name": "publicInputs", "type": "bytes32[]"},
            {"name": "relayNonce", "type": "bytes32"},
        ],
        "outputs": [],
        "stateMutability": "nonpayable",
    }
]


class Web3Service:
    """Wraps web3.py interactions with the on-chain Relayer contract."""

    def __init__(
        self,
        rpc_url: str,
        private_key: str,
        relayer_contract_address: str,
        chain_id: int,
    ) -> None:
        self.w3 = Web3(Web3.HTTPProvider(rpc_url))
        self.account = self.w3.eth.account.from_key(private_key)
        self.chain_id = chain_id
        self.contract = self.w3.eth.contract(
            address=Web3.to_checksum_address(relayer_contract_address),
            abi=RELAYER_ABI,
        )

    def submit_relay(
        self,
        op_type: int,
        proof: bytes,
        public_inputs: list[bytes],
        nonce: bytes,
    ) -> str:
        """Build, sign, and send a relay transaction. Returns tx hash hex string."""
        tx_nonce = self.w3.eth.get_transaction_count(self.account.address)
        gas_price = self.w3.eth.gas_price

        tx = self.contract.functions.relay(
            op_type,
            proof,
            public_inputs,
            nonce,
        ).build_transaction(
            {
                "from": self.account.address,
                "nonce": tx_nonce,
                "gasPrice": gas_price,
                "gas": 500_000,
                "chainId": self.chain_id,
            }
        )

        signed = self.account.sign_transaction(tx)
        tx_hash = self.w3.eth.send_raw_transaction(signed.raw_transaction)
        hex_hash = tx_hash.hex()

        logger.info(
            "relay_tx_sent",
            tx_hash=hex_hash,
            op_type=op_type,
            nonce=tx_nonce,
        )
        return hex_hash

    def get_tx_receipt(self, tx_hash: str) -> dict | None:
        """Get transaction receipt. Returns None if not found."""
        try:
            receipt = self.w3.eth.get_transaction_receipt(tx_hash)
            return dict(receipt)
        except TransactionNotFound:
            return None

    def get_gas_price(self) -> int:
        """Return current gas price in wei."""
        return self.w3.eth.gas_price

    def get_balance(self) -> int:
        """Return relayer account balance in wei."""
        return self.w3.eth.get_balance(self.account.address)

    def get_nonce(self) -> int:
        """Return on-chain transaction count for the relayer account."""
        return self.w3.eth.get_transaction_count(self.account.address)

    def get_latest_block(self) -> int:
        """Return the latest block number."""
        return self.w3.eth.block_number
