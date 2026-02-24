"""ZK proof generator stub for liquidation proofs.

Real nargo/WASM integration will be implemented in a later phase.
For now, returns placeholder proof bytes.
"""

import structlog

logger = structlog.get_logger()

# Placeholder proof length matching expected Noir proof size
PLACEHOLDER_PROOF_LENGTH = 128


class LiquidationProver:
    """Generates ZK proofs for liquidation transactions (stub implementation)."""

    def __init__(self, liquidation_key: bytes = b"") -> None:
        """Initialize the prover.

        Args:
            liquidation_key: The derived circuit key (31 bytes, BN254 field element).
                             Used as a private input to the liquidation circuit.
        """
        self.liquidation_key = liquidation_key

    def generate_proof(
        self,
        *,
        commitment: str,
        leaf_index: int,
        siblings: list[str],
        path_indices: list[int],
        collateral_amount: int,
        debt_amount: int,
        liq_amount: int,
        debt_to_cover: int,
        protocol_id: int,
        liquidator_address: str,
        price_c: int,
        price_d: int,
        lt: int,
        bonus: int,
        close_factor: int,
    ) -> tuple[bytes, list[bytes]]:
        """Generate a liquidation proof.

        Returns:
            (proof_bytes, public_inputs) — placeholder values for now.
        """
        logger.warning(
            "using_placeholder_proof",
            commitment=commitment,
            has_liquidation_key=len(self.liquidation_key) > 0,
        )

        # Placeholder proof
        proof = b"\x00" * PLACEHOLDER_PROOF_LENGTH

        # 12 public inputs for liquidation circuit
        public_inputs = [b"\x00" * 32] * 12

        return proof, public_inputs
