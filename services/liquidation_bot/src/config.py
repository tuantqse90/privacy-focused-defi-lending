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

    model_config = {"env_prefix": "LIQUIDATION_"}


settings = Settings()
