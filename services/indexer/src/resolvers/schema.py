"""Strawberry GraphQL schema for the indexer service."""

from typing import Optional

import strawberry
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.merkle.tree import IncrementalMerkleTree
from src.models.encrypted_note import EncryptedNote
from src.models.nullifier import Nullifier
from src.models.protocol_event import ProtocolEvent
from src.models.view_key_registration import ViewKeyRegistration
from src.models.view_key_delegation import ViewKeyDelegation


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


@strawberry.type
class EncryptedNoteInfo:
    commitment: str
    encrypted_data: str  # hex-encoded
    key_version: int
    block_number: int
    tx_hash: str
    is_nullified: bool
    storage_mode: str
    has_data: bool


@strawberry.type
class ViewKeyRegistrationInfo:
    depositor: str
    view_key_public_key: str
    key_type: int  # 0=FULL, 1=SCOPED
    key_index: int
    active: bool
    block_number: int
    tx_hash: str


@strawberry.type
class ViewKeyDelegationInfo:
    depositor: str
    auditor: str
    view_key_public_key: str
    delegation_index: int
    active: bool
    block_number: int
    tx_hash: str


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

        @strawberry.field
        async def encrypted_notes(
            self,
            since_block: int = 0,
            only_active: bool = True,
            limit: int = 100,
        ) -> list[EncryptedNoteInfo]:
            async with session_factory() as session:
                query = select(EncryptedNote).where(
                    EncryptedNote.block_number >= since_block
                )
                if only_active:
                    query = query.where(EncryptedNote.is_nullified == False)  # noqa: E712
                query = query.order_by(EncryptedNote.block_number).limit(
                    min(limit, 1000)
                )
                result = await session.execute(query)
                rows = result.scalars().all()
                return [
                    EncryptedNoteInfo(
                        commitment=r.commitment,
                        encrypted_data="0x" + r.encrypted_data.hex() if r.encrypted_data else "",
                        key_version=r.key_version,
                        block_number=r.block_number,
                        tx_hash=r.tx_hash,
                        is_nullified=r.is_nullified,
                        storage_mode=r.storage_mode,
                        has_data=r.encrypted_data is not None,
                    )
                    for r in rows
                ]

        @strawberry.field
        async def encrypted_note(
            self,
            commitment: str,
        ) -> Optional[EncryptedNoteInfo]:
            async with session_factory() as session:
                result = await session.execute(
                    select(EncryptedNote).where(
                        EncryptedNote.commitment == commitment
                    )
                )
                r = result.scalar_one_or_none()
                if r is None:
                    return None
                return EncryptedNoteInfo(
                    commitment=r.commitment,
                    encrypted_data="0x" + r.encrypted_data.hex() if r.encrypted_data else "",
                    key_version=r.key_version,
                    block_number=r.block_number,
                    tx_hash=r.tx_hash,
                    is_nullified=r.is_nullified,
                    storage_mode=r.storage_mode,
                    has_data=r.encrypted_data is not None,
                )

        @strawberry.field
        async def view_key_registrations(
            self,
            depositor: Optional[str] = None,
            only_active: bool = True,
            limit: int = 100,
        ) -> list[ViewKeyRegistrationInfo]:
            async with session_factory() as session:
                query = select(ViewKeyRegistration)
                if depositor:
                    query = query.where(ViewKeyRegistration.depositor == depositor)
                if only_active:
                    query = query.where(ViewKeyRegistration.active == True)  # noqa: E712
                query = query.order_by(ViewKeyRegistration.block_number).limit(
                    min(limit, 1000)
                )
                result = await session.execute(query)
                rows = result.scalars().all()
                return [
                    ViewKeyRegistrationInfo(
                        depositor=r.depositor,
                        view_key_public_key=r.view_key_public_key,
                        key_type=r.key_type,
                        key_index=r.key_index,
                        active=r.active,
                        block_number=r.block_number,
                        tx_hash=r.tx_hash,
                    )
                    for r in rows
                ]

        @strawberry.field
        async def view_key_delegations(
            self,
            depositor: Optional[str] = None,
            auditor: Optional[str] = None,
            limit: int = 100,
        ) -> list[ViewKeyDelegationInfo]:
            async with session_factory() as session:
                query = select(ViewKeyDelegation)
                if depositor:
                    query = query.where(ViewKeyDelegation.depositor == depositor)
                if auditor:
                    query = query.where(ViewKeyDelegation.auditor == auditor)
                query = query.order_by(ViewKeyDelegation.block_number).limit(
                    min(limit, 1000)
                )
                result = await session.execute(query)
                rows = result.scalars().all()
                return [
                    ViewKeyDelegationInfo(
                        depositor=r.depositor,
                        auditor=r.auditor,
                        view_key_public_key=r.view_key_public_key,
                        delegation_index=r.delegation_index,
                        active=r.active,
                        block_number=r.block_number,
                        tx_hash=r.tx_hash,
                    )
                    for r in rows
                ]

    return strawberry.Schema(query=Query)
