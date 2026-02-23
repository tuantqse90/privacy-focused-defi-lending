"""Commitment privacy tests — verify hiding property of note commitments.

Pure Python tests (no Anvil required). Verifies that commitments are
cryptographically hiding: different nonces produce different commitments,
and commitment distribution is statistically uniform.
"""

from web3 import Web3

from fixtures.notes import make_commitment


class TestDifferentNonceDifferentCommitment:
    def test_different_nonce_produces_different_commitment(self):
        """Same secret + different nonce → different commitment (hiding property)."""
        secret = b"\x01" * 32

        commitments = set()
        for nonce in range(100):
            c = make_commitment(secret, nonce)
            commitments.add(c)

        # All 100 commitments should be unique
        assert len(commitments) == 100, (
            f"Expected 100 unique commitments, got {len(commitments)}"
        )


class TestCommitmentDistribution:
    def test_statistical_distribution(self):
        """Commitments should be uniformly distributed across the hash space.

        Check that the first byte of 1000 commitments covers at least 200
        of the 256 possible byte values (expected ~255 for uniform distribution).
        """
        secret = b"\xAB" * 32
        first_bytes: set[int] = set()

        for nonce in range(1000):
            c = make_commitment(secret, nonce)
            first_bytes.add(c[0])

        # With 1000 samples from 256 buckets, birthday paradox gives us
        # very high probability of hitting > 200 unique first bytes
        assert len(first_bytes) >= 200, (
            f"Only {len(first_bytes)} unique first bytes out of 1000 commitments — "
            f"distribution may not be uniform"
        )
