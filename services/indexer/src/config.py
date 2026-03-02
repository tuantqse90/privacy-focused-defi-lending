"""Indexer service configuration."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://privacy:privacy@localhost:5432/privacy_indexer"
    redis_url: str = "redis://localhost:6379/0"
    rpc_url: str = "http://localhost:8545"
    indexer_start_block: int = 0
    api_host: str = "0.0.0.0"
    api_port: int = 8001
    privacy_vault_address: str = ""
    position_manager_address: str = ""
    view_key_registry_address: str = ""
    poll_interval_seconds: float = 2.0
    batch_size: int = 1000

    # Sentry error tracking
    sentry_dsn: str = ""
    sentry_traces_sample_rate: float = 0.1
    sentry_environment: str = ""

    model_config = {"env_prefix": "INDEXER_"}

    @property
    def async_database_url(self) -> str:
        """Ensure database URL uses asyncpg driver (Railway provides postgresql://)."""
        url = self.database_url
        if url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
        return url


settings = Settings()
