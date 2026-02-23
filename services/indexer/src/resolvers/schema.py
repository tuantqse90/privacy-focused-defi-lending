"""Strawberry GraphQL schema for the indexer service."""

from typing import Optional

import strawberry
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.merkle.tree import IncrementalMerkleTree
from src.models.nullifier import Nullifier
from src.models.protocol_event import ProtocolEvent


@strawberry.type
class MerkleTreeInfo:
    root: str
    next_leaf_index: int
    depth: int


@strawberry.type
class MerklePathInfo:
    siblings: list[str]
    path_indices: list[int]
    root: str


@strawberry.type
class NoteEvent:
    event_type: str
    commitment: Optional[str]
    nullifier: Optional[str]
    block_number: int
    tx_hash: str
    log_index: int
    protocol_id: Optional[int]


def create_schema(
    tree: IncrementalMerkleTree,
    session_factory: async_sessionmaker[AsyncSession],
) -> strawberry.Schema:
    """Create a Strawberry GraphQL schema with the given tree and session factory."""

    @strawberry.type
    class Query:
        @strawberry.field
        def merkle_tree(self) -> MerkleTreeInfo:
            return MerkleTreeInfo(
                root="0x" + tree.current_root.hex(),
                next_leaf_index=tree.next_leaf_index,
                depth=20,
            )

        @strawberry.field
        def merkle_path(self, leaf_index: int) -> MerklePathInfo:
            siblings, path_indices = tree.get_merkle_path(leaf_index)
            return MerklePathInfo(
                siblings=["0x" + s.hex() for s in siblings],
                path_indices=path_indices,
                root="0x" + tree.current_root.hex(),
            )

        @strawberry.field
        async def is_nullified(self, nullifier: str) -> bool:
            async with session_factory() as session:
                result = await session.execute(
                    select(Nullifier).where(
                        Nullifier.nullifier_hash == nullifier
                    )
                )
                return result.scalar_one_or_none() is not None

        @strawberry.field
        async def events(
            self,
            since_block: int = 0,
            limit: int = 100,
        ) -> list[NoteEvent]:
            async with session_factory() as session:
                result = await session.execute(
                    select(ProtocolEvent)
                    .where(ProtocolEvent.block_number >= since_block)
                    .order_by(
                        ProtocolEvent.block_number,
                        ProtocolEvent.log_index,
                    )
                    .limit(min(limit, 1000))
                )
                rows = result.scalars().all()
                return [
                    NoteEvent(
                        event_type=r.event_type,
                        commitment=r.commitment,
                        nullifier=r.nullifier,
                        block_number=r.block_number,
                        tx_hash=r.tx_hash,
                        log_index=r.log_index,
                        protocol_id=r.protocol_id,
                    )
                    for r in rows
                ]

        @strawberry.field
        async def roots(self, count: int = 10) -> list[str]:
            from src.models.merkle_root import MerkleRoot

            async with session_factory() as session:
                result = await session.execute(
                    select(MerkleRoot)
                    .order_by(desc(MerkleRoot.id))
                    .limit(min(count, 100))
                )
                rows = result.scalars().all()
                return [r.root_hash for r in rows]

    return strawberry.Schema(query=Query)
