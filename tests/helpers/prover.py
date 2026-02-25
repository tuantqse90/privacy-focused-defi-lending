"""Real ZK proof generation via nargo + bb CLI.

Provides ProofGenerator that:
  1. Computes Poseidon commitments/nullifiers/roots using the project's Python Poseidon
  2. Reads on-chain zeroHashes from PositionManager for correct Merkle paths
  3. Writes Prover.toml, calls `nargo execute` + `bb prove`
  4. Parses binary proof output into (proof_bytes, public_inputs_list)

Requires nargo and bb (Barretenberg) on PATH.
"""

import importlib.util
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

# Detect nargo / bb availability
HAS_NARGO = shutil.which("nargo") is not None
HAS_BB = shutil.which("bb") is not None

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
CIRCUITS_DIR = REPO_ROOT / "circuits"

# PI counts per circuit (must match ZKVerifier.sol)
PI_COUNTS = {
    "deposit": 4,
    "borrow": 11,
    "repay": 7,
    "withdraw": 12,
    "liquidate": 12,
}

# Proof body size for Ultraplonk proofs (constant across all circuits)
PROOF_BODY_SIZE = 2144


def _import_poseidon_module():
    """Import scripts/populate-prover-toml.py via importlib (filename has hyphens)."""
    spec = importlib.util.spec_from_file_location(
        "populate_prover_toml",
        REPO_ROOT / "scripts" / "populate-prover-toml.py",
    )
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# Load Poseidon functions at module level
_poseidon = _import_poseidon_module()
hash_1 = _poseidon.hash_1
hash_2 = _poseidon.hash_2
hash_3 = _poseidon.hash_3
hash_7 = _poseidon.hash_7
compute_commitment = _poseidon.compute_commitment
compute_owner = _poseidon.compute_owner
compute_nullifier = _poseidon.compute_nullifier
compute_merkle_root = _poseidon.compute_merkle_root
ACTION_BORROW = _poseidon.ACTION_BORROW
ACTION_REPAY = _poseidon.ACTION_REPAY
ACTION_WITHDRAW = _poseidon.ACTION_WITHDRAW
ACTION_LIQUIDATE = _poseidon.ACTION_LIQUIDATE
SCALE_FACTOR = _poseidon.SCALE_FACTOR
P = _poseidon.P


def _to_hex(val: int) -> str:
    """Convert int to hex string for Prover.toml."""
    return hex(val)


def _format_array(values: list[str]) -> str:
    """Format a list of hex strings as a TOML array."""
    items = ", ".join(f'"{v}"' for v in values)
    return f"[{items}]"


def _int_to_bytes32(val: int) -> bytes:
    """Convert a field element int to 32-byte big-endian bytes."""
    return val.to_bytes(32, "big")


@dataclass
class ProofResult:
    """Result of proof generation."""
    proof: bytes
    public_inputs: list[bytes]


def _compute_zero_hashes_python(depth: int = 20) -> list[int]:
    """Compute zeroHashes matching PositionManager's Poseidon-based initialization.

    zeroHashes[0] = Poseidon(0, 0)
    zeroHashes[i] = Poseidon(zeroHashes[i-1], zeroHashes[i-1])
    """
    zh = [0] * depth
    zh[0] = hash_2(0, 0)
    for i in range(1, depth):
        zh[i] = hash_2(zh[i - 1], zh[i - 1])
    return zh


def _build_merkle_path_for_index(
    leaf_index: int,
    tree_leaves: list[int],
    zero_hashes: list[int],
    depth: int = 20,
) -> list[int]:
    """Build a Merkle sibling path for a leaf at the given index.

    Args:
        leaf_index: The index of the leaf we're proving membership for.
        tree_leaves: All leaves currently in the tree (as ints).
        zero_hashes: The precomputed zero hashes from the on-chain tree.
        depth: Tree depth (20).

    Returns:
        List of 20 sibling values for the Merkle path.
    """
    # Build the tree level by level
    current_level = list(tree_leaves)
    path = []

    for level in range(depth):
        # Pad current level to even length with zero hash at this level
        level_zero = zero_hashes[level] if level < len(zero_hashes) else 0
        if len(current_level) % 2 != 0:
            current_level.append(level_zero)

        # Find sibling
        idx = leaf_index >> level
        sibling_idx = idx ^ 1
        if sibling_idx < len(current_level):
            path.append(current_level[sibling_idx])
        else:
            path.append(level_zero)

        # Compute next level
        next_level = []
        for i in range(0, len(current_level), 2):
            left = current_level[i]
            right = current_level[i + 1] if i + 1 < len(current_level) else level_zero
            next_level.append(hash_2(left, right))
        current_level = next_level

    return path


class ProofGenerator:
    """Generates real ZK proofs for all 5 circuits using nargo + bb CLI."""

    def __init__(self, circuits_dir: Path | None = None):
        self.circuits_dir = circuits_dir or CIRCUITS_DIR
        self.zero_hashes = _compute_zero_hashes_python()

    def _write_prover_toml(self, circuit_name: str, content: str, work_dir: Path) -> Path:
        """Write Prover.toml to the circuit's directory."""
        prover_path = work_dir / "Prover.toml"
        prover_path.write_text(content)
        return prover_path

    def _nargo_execute(self, circuit_name: str, work_dir: Path) -> Path:
        """Run nargo execute and return the witness path."""
        result = subprocess.run(
            ["nargo", "execute", "--prover-name", "Prover"],
            cwd=str(work_dir),
            capture_output=True,
            text=True,
            timeout=120,
        )
        if result.returncode != 0:
            raise RuntimeError(
                f"nargo execute failed for {circuit_name}:\n"
                f"stdout: {result.stdout[-2000:]}\n"
                f"stderr: {result.stderr[-2000:]}"
            )
        witness_path = work_dir / "target" / f"{circuit_name}.gz"
        if not witness_path.exists():
            raise RuntimeError(
                f"Witness file not found at {witness_path}\n"
                f"stdout: {result.stdout[-1000:]}"
            )
        return witness_path

    def _bb_prove(self, circuit_name: str, work_dir: Path) -> bytes:
        """Run bb prove and return the raw proof bytes."""
        bytecode_path = work_dir / "target" / f"{circuit_name}.json"
        witness_path = work_dir / "target" / f"{circuit_name}.gz"

        with tempfile.TemporaryDirectory() as tmp:
            proof_path = Path(tmp) / "proof"
            result = subprocess.run(
                [
                    "bb", "prove",
                    "-b", str(bytecode_path),
                    "-w", str(witness_path),
                    "-o", str(proof_path),
                ],
                capture_output=True,
                text=True,
                timeout=300,
            )
            if result.returncode != 0:
                raise RuntimeError(
                    f"bb prove failed for {circuit_name}:\n"
                    f"stdout: {result.stdout[-2000:]}\n"
                    f"stderr: {result.stderr[-2000:]}"
                )
            return proof_path.read_bytes()

    def _parse_proof(self, raw: bytes, circuit_name: str) -> ProofResult:
        """Parse binary proof: [PI_0(32B)]...[PI_n(32B)][proof_body(2144B)]."""
        pi_count = PI_COUNTS[circuit_name]
        expected_size = pi_count * 32 + PROOF_BODY_SIZE
        if len(raw) != expected_size:
            raise RuntimeError(
                f"Unexpected proof size for {circuit_name}: {len(raw)} "
                f"(expected {expected_size} = {pi_count}*32 + {PROOF_BODY_SIZE})"
            )

        public_inputs = []
        for i in range(pi_count):
            pi_bytes = raw[i * 32 : (i + 1) * 32]
            public_inputs.append(pi_bytes)

        proof_body = raw[pi_count * 32 :]
        return ProofResult(proof=proof_body, public_inputs=public_inputs)

    def _generate_proof(self, circuit_name: str, toml_content: str) -> ProofResult:
        """Generate a proof for the given circuit with the given Prover.toml content."""
        work_dir = self.circuits_dir / circuit_name
        if not work_dir.exists():
            raise RuntimeError(f"Circuit directory not found: {work_dir}")

        # Save original Prover.toml and restore after
        original_prover = work_dir / "Prover.toml"
        backup = None
        if original_prover.exists():
            backup = original_prover.read_text()

        try:
            self._write_prover_toml(circuit_name, toml_content, work_dir)
            self._nargo_execute(circuit_name, work_dir)
            raw_proof = self._bb_prove(circuit_name, work_dir)
            return self._parse_proof(raw_proof, circuit_name)
        finally:
            # Restore original Prover.toml
            if backup is not None:
                original_prover.write_text(backup)
            elif original_prover.exists():
                original_prover.unlink()

    # ------------------------------------------------------------------
    # Deposit
    # ------------------------------------------------------------------

    def generate_deposit_proof(
        self,
        owner: int,
        nonce: int,
        amount: int,
        asset: int,
        protocol: int,
    ) -> ProofResult:
        """Generate a real deposit proof.

        Returns ProofResult with proof bytes and 4 public inputs:
            [commitment, amount, asset, protocol]
        """
        commitment = compute_commitment(owner, asset, amount, 0, 0, protocol, nonce)

        toml = (
            f'owner = "{_to_hex(owner)}"\n'
            f'nonce = "{_to_hex(nonce)}"\n'
            f'commitment = "{_to_hex(commitment)}"\n'
            f'amount = "{_to_hex(amount)}"\n'
            f'asset = "{_to_hex(asset)}"\n'
            f'protocol = "{_to_hex(protocol)}"\n'
        )

        result = self._generate_proof("deposit", toml)

        # Return computed values for caller convenience
        result.commitment_int = commitment
        return result

    # ------------------------------------------------------------------
    # Borrow
    # ------------------------------------------------------------------

    def generate_borrow_proof(
        self,
        secret_key: int,
        asset: int,
        amount: int,
        debt: int,
        debt_asset: int,
        protocol: int,
        nonce: int,
        new_nonce: int,
        borrow_amount: int,
        relayer_fee: int,
        max_relayer_fee: int,
        oracle_price_collateral: int,
        oracle_price_debt: int,
        liquidation_threshold: int,
        recipient: int,
        merkle_index: int,
        merkle_path: list[int],
        merkle_root: int,
    ) -> ProofResult:
        """Generate a real borrow proof.

        Returns ProofResult with proof bytes and 11 public inputs.
        """
        owner = compute_owner(secret_key)
        old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce)
        nullifier = compute_nullifier(secret_key, old_commitment, ACTION_BORROW)

        new_amount = amount - relayer_fee
        new_debt = debt + borrow_amount
        new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce)

        path_hex = [_to_hex(s) for s in merkle_path]
        toml_lines = [
            f'secret_key = "{_to_hex(secret_key)}"',
            f'asset = "{_to_hex(asset)}"',
            f'amount = "{_to_hex(amount)}"',
            f'debt = "{_to_hex(debt)}"',
            f'debt_asset = "{_to_hex(debt_asset)}"',
            f'protocol = "{_to_hex(protocol)}"',
            f'nonce = "{_to_hex(nonce)}"',
            f"merkle_path = {_format_array(path_hex)}",
            f'merkle_index = "{_to_hex(merkle_index)}"',
            f'new_nonce = "{_to_hex(new_nonce)}"',
            f'merkle_root = "{_to_hex(merkle_root)}"',
            f'nullifier = "{_to_hex(nullifier)}"',
            f'new_commitment = "{_to_hex(new_commitment)}"',
            f'borrow_amount = "{_to_hex(borrow_amount)}"',
            f'recipient = "{_to_hex(recipient)}"',
            f'protocol_id = "{_to_hex(protocol)}"',
            f'oracle_price_collateral = "{_to_hex(oracle_price_collateral)}"',
            f'oracle_price_debt = "{_to_hex(oracle_price_debt)}"',
            f'liquidation_threshold = "{_to_hex(liquidation_threshold)}"',
            f'relayer_fee = "{_to_hex(relayer_fee)}"',
            f'max_relayer_fee = "{_to_hex(max_relayer_fee)}"',
        ]
        toml = "\n".join(toml_lines) + "\n"

        result = self._generate_proof("borrow", toml)
        result.nullifier_int = nullifier
        result.new_commitment_int = new_commitment
        return result

    # ------------------------------------------------------------------
    # Repay
    # ------------------------------------------------------------------

    def generate_repay_proof(
        self,
        secret_key: int,
        asset: int,
        amount: int,
        debt: int,
        debt_asset: int,
        protocol: int,
        nonce: int,
        new_nonce: int,
        repay_amount: int,
        relayer_fee: int,
        max_relayer_fee: int,
        merkle_index: int,
        merkle_path: list[int],
        merkle_root: int,
    ) -> ProofResult:
        """Generate a real repay proof.

        Returns ProofResult with proof bytes and 7 public inputs.
        """
        owner = compute_owner(secret_key)
        old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce)
        nullifier = compute_nullifier(secret_key, old_commitment, ACTION_REPAY)

        new_amount = amount - relayer_fee
        new_debt = debt - repay_amount
        new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce)

        path_hex = [_to_hex(s) for s in merkle_path]
        toml_lines = [
            f'secret_key = "{_to_hex(secret_key)}"',
            f'asset = "{_to_hex(asset)}"',
            f'amount = "{_to_hex(amount)}"',
            f'debt = "{_to_hex(debt)}"',
            f'debt_asset = "{_to_hex(debt_asset)}"',
            f'protocol = "{_to_hex(protocol)}"',
            f'nonce = "{_to_hex(nonce)}"',
            f"merkle_path = {_format_array(path_hex)}",
            f'merkle_index = "{_to_hex(merkle_index)}"',
            f'new_nonce = "{_to_hex(new_nonce)}"',
            f'merkle_root = "{_to_hex(merkle_root)}"',
            f'nullifier = "{_to_hex(nullifier)}"',
            f'new_commitment = "{_to_hex(new_commitment)}"',
            f'protocol_id = "{_to_hex(protocol)}"',
            f'repay_amount = "{_to_hex(repay_amount)}"',
            f'relayer_fee = "{_to_hex(relayer_fee)}"',
            f'max_relayer_fee = "{_to_hex(max_relayer_fee)}"',
        ]
        toml = "\n".join(toml_lines) + "\n"

        result = self._generate_proof("repay", toml)
        result.nullifier_int = nullifier
        result.new_commitment_int = new_commitment
        return result

    # ------------------------------------------------------------------
    # Withdraw
    # ------------------------------------------------------------------

    def generate_withdraw_proof(
        self,
        secret_key: int,
        asset: int,
        amount: int,
        debt: int,
        debt_asset: int,
        protocol: int,
        nonce: int,
        new_nonce: int,
        withdraw_amount: int,
        relayer_fee: int,
        max_relayer_fee: int,
        oracle_price_collateral: int,
        oracle_price_debt: int,
        liquidation_threshold: int,
        recipient: int,
        is_full_withdrawal: int,
        merkle_index: int,
        merkle_path: list[int],
        merkle_root: int,
    ) -> ProofResult:
        """Generate a real withdraw proof.

        Returns ProofResult with proof bytes and 12 public inputs.
        """
        owner = compute_owner(secret_key)
        old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce)
        nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW)

        new_amount = amount - withdraw_amount - relayer_fee
        if is_full_withdrawal:
            new_commitment_val = 0
        else:
            new_commitment_val = compute_commitment(
                owner, asset, new_amount, debt, debt_asset, protocol, new_nonce
            )

        path_hex = [_to_hex(s) for s in merkle_path]
        toml_lines = [
            f'secret_key = "{_to_hex(secret_key)}"',
            f'asset = "{_to_hex(asset)}"',
            f'amount = "{_to_hex(amount)}"',
            f'debt = "{_to_hex(debt)}"',
            f'debt_asset = "{_to_hex(debt_asset)}"',
            f'protocol = "{_to_hex(protocol)}"',
            f'nonce = "{_to_hex(nonce)}"',
            f"merkle_path = {_format_array(path_hex)}",
            f'merkle_index = "{_to_hex(merkle_index)}"',
            f'new_nonce = "{_to_hex(new_nonce)}"',
            f'merkle_root = "{_to_hex(merkle_root)}"',
            f'nullifier = "{_to_hex(nullifier)}"',
            f'new_commitment = "{_to_hex(new_commitment_val)}"',
            f'withdraw_amount = "{_to_hex(withdraw_amount)}"',
            f'recipient = "{_to_hex(recipient)}"',
            f'protocol_id = "{_to_hex(protocol)}"',
            f'oracle_price_collateral = "{_to_hex(oracle_price_collateral)}"',
            f'oracle_price_debt = "{_to_hex(oracle_price_debt)}"',
            f'liquidation_threshold = "{_to_hex(liquidation_threshold)}"',
            f'relayer_fee = "{_to_hex(relayer_fee)}"',
            f'max_relayer_fee = "{_to_hex(max_relayer_fee)}"',
            f'is_full_withdrawal = "{_to_hex(is_full_withdrawal)}"',
        ]
        toml = "\n".join(toml_lines) + "\n"

        result = self._generate_proof("withdraw", toml)
        result.nullifier_int = nullifier
        result.new_commitment_int = new_commitment_val
        return result

    # ------------------------------------------------------------------
    # Liquidate
    # ------------------------------------------------------------------

    def generate_liquidate_proof(
        self,
        owner: int,
        asset: int,
        amount: int,
        debt: int,
        debt_asset: int,
        protocol: int,
        nonce: int,
        new_nonce: int,
        liquidation_key: int,
        seized: int,
        debt_to_cover: int,
        liquidator_address: int,
        oracle_price_collateral: int,
        oracle_price_debt: int,
        liquidation_threshold: int,
        liquidation_bonus: int,
        close_factor: int,
        merkle_index: int,
        merkle_path: list[int],
        merkle_root: int,
    ) -> ProofResult:
        """Generate a real liquidate proof.

        Returns ProofResult with proof bytes and 12 public inputs.
        """
        old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce)
        nullifier = compute_nullifier(liquidation_key, old_commitment, ACTION_LIQUIDATE)

        new_amount = amount - seized
        new_debt = debt - debt_to_cover
        new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce)

        path_hex = [_to_hex(s) for s in merkle_path]
        toml_lines = [
            f'owner = "{_to_hex(owner)}"',
            f'asset = "{_to_hex(asset)}"',
            f'amount = "{_to_hex(amount)}"',
            f'debt = "{_to_hex(debt)}"',
            f'debt_asset = "{_to_hex(debt_asset)}"',
            f'protocol = "{_to_hex(protocol)}"',
            f'nonce = "{_to_hex(nonce)}"',
            f"merkle_path = {_format_array(path_hex)}",
            f'merkle_index = "{_to_hex(merkle_index)}"',
            f'liquidation_key = "{_to_hex(liquidation_key)}"',
            f'seized = "{_to_hex(seized)}"',
            f'new_nonce = "{_to_hex(new_nonce)}"',
            f'merkle_root = "{_to_hex(merkle_root)}"',
            f'nullifier = "{_to_hex(nullifier)}"',
            f'new_commitment = "{_to_hex(new_commitment)}"',
            f'liquidation_amount = "{_to_hex(seized)}"',
            f'debt_to_cover = "{_to_hex(debt_to_cover)}"',
            f'protocol_id = "{_to_hex(protocol)}"',
            f'liquidator_address = "{_to_hex(liquidator_address)}"',
            f'oracle_price_collateral = "{_to_hex(oracle_price_collateral)}"',
            f'oracle_price_debt = "{_to_hex(oracle_price_debt)}"',
            f'liquidation_threshold = "{_to_hex(liquidation_threshold)}"',
            f'liquidation_bonus = "{_to_hex(liquidation_bonus)}"',
            f'close_factor = "{_to_hex(close_factor)}"',
        ]
        toml = "\n".join(toml_lines) + "\n"

        result = self._generate_proof("liquidate", toml)
        result.nullifier_int = nullifier
        result.new_commitment_int = new_commitment
        return result
