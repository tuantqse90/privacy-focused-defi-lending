"""Relayer service configuration."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    rpc_url: str = "http://localhost:8545"
    chain_id: int = 31337
    relayer_private_key: str = ""
    privacy_vault_address: str = ""
    relayer_contract_address: str = ""
    min_fee_wei: int = 1_000_000_000_000_000
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    redis_url: str = "redis://localhost:6379/0"
    fee_multiplier: float = 1.2
    max_pending_txs: int = 100
    rate_limit_requests: int = 60
    rate_limit_window: int = 60

    # Sanctions screening
    sanctions_mode: str = "disabled"  # "disabled" | "blocklist" | "api"
    sanctions_blocklist: str = ""  # Comma-separated addresses

    # Circuit breaker
    circuit_breaker_enabled: bool = False
    cb_max_relays_per_minute: int = 100
    cb_max_large_withdrawals_per_hour: int = 10
    cb_large_withdrawal_threshold: int = 100_000_000_000_000_000_000  # 100 ETH

    # Sentry error tracking
    sentry_dsn: str = ""
    sentry_traces_sample_rate: float = 0.1
    sentry_environment: str = ""

    model_config = {"env_prefix": "RELAYER_"}


settings = Settings()
