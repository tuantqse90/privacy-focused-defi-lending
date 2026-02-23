"""Redis-backed nonce manager for atomic nonce assignment."""

import redis
import structlog

from src.services.web3_service import Web3Service

logger = structlog.get_logger()


class NonceManager:
    """Manages the relayer's transaction nonce using Redis for atomicity."""

    NONCE_KEY = "relayer:nonce"

    def __init__(self, redis_client: redis.Redis, web3_service: Web3Service) -> None:
        self.redis = redis_client
        self.web3_service = web3_service

    def sync_from_chain(self) -> int:
        """Sync nonce from on-chain transaction count and set in Redis."""
        on_chain = self.web3_service.get_nonce()
        self.redis.set(self.NONCE_KEY, on_chain)
        logger.info("nonce_synced", on_chain_nonce=on_chain)
        return on_chain

    def get_and_increment(self) -> int:
        """Atomically get current nonce and increment. Returns the nonce to use."""
        return self.redis.incr(self.NONCE_KEY) - 1

    def current(self) -> int:
        """Return the current nonce value without incrementing."""
        val = self.redis.get(self.NONCE_KEY)
        return int(val) if val else 0
