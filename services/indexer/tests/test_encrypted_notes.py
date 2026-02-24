"""Tests for encrypted note storage — model CRUD, event listener, indexer service, and GraphQL.

Uses an in-memory async SQLite database via fixtures from conftest.py.
"""

from unittest.mock import MagicMock, patch

import httpx
import pytest
from fastapi import FastAPI
from sqlalchemy import select
from strawberry.fastapi import GraphQLRouter
from web3 import Web3

from src.merkle.tree import IncrementalMerkleTree
from src.models.encrypted_note import EncryptedNote
from src.resolvers.schema import create_schema
from src.services.event_listener import EventListener
from src.services.indexer_service import IndexerService


def _commitment_bytes(seed: int) -> bytes:
    """Generate a deterministic 32-byte commitment."""
    return Web3.keccak(seed.to_bytes(32, "big"))


def _commitment_hex(seed: int) -> str:
    """Generate a deterministic 0x-prefixed commitment hex string."""
    return "0x" + _commitment_bytes(seed).hex()


def _make_mock_log(
    *,
    args: dict,
    block_number: int = 100,
    tx_hash: bytes = b"\xaa" * 32,
    log_index: int = 0,
) -> MagicMock:
    """Create a mock event log with the expected attributes."""
    log = MagicMock()
    log.args = MagicMock()
    for key, value in args.items():
        setattr(log.args, key, value)
    log.args.get = lambda k, default=None: args.get(k, default)
    log.blockNumber = block_number
    log.transactionHash = tx_hash
    log.logIndex = log_index
    return log


def _make_mock_event_listener(
    latest_block: int = 100,
    leaf_events: list[dict] | None = None,
    nullifier_events: list[dict] | None = None,
    protocol_events: list[dict] | None = None,
    encrypted_note_events: list[dict] | None = None,
) -> MagicMock:
    """Create a mock EventListener with configurable return values."""
    mock_listener = MagicMock()
    mock_listener.get_latest_block.return_value = latest_block
    mock_listener.fetch_leaf_events.return_value = leaf_events or []
    mock_listener.fetch_nullifier_events.return_value = nullifier_events or []
    mock_listener.fetch_protocol_events.return_value = protocol_events or []
    mock_listener.fetch_encrypted_note_events.return_value = encrypted_note_events or []
    return mock_listener


def _build_test_app(tree: IncrementalMerkleTree, session_factory) -> FastAPI:
    """Build a minimal FastAPI app with the GraphQL router for testing."""
    app = FastAPI()
    schema = create_schema(tree=tree, session_factory=session_factory)
    graphql_app = GraphQLRouter(schema)
    app.include_router(graphql_app, prefix="/graphql")
    return app


class TestEncryptedNoteModelCrud:
    async def test_encrypted_note_model_crud(self, db_session):
        """Create, read, and update an EncryptedNote record."""
        commitment = _commitment_hex(42)
        encrypted_data = b"\xde\xad\xbe\xef" * 16

        note = EncryptedNote(
            commitment=commitment,
            encrypted_data=encrypted_data,
            key_version=1,
            block_number=100,
            tx_hash="0x" + "ab" * 32,
            is_nullified=False,
        )
        db_session.add(note)
        await db_session.commit()

        # Read back
        result = await db_session.execute(
            select(EncryptedNote).where(EncryptedNote.commitment == commitment)
        )
        stored = result.scalar_one()

        assert stored.commitment == commitment
        assert stored.encrypted_data == encrypted_data
        assert stored.key_version == 1
        assert stored.block_number == 100
        assert stored.tx_hash == "0x" + "ab" * 32
        assert stored.is_nullified is False
        assert stored.id is not None

        # Update is_nullified
        stored.is_nullified = True
        await db_session.commit()

        result = await db_session.execute(
            select(EncryptedNote).where(EncryptedNote.commitment == commitment)
        )
        updated = result.scalar_one()
        assert updated.is_nullified is True


class TestEventListenerFetchEncryptedNoteEvents:
    @patch("src.services.event_listener.Web3")
    def test_fetch_encrypted_note_events(self, mock_web3_class):
        """Verify EncryptedNoteData events are parsed correctly."""
        mock_w3 = MagicMock()
        mock_web3_class.to_checksum_address = lambda x: x

        commitment_bytes = b"\x01" * 32
        encrypted_data_bytes = b"\xca\xfe\xba\xbe" * 8

        mock_enc_log = _make_mock_log(
            args={
                "commitment": commitment_bytes,
                "encryptedData": encrypted_data_bytes,
            },
            block_number=55,
            tx_hash=b"\xdd" * 32,
            log_index=7,
        )

        mock_vault_contract = MagicMock()
        mock_vault_contract.events.EncryptedNoteData.return_value.get_logs.return_value = [
            mock_enc_log
        ]

        mock_pm_contract = MagicMock()
        mock_w3.eth.contract = MagicMock(
            side_effect=[mock_vault_contract, mock_pm_contract]
        )

        listener = EventListener(
            w3=mock_w3,
            vault_address="0x" + "11" * 20,
            position_manager_address="0x" + "22" * 20,
        )

        events = listener.fetch_encrypted_note_events(from_block=1, to_block=100)

        assert len(events) == 1
        event = events[0]
        assert event["commitment"] == "0x" + commitment_bytes.hex()
        assert event["encrypted_data"] == encrypted_data_bytes
        assert event["block_number"] == 55
        assert event["tx_hash"] == "0x" + (b"\xdd" * 32).hex()
        assert event["log_index"] == 7


class TestIndexerServiceStoresEncryptedNotes:
    async def test_indexer_service_stores_encrypted_notes(self, session_factory):
        """Process block range with encrypted note events and verify DB records."""
        commitment = _commitment_hex(99)
        encrypted_data = b"\xaa\xbb\xcc\xdd" * 4

        encrypted_note_events = [
            {
                "commitment": commitment,
                "encrypted_data": encrypted_data,
                "block_number": 20,
                "tx_hash": "0x" + "ee" * 32,
                "log_index": 0,
            },
        ]

        mock_listener = _make_mock_event_listener(
            latest_block=20,
            encrypted_note_events=encrypted_note_events,
        )

        service = IndexerService(
            event_listener=mock_listener,
            session_factory=session_factory,
            batch_size=1000,
        )

        total = await service.process_block_range(from_block=1, to_block=20)

        # Should have processed 1 encrypted note event
        assert total == 1

        # Verify DB record
        async with session_factory() as session:
            result = await session.execute(
                select(EncryptedNote).where(EncryptedNote.commitment == commitment)
            )
            stored = result.scalar_one()
            assert stored.commitment == commitment
            assert stored.encrypted_data == encrypted_data
            assert stored.block_number == 20
            assert stored.tx_hash == "0x" + "ee" * 32
            assert stored.is_nullified is False
            assert stored.key_version == 1


class TestGraphqlEncryptedNotesQuery:
    async def test_graphql_encrypted_notes_query(self, session_factory, fresh_tree):
        """Query encrypted notes via GraphQL with sinceBlock and limit filters."""
        # Insert encrypted notes at different block numbers
        async with session_factory() as session:
            for i in range(5):
                session.add(EncryptedNote(
                    commitment=_commitment_hex(i),
                    encrypted_data=bytes([i + 1] * 16),
                    key_version=1,
                    block_number=10 + i,
                    tx_hash="0x" + bytes([i + 20] * 32).hex(),
                    is_nullified=False,
                ))
            await session.commit()

        app = _build_test_app(fresh_tree, session_factory)

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            # Query all encrypted notes since block 0
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            encryptedNotes(sinceBlock: 0, limit: 100) {
                                commitment
                                encryptedData
                                keyVersion
                                blockNumber
                                txHash
                                isNullified
                            }
                        }
                    """
                },
            )
            assert response.status_code == 200
            notes = response.json()["data"]["encryptedNotes"]
            assert len(notes) == 5

            # Verify ordering by block_number
            block_numbers = [n["blockNumber"] for n in notes]
            assert block_numbers == sorted(block_numbers)

            # Verify hex-encoded encrypted_data
            for n in notes:
                assert n["encryptedData"].startswith("0x")
                assert n["keyVersion"] == 1
                assert n["isNullified"] is False

            # Query with sinceBlock filter
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            encryptedNotes(sinceBlock: 13, limit: 100) {
                                commitment
                                blockNumber
                            }
                        }
                    """
                },
            )
            assert response.status_code == 200
            notes = response.json()["data"]["encryptedNotes"]
            assert len(notes) == 2  # blocks 13 and 14
            assert all(n["blockNumber"] >= 13 for n in notes)

            # Query with limit
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            encryptedNotes(sinceBlock: 0, limit: 2) {
                                commitment
                            }
                        }
                    """
                },
            )
            assert response.status_code == 200
            notes = response.json()["data"]["encryptedNotes"]
            assert len(notes) == 2


class TestGraphqlEncryptedNoteByCommitment:
    async def test_graphql_encrypted_note_by_commitment(self, session_factory, fresh_tree):
        """Query a single encrypted note by commitment via GraphQL."""
        commitment = _commitment_hex(77)
        encrypted_data = b"\xfe\xed\xfa\xce" * 4

        async with session_factory() as session:
            session.add(EncryptedNote(
                commitment=commitment,
                encrypted_data=encrypted_data,
                key_version=2,
                block_number=50,
                tx_hash="0x" + "bb" * 32,
                is_nullified=False,
            ))
            await session.commit()

        app = _build_test_app(fresh_tree, session_factory)

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            # Query existing commitment
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query EncNote($commitment: String!) {
                            encryptedNote(commitment: $commitment) {
                                commitment
                                encryptedData
                                keyVersion
                                blockNumber
                                txHash
                                isNullified
                            }
                        }
                    """,
                    "variables": {"commitment": commitment},
                },
            )
            assert response.status_code == 200
            note = response.json()["data"]["encryptedNote"]
            assert note is not None
            assert note["commitment"] == commitment
            assert note["encryptedData"] == "0x" + encrypted_data.hex()
            assert note["keyVersion"] == 2
            assert note["blockNumber"] == 50
            assert note["txHash"] == "0x" + "bb" * 32
            assert note["isNullified"] is False

            # Query non-existing commitment
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query EncNote($commitment: String!) {
                            encryptedNote(commitment: $commitment) {
                                commitment
                            }
                        }
                    """,
                    "variables": {"commitment": "0x" + "00" * 32},
                },
            )
            assert response.status_code == 200
            note = response.json()["data"]["encryptedNote"]
            assert note is None


class TestEncryptedNotesOnlyActiveFilter:
    async def test_encrypted_notes_only_active_filter(self, session_factory, fresh_tree):
        """Filter encrypted notes by is_nullified=False when onlyActive is True."""
        # Insert a mix of active and nullified notes
        async with session_factory() as session:
            for i in range(4):
                session.add(EncryptedNote(
                    commitment=_commitment_hex(i + 100),
                    encrypted_data=bytes([i] * 16),
                    key_version=1,
                    block_number=30 + i,
                    tx_hash="0x" + bytes([i + 50] * 32).hex(),
                    is_nullified=(i % 2 == 1),  # indices 1, 3 are nullified
                ))
            await session.commit()

        app = _build_test_app(fresh_tree, session_factory)

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            # Query with onlyActive=True (default) — should return 2 active notes
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            encryptedNotes(sinceBlock: 0, onlyActive: true, limit: 100) {
                                commitment
                                isNullified
                            }
                        }
                    """
                },
            )
            assert response.status_code == 200
            notes = response.json()["data"]["encryptedNotes"]
            assert len(notes) == 2
            assert all(n["isNullified"] is False for n in notes)

            # Query with onlyActive=False — should return all 4 notes
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            encryptedNotes(sinceBlock: 0, onlyActive: false, limit: 100) {
                                commitment
                                isNullified
                            }
                        }
                    """
                },
            )
            assert response.status_code == 200
            notes = response.json()["data"]["encryptedNotes"]
            assert len(notes) == 4
            nullified_count = sum(1 for n in notes if n["isNullified"] is True)
            assert nullified_count == 2
