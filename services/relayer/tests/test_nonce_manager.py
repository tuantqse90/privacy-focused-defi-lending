"""Tests for the NonceManager."""

from unittest.mock import MagicMock


def test_sync_from_chain(mock_web3_service, mock_redis):
    """sync_from_chain should fetch on-chain nonce and set in Redis."""
    from src.services.nonce_manager import NonceManager

    mock_web3_service.get_nonce.return_value = 42
    manager = NonceManager(mock_redis, mock_web3_service)

    nonce = manager.sync_from_chain()
    assert nonce == 42
    mock_redis.set.assert_called_with("relayer:nonce", 42)


def test_get_and_increment(mock_web3_service, mock_redis):
    """get_and_increment should atomically increment via Redis."""
    from src.services.nonce_manager import NonceManager

    mock_redis.incr.return_value = 6  # Redis INCR returns the new value
    manager = NonceManager(mock_redis, mock_web3_service)

    nonce = manager.get_and_increment()
    assert nonce == 5  # new_value - 1
    mock_redis.incr.assert_called_with("relayer:nonce")


def test_current_nonce(mock_web3_service, mock_redis):
    """current() should return the stored nonce without incrementing."""
    from src.services.nonce_manager import NonceManager

    mock_redis.get.return_value = b"10"
    manager = NonceManager(mock_redis, mock_web3_service)

    assert manager.current() == 10
    mock_redis.incr.assert_not_called()
