"""Liquidation service — orchestrates scanning, proving, and submitting liquidations."""

import asyncio

import httpx
import structlog

from src.models import PositionData
from src.monitor import PositionMonitor
from src.prover import LiquidationProver
from src.services.indexer_client import IndexerClient
from src.services.price_service import PriceService

logger = structlog.get_logger()


class LiquidationService:
    """Orchestrates the liquidation pipeline: scan -> prove -> submit to relayer."""

    def __init__(
        self,
        monitor: PositionMonitor,
        prover: LiquidationProver,
        indexer_client: IndexerClient,
        price_service: PriceService,
        relayer_url: str,
        max_concurrent: int = 3,
        discovery_service=None,  # Optional PositionDiscoveryService
    ) -> None:
        self.monitor = monitor
        self.prover = prover
        self.indexer_client = indexer_client
        self.price_service = price_service
        self.relayer_url = relayer_url.rstrip("/")
        self.max_concurrent = max_concurrent
        self.pending_count = 0
        self.last_poll_block = 0
        self.discovery_service = discovery_service

    async def scan_and_liquidate(self) -> int:
        """Scan all positions and submit liquidations for unhealthy ones."""
        liquidatable = self.monitor.scan_all()

        if not liquidatable:
            return 0

        logger.info("liquidatable_positions_found", count=len(liquidatable))

        submitted = 0
        for status in liquidatable:
            if self.pending_count >= self.max_concurrent:
                logger.info("max_concurrent_reached", pending=self.pending_count)
                break

            try:
                position = self.monitor.positions.get(status.commitment)
                if position is None:
                    continue

                await self._execute_liquidation(position)
                submitted += 1
            except Exception:
                logger.exception(
                    "liquidation_failed", commitment=status.commitment
                )

        return submitted

    async def _execute_liquidation(self, position: PositionData) -> None:
        """Generate proof and submit liquidation to the relayer."""
        # Get Merkle path from indexer
        path_data = await self.indexer_client.get_merkle_path(position.leaf_index)

        # Get price data
        price_c = self.price_service.get_oracle_price(
            position.protocol_id, position.collateral_asset
        )
        price_d = self.price_service.get_oracle_price(
            position.protocol_id, position.debt_asset
        )
        lt = self.price_service.get_liquidation_threshold(
            position.protocol_id, position.collateral_asset
        )
        bonus = self.price_service.get_liquidation_bonus(
            position.protocol_id, position.collateral_asset
        )
        close_factor = self.price_service.get_close_factor(position.protocol_id)

        # Calculate liquidation amounts
        debt_to_cover = position.debt_amount * close_factor // 10_000
        liq_amount = debt_to_cover * price_d * (10_000 + bonus) // (price_c * 10_000)

        # Generate proof (stub)
        proof, public_inputs = self.prover.generate_proof(
            commitment=position.commitment,
            leaf_index=position.leaf_index,
            siblings=path_data["siblings"],
            path_indices=path_data["pathIndices"],
            collateral_amount=position.collateral_amount,
            debt_amount=position.debt_amount,
            liq_amount=liq_amount,
            debt_to_cover=debt_to_cover,
            protocol_id=position.protocol_id,
            liquidator_address="0x" + "00" * 20,  # Bot address placeholder
            price_c=price_c,
            price_d=price_d,
            lt=lt,
            bonus=bonus,
            close_factor=close_factor,
        )

        # Submit to relayer
        self.pending_count += 1
        try:
            await self._submit_to_relayer(proof, public_inputs)
        finally:
            self.pending_count -= 1

    async def _submit_to_relayer(
        self, proof: bytes, public_inputs: list[bytes]
    ) -> dict:
        """Submit a liquidation transaction to the relayer service."""
        payload = {
            "operation_type": "liquidate",
            "proof": "0x" + proof.hex(),
            "public_inputs": ["0x" + pi.hex() for pi in public_inputs],
            "relayer_fee": "0",
        }

        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{self.relayer_url}/relay", json=payload
            )
            response.raise_for_status()
            result = response.json()

        logger.info("liquidation_submitted", tx_hash=result.get("tx_hash"))
        return result

    async def run_loop(self, poll_interval: float = 5.0) -> None:
        """Run the liquidation monitoring loop."""
        logger.info("liquidation_loop_started", poll_interval=poll_interval)
        while True:
            try:
                # Update last known block
                tree_info = await self.indexer_client.get_merkle_tree()
                self.last_poll_block = tree_info.get("nextLeafIndex", 0)

                # Auto-discover positions from encrypted notes
                if self.discovery_service is not None:
                    await self.discovery_service.discover()
                    await self.discovery_service.prune_nullified()

                await self.scan_and_liquidate()
            except Exception:
                logger.exception("liquidation_loop_error")
            await asyncio.sleep(poll_interval)
