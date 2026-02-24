"""Shamir Secret Sharing -- placeholder for Phase B threshold decryption.

In the threshold upgrade, the liquidation private key will be split into N shares
using Shamir's Secret Sharing. M-of-N shares are required to reconstruct the key.
This module is a stub that will be implemented when threshold decryption is needed.
"""

import structlog

logger = structlog.get_logger()


class ShamirThresholdDecryptor:
    """Placeholder for threshold decryption (Phase B).

    In the current MVP, a single ECIES keypair is used. This class will be
    implemented when N-of-M threshold decryption is required.
    """

    def __init__(self, threshold: int = 2, total_shares: int = 3) -> None:
        self.threshold = threshold
        self.total_shares = total_shares
        logger.warning(
            "shamir_stub_initialized",
            msg="Threshold decryption not yet implemented",
            threshold=threshold,
            total_shares=total_shares,
        )

    def reconstruct_key(self, shares: list[bytes]) -> bytes:
        """Reconstruct the private key from shares (stub)."""
        raise NotImplementedError(
            "Shamir threshold decryption is planned for Phase B"
        )
