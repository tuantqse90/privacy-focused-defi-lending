"""Anonymity set tests — pure Python, verify set growth/shrinkage properties."""

from web3 import Web3


def _random_commitment(seed: int) -> bytes:
    return Web3.keccak(seed.to_bytes(32, "big"))


class AnonymityTracker:
    """Simple anonymity set tracker based on note lifecycle."""

    def __init__(self) -> None:
        self.active_notes: set[bytes] = set()

    def deposit(self, commitment: bytes) -> None:
        self.active_notes.add(commitment)

    def borrow(self, nullifier: bytes, new_commitment: bytes) -> None:
        # Borrow nullifies old note and creates a new one (set size stays same)
        self.active_notes.discard(nullifier)
        self.active_notes.add(new_commitment)

    def withdraw(self, nullifier: bytes, new_commitment: bytes | None = None) -> None:
        # Withdraw nullifies; partial withdrawal creates new note
        self.active_notes.discard(nullifier)
        if new_commitment is not None:
            self.active_notes.add(new_commitment)

    @property
    def size(self) -> int:
        return len(self.active_notes)


class TestAnonymitySetGrows:
    def test_set_grows_with_deposits(self):
        """Each deposit should increase the anonymity set by 1."""
        tracker = AnonymityTracker()
        assert tracker.size == 0

        for i in range(10):
            c = _random_commitment(2000 + i)
            tracker.deposit(c)
            assert tracker.size == i + 1


class TestAnonymitySetDecreasesOnWithdraw:
    def test_set_decreases_on_full_withdrawal(self):
        """Full withdrawal (no new commitment) shrinks the set."""
        tracker = AnonymityTracker()
        commitments = [_random_commitment(2100 + i) for i in range(5)]
        for c in commitments:
            tracker.deposit(c)
        assert tracker.size == 5

        # Full withdraw — removes note, no replacement
        tracker.withdraw(commitments[0])
        assert tracker.size == 4

        tracker.withdraw(commitments[1])
        assert tracker.size == 3


class TestAnonymitySetStableOnBorrow:
    def test_set_stable_on_borrow(self):
        """Borrow nullifies old note and creates new one — set size unchanged."""
        tracker = AnonymityTracker()
        commitments = [_random_commitment(2200 + i) for i in range(5)]
        for c in commitments:
            tracker.deposit(c)
        assert tracker.size == 5

        # Borrow: remove old, add new → size unchanged
        new_c = _random_commitment(2210)
        tracker.borrow(commitments[0], new_c)
        assert tracker.size == 5

        # Another borrow
        new_c2 = _random_commitment(2211)
        tracker.borrow(commitments[1], new_c2)
        assert tracker.size == 5
