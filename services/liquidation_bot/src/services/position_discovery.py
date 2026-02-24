"""Position discovery -- polls indexer for encrypted notes, decrypts, feeds monitor."""

import structlog

from src.crypto.ecies import ECIESDecryptor
from src.models import PositionData
from src.monitor import PositionMonitor
from src.services.indexer_client import IndexerClient

logger = structlog.get_logger()


class PositionDiscoveryService:
    """Polls the indexer for encrypted notes, decrypts them, and adds positions
    to the monitor."""

    def __init__(
        self,
        decryptor: ECIESDecryptor,
        indexer_client: IndexerClient,
        monitor: PositionMonitor,
    ) -> None:
        self.decryptor = decryptor
        self.indexer_client = indexer_client
        self.monitor = monitor
        self._last_block = 0
        self._known_commitments: set[str] = set()

    async def discover(self) -> int:
        """Poll for new encrypted notes and add discovered positions to the monitor.

        Returns:
            Number of new positions discovered.
        """
        try:
            notes = await self.indexer_client.get_encrypted_notes(
                since_block=self._last_block,
                only_active=True,
                limit=100,
            )
        except Exception:
            logger.exception("discovery_poll_failed")
            return 0

        discovered = 0
        for note in notes:
            commitment = note["commitment"]
            if commitment in self._known_commitments:
                continue

            try:
                encrypted_data = bytes.fromhex(
                    note["encryptedData"].removeprefix("0x")
                )
                position_data = self.decryptor.decrypt_position(encrypted_data)

                position = PositionData(
                    commitment=commitment,
                    leaf_index=position_data.get("leafIndex", 0),
                    collateral_amount=int(position_data["amount"]),
                    debt_amount=int(position_data.get("debt", 0)),
                    collateral_asset=position_data["asset"],
                    debt_asset=position_data.get(
                        "debtAsset", "0x" + "00" * 20
                    ),
                    protocol_id=int(position_data["protocol"]),
                )

                self.monitor.add_position(position)
                self._known_commitments.add(commitment)
                discovered += 1

                logger.info(
                    "position_discovered",
                    commitment=commitment[:16] + "...",
                    protocol_id=position.protocol_id,
                )
            except Exception:
                logger.exception(
                    "position_decrypt_failed",
                    commitment=commitment[:16] + "...",
                )

            # Track highest block we've seen
            block = note.get("blockNumber", 0)
            if block > self._last_block:
                self._last_block = block

        return discovered

    async def prune_nullified(self) -> int:
        """Remove positions whose notes have been nullified.

        Returns:
            Number of positions pruned.
        """
        pruned = 0
        commitments_to_remove = []

        for commitment in list(self._known_commitments):
            try:
                is_null = await self.indexer_client.is_nullified(commitment)
                if is_null:
                    commitments_to_remove.append(commitment)
            except Exception:
                continue

        for commitment in commitments_to_remove:
            self.monitor.remove_position(commitment)
            self._known_commitments.discard(commitment)
            pruned += 1

        if pruned > 0:
            logger.info("positions_pruned", count=pruned)

        return pruned
