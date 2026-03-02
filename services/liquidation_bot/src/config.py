"""Liquidation bot configuration."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    rpc_url: str = "http://localhost:8545"
    bot_private_key: str = ""
    privacy_vault_address: str = ""
    threshold_buffer: float = 0.05
    api_host: str = "0.0.0.0"
    api_port: int = 8002
    relayer_url: str = "http://localhost:8000"
    indexer_url: str = "http://localhost:8001"
    poll_interval_seconds: float = 5.0
    max_concurrent_liquidations: int = 3
    adapter_addresses: str = ""  # JSON string: '{"1": "0x..."}'
    liquidation_private_key: str = ""  # Hex ECIES private key for decrypting positions
    auto_discover_positions: bool = True  # Enable automatic position discovery
    discovery_poll_interval: float = 10.0  # Seconds between discovery polls

    # Sentry error tracking
    sentry_dsn: str = ""
    sentry_traces_sample_rate: float = 0.1
    sentry_environment: str = ""

    model_config = {"env_prefix": "LIQUIDATION_"}


settings = Settings()
