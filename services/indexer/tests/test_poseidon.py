"""Tests for Poseidon hash implementation against circomlibjs reference vectors."""

import json
from pathlib import Path

from src.merkle.poseidon import poseidon_hash

VECTORS_PATH = (
    Path(__file__).resolve().parent.parent.parent.parent
    / "tests"
    / "fixtures"
    / "poseidon_test_vectors.json"
)


class TestPoseidonVectors:
    """Verify Poseidon t=3 against known test vectors."""

    def test_hash_zero_zero(self):
        """Poseidon(0, 0) must match the circomlibjs reference."""
        assert (
            poseidon_hash(0, 0)
            == 0x2098F5FB9E239EAB3CEAC3F27B81E481DC3124D55FFED523A839EE8446B64864
        )

    def test_hash_one_two(self):
        """Poseidon(1, 2) must match the circomlibjs reference."""
        assert (
            poseidon_hash(1, 2)
            == 0x115CC0F5E7D690413DF64C6B9662E9CF2A3617F2743245519E19607A4417189A
        )

    def test_hash_from_vectors_file(self):
        """All t3 vectors in the shared fixture file must pass."""
        with open(VECTORS_PATH) as f:
            vectors = json.load(f)
        for v in vectors["t3"]["vectors"]:
            inputs = [int(x, 16) for x in v["inputs"]]
            expected = int(v["output_hex"], 16)
            result = poseidon_hash(inputs[0], inputs[1])
            assert result == expected, (
                f"Poseidon({inputs[0]:#x}, {inputs[1]:#x}) = {result:#x}, "
                f"expected {expected:#x}"
            )

    def test_hash_zero_one(self):
        """Poseidon(0, 1) -- asymmetry check."""
        assert (
            poseidon_hash(0, 1)
            == 0x1BD20834F5DE9830C643778A2E88A3A1363C8B9AC083D36D75BF87C49953E65E
        )

    def test_hash_one_zero(self):
        """Poseidon(1, 0) -- asymmetry check (must differ from (0,1))."""
        assert (
            poseidon_hash(1, 0)
            == 0x28BB28A2C7566E896A177DC7328D4298D197973BCAC177FB8291984A1CC43B7F
        )

    def test_asymmetry(self):
        """Poseidon(a, b) != Poseidon(b, a) for distinct a, b."""
        assert poseidon_hash(0, 1) != poseidon_hash(1, 0)
        assert poseidon_hash(1, 2) != poseidon_hash(2, 1)

    def test_deterministic(self):
        """Same inputs always yield the same output."""
        a = poseidon_hash(42, 99)
        b = poseidon_hash(42, 99)
        assert a == b

    def test_output_in_field(self):
        """Output must be in the BN254 scalar field [0, P)."""
        from src.merkle.poseidon import P

        result = poseidon_hash(0, 0)
        assert 0 <= result < P

        result = poseidon_hash(P - 1, P - 1)
        assert 0 <= result < P
