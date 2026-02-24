"""Indexer service — orchestrates event polling, DB writes, and Merkle tree updates."""

import asyncio

import structlog
from sqlalchemy import select
from web3 import Web3
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.merkle.tree import IncrementalMerkleTree
from src.models.encrypted_note import EncryptedNote
from src.models.merkle_leaf import MerkleLeaf
from src.models.merkle_root import MerkleRoot
from src.models.nullifier import Nullifier
from src.models.protocol_event import ProtocolEvent
from src.models.sync_state import SyncState
from src.models.view_key_registration import ViewKeyRegistration
from src.models.view_key_delegation import ViewKeyDelegation
from src.services.event_listener import EventListener

logger = structlog.get_logger()


class IndexerService:
    """Orchestrates indexing: poll events -> update DB + Merkle tree -> advance sync state."""

    def __init__(
        self,
        event_listener: EventListener,
        session_factory: async_sessionmaker[AsyncSession],
        batch_size: int = 1000,
    ) -> None:
        self.event_listener = event_listener
        self.session_factory = session_factory
        self.batch_size = batch_size
        self.tree = IncrementalMerkleTree()

    async def rebuild_tree_from_db(self) -> None:
        """Rebuild the Merkle tree from stored leaves on startup."""
        async with self.session_factory() as session:
            result = await session.execute(
                select(MerkleLeaf).order_by(MerkleLeaf.leaf_index)
            )
            leaves = result.scalars().all()

        self.tree = IncrementalMerkleTree()
        for leaf in leaves:
            commitment_bytes = bytes.fromhex(leaf.commitment.removeprefix("0x"))
            self.tree.insert_leaf(commitment_bytes)

        logger.info(
            "merkle_tree_rebuilt",
            leaf_count=self.tree.next_leaf_index,
            root="0x" + self.tree.current_root.hex(),
        )

    async def get_last_processed_block(self) -> int:
        """Get the last processed block from the sync state table."""
        async with self.session_factory() as session:
            result = await session.execute(select(SyncState).where(SyncState.id == 1))
            state = result.scalar_one_or_none()
            return state.last_processed_block if state else 0

    async def update_sync_state(self, block_number: int) -> None:
        """Update the last processed block in the sync state table."""
        async with self.session_factory() as session:
            result = await session.execute(select(SyncState).where(SyncState.id == 1))
            state = result.scalar_one_or_none()
            if state is None:
                state = SyncState(id=1, last_processed_block=block_number)
                session.add(state)
            else:
                state.last_processed_block = block_number
            await session.commit()

    async def process_block_range(self, from_block: int, to_block: int) -> int:
        """Process events in a block range. Returns number of events processed."""
        leaf_events = self.event_listener.fetch_leaf_events(from_block, to_block)
        nullifier_events = self.event_listener.fetch_nullifier_events(from_block, to_block)
        protocol_events = self.event_listener.fetch_protocol_events(from_block, to_block)
        encrypted_note_events = self.event_listener.fetch_encrypted_note_events(from_block, to_block)

        async with self.session_factory() as session:
            # Process leaf insertions (order matters for Merkle tree)
            for event in leaf_events:
                commitment_bytes = bytes.fromhex(event["commitment"].removeprefix("0x"))
                self.tree.insert_leaf(commitment_bytes)

                session.add(MerkleLeaf(
                    leaf_index=event["index"],
                    commitment=event["commitment"],
                    block_number=event["block_number"],
                    tx_hash=event["tx_hash"],
                ))

                session.add(MerkleRoot(
                    root_hash="0x" + self.tree.current_root.hex(),
                    leaf_count=self.tree.next_leaf_index,
                    block_number=event["block_number"],
                ))

            # Process nullifier marks
            for event in nullifier_events:
                session.add(Nullifier(
                    nullifier_hash=event["nullifier"],
                    block_number=event["block_number"],
                    tx_hash=event["tx_hash"],
                ))

            # Process protocol events
            for event in protocol_events:
                session.add(ProtocolEvent(
                    event_type=event["event_type"],
                    commitment=event.get("commitment"),
                    nullifier=event.get("nullifier"),
                    block_number=event["block_number"],
                    tx_hash=event["tx_hash"],
                    log_index=event["log_index"],
                    protocol_id=event.get("protocol_id"),
                ))

            # Process encrypted note data events (full on-chain blobs)
            for event in encrypted_note_events:
                data_hash = "0x" + Web3.keccak(event["encrypted_data"]).hex()
                session.add(EncryptedNote(
                    commitment=event["commitment"],
                    encrypted_data=event["encrypted_data"],
                    data_hash=data_hash,
                    storage_mode="onchain",
                    block_number=event["block_number"],
                    tx_hash=event["tx_hash"],
                ))

            # Process encrypted note hash events (hash-only / off-chain mode)
            encrypted_hash_events = self.event_listener.fetch_encrypted_note_hash_events(from_block, to_block)
            for event in encrypted_hash_events:
                session.add(EncryptedNote(
                    commitment=event["commitment"],
                    encrypted_data=None,
                    data_hash=event["data_hash"],
                    storage_mode="offchain",
                    block_number=event["block_number"],
                    tx_hash=event["tx_hash"],
                ))

            # Process view key registration events
            vk_registered = self.event_listener.fetch_view_key_registered_events(from_block, to_block)
            for event in vk_registered:
                session.add(ViewKeyRegistration(
                    depositor=event["depositor"],
                    view_key_public_key=event["view_key_public_key"],
                    key_type=event["key_type"],
                    key_index=event["key_index"],
                    block_number=event["block_number"],
                    tx_hash=event["tx_hash"],
                ))

            # Process view key revocation events
            vk_revoked = self.event_listener.fetch_view_key_revoked_events(from_block, to_block)
            for event in vk_revoked:
                # Mark existing registration as inactive
                result = await session.execute(
                    select(ViewKeyRegistration).where(
                        ViewKeyRegistration.depositor == event["depositor"],
                        ViewKeyRegistration.key_index == event["key_index"],
                    )
                )
                reg = result.scalar_one_or_none()
                if reg:
                    reg.active = False

            # Process view key delegation events
            vk_delegated = self.event_listener.fetch_view_key_delegated_events(from_block, to_block)
            for event in vk_delegated:
                session.add(ViewKeyDelegation(
                    depositor=event["depositor"],
                    auditor=event["auditor"],
                    view_key_public_key=event["view_key_public_key"],
                    delegation_index=event["delegation_index"],
                    block_number=event["block_number"],
                    tx_hash=event["tx_hash"],
                ))

            await session.commit()

        total = (
            len(leaf_events) + len(nullifier_events) + len(protocol_events)
            + len(encrypted_note_events) + len(encrypted_hash_events)
            + len(vk_registered) + len(vk_revoked) + len(vk_delegated)
        )
        if total > 0:
            logger.info(
                "block_range_processed",
                from_block=from_block,
                to_block=to_block,
                leaves=len(leaf_events),
                nullifiers=len(nullifier_events),
                protocol_events=len(protocol_events),
                encrypted_notes=len(encrypted_note_events),
                encrypted_note_hashes=len(encrypted_hash_events),
                view_key_registrations=len(vk_registered),
                view_key_revocations=len(vk_revoked),
                view_key_delegations=len(vk_delegated),
            )
        return total

    async def sync_once(self) -> int:
        """Run one sync cycle: fetch latest block, process new events."""
        last_processed = await self.get_last_processed_block()
        latest_block = self.event_listener.get_latest_block()

        if latest_block <= last_processed:
            return 0

        from_block = last_processed + 1
        total_processed = 0

        # Process in batches
        while from_block <= latest_block:
            to_block = min(from_block + self.batch_size - 1, latest_block)
            count = await self.process_block_range(from_block, to_block)
            total_processed += count
            from_block = to_block + 1

        await self.update_sync_state(latest_block)
        return total_processed

    async def run_loop(self, poll_interval: float = 2.0) -> None:
        """Run the indexer loop continuously."""
        logger.info("indexer_loop_started", poll_interval=poll_interval)
        await self.rebuild_tree_from_db()

        while True:
            try:
                await self.sync_once()
            except Exception:
                logger.exception("indexer_sync_error")
            await asyncio.sleep(poll_interval)
