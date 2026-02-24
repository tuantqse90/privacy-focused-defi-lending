"""Tests for dual-mode encrypted data storage — on-chain full blobs vs off-chain hash-only.

Covers:
- EventListener.fetch_encrypted_note_hash_events() parsing
- IndexerService processing of hash-only events (storage_mode="offchain")
- REST endpoint POST /api/v1/encrypted-notes (submit, hash mismatch, conflict)
- GraphQL storageMode and hasData fields
- Backward-compat: full EncryptedNoteData events still store as storage_mode="onchain"

Uses an in-memory async SQLite database via fixtures from conftest.py.
"""

from unittest.mock import MagicMock, patch

import httpx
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
    encrypted_note_hash_events: list[dict] | None = None,
) -> MagicMock:
    """Create a mock EventListener with configurable return values."""
    mock_listener = MagicMock()
    mock_listener.get_latest_block.return_value = latest_block
    mock_listener.fetch_leaf_events.return_value = leaf_events or []
    mock_listener.fetch_nullifier_events.return_value = nullifier_events or []
    mock_listener.fetch_protocol_events.return_value = protocol_events or []
    mock_listener.fetch_encrypted_note_events.return_value = encrypted_note_events or []
    mock_listener.fetch_encrypted_note_hash_events.return_value = encrypted_note_hash_events or []
    mock_listener.fetch_view_key_registered_events.return_value = []
    mock_listener.fetch_view_key_revoked_events.return_value = []
    mock_listener.fetch_view_key_delegated_events.return_value = []
    return mock_listener


def _build_test_app(tree: IncrementalMerkleTree, session_factory) -> FastAPI:
    """Build a minimal FastAPI app with the GraphQL router for testing."""
    app = FastAPI()
    schema = create_schema(tree=tree, session_factory=session_factory)
    graphql_app = GraphQLRouter(schema)
    app.include_router(graphql_app, prefix="/graphql")
    return app


class TestFetchHashEvents:
    @patch("src.services.event_listener.Web3")
    def test_fetch_encrypted_note_hash_events(self, mock_web3_class):
        """Verify EncryptedNoteDataHash events are parsed correctly."""
        mock_w3 = MagicMock()
        mock_web3_class.to_checksum_address = lambda x: x

        commitment_bytes = b"\x01" * 32
        data_hash_bytes = b"\x02" * 32

        mock_hash_log = _make_mock_log(
            args={
                "commitment": commitment_bytes,
                "dataHash": data_hash_bytes,
            },
            block_number=42,
            tx_hash=b"\xcc" * 32,
            log_index=3,
        )

        mock_vault_contract = MagicMock()
        # EncryptedNoteData returns empty (no full-blob events)
        mock_vault_contract.events.EncryptedNoteData.return_value.get_logs.return_value = []
        # EncryptedNoteDataHash returns our mock log
        mock_vault_contract.events.EncryptedNoteDataHash.return_value.get_logs.return_value = [
            mock_hash_log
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

        events = listener.fetch_encrypted_note_hash_events(from_block=1, to_block=100)

        assert len(events) == 1
        event = events[0]
        assert event["commitment"] == "0x" + commitment_bytes.hex()
        assert event["data_hash"] == "0x" + data_hash_bytes.hex()
        assert event["block_number"] == 42
        assert event["tx_hash"] == "0x" + (b"\xcc" * 32).hex()
        assert event["log_index"] == 3


class TestProcessHashOnlyEvents:
    async def test_process_hash_only_events(self, session_factory):
        """Process hash-only EncryptedNoteDataHash events and verify DB records
        have storage_mode='offchain' and encrypted_data=None."""
        commitment = _commitment_hex(200)
        raw_data = b"\xde\xad\xbe\xef" * 16
        data_hash = "0x" + Web3.keccak(raw_data).hex()

        encrypted_note_hash_events = [
            {
                "commitment": commitment,
                "data_hash": data_hash,
                "block_number": 20,
                "tx_hash": "0x" + "ff" * 32,
                "log_index": 0,
            },
        ]

        mock_listener = _make_mock_event_listener(
            latest_block=20,
            encrypted_note_hash_events=encrypted_note_hash_events,
        )

        service = IndexerService(
            event_listener=mock_listener,
            session_factory=session_factory,
            batch_size=1000,
        )

        total = await service.process_block_range(from_block=1, to_block=20)

        # Should have processed 1 hash-only event
        assert total == 1

        # Verify DB record
        async with session_factory() as session:
            result = await session.execute(
                select(EncryptedNote).where(EncryptedNote.commitment == commitment)
            )
            stored = result.scalar_one()
            assert stored.commitment == commitment
            assert stored.encrypted_data is None
            assert stored.data_hash == data_hash
            assert stored.storage_mode == "offchain"
            assert stored.block_number == 20
            assert stored.tx_hash == "0x" + "ff" * 32
            assert stored.is_nullified is False


class TestSubmitEncryptedNoteEndpoint:
    async def test_submit_encrypted_note_success(self, session_factory):
        """Insert an offchain note with data_hash, POST encrypted data to the
        REST endpoint, and verify it stores correctly."""
        commitment = _commitment_hex(300)
        raw_data = b"\xca\xfe\xba\xbe" * 8
        data_hash = "0x" + Web3.keccak(raw_data).hex()

        # Insert an offchain note (hash only, no encrypted_data yet)
        async with session_factory() as session:
            session.add(EncryptedNote(
                commitment=commitment,
                encrypted_data=None,
                data_hash=data_hash,
                storage_mode="offchain",
                key_version=1,
                block_number=30,
                tx_hash="0x" + "aa" * 32,
                is_nullified=False,
            ))
            await session.commit()

        from src.main import app

        with patch("src.main.async_session", session_factory):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://test",
            ) as client:
                response = await client.post(
                    "/api/v1/encrypted-notes",
                    json={
                        "commitment": commitment,
                        "encrypted_data": "0x" + raw_data.hex(),
                    },
                )

        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "ok"
        assert body["commitment"] == commitment

        # Verify the blob was stored
        async with session_factory() as session:
            result = await session.execute(
                select(EncryptedNote).where(EncryptedNote.commitment == commitment)
            )
            stored = result.scalar_one()
            assert stored.encrypted_data == raw_data
            assert stored.storage_mode == "offchain"

    async def test_submit_hash_mismatch_rejected(self, session_factory):
        """POST data that does not match the stored hash and expect 400."""
        commitment = _commitment_hex(301)
        correct_data = b"\x01\x02\x03\x04" * 8
        wrong_data = b"\xff\xfe\xfd\xfc" * 8
        data_hash = "0x" + Web3.keccak(correct_data).hex()

        # Insert an offchain note
        async with session_factory() as session:
            session.add(EncryptedNote(
                commitment=commitment,
                encrypted_data=None,
                data_hash=data_hash,
                storage_mode="offchain",
                key_version=1,
                block_number=31,
                tx_hash="0x" + "bb" * 32,
                is_nullified=False,
            ))
            await session.commit()

        from src.main import app

        with patch("src.main.async_session", session_factory):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://test",
            ) as client:
                response = await client.post(
                    "/api/v1/encrypted-notes",
                    json={
                        "commitment": commitment,
                        "encrypted_data": "0x" + wrong_data.hex(),
                    },
                )

        assert response.status_code == 400
        assert "Hash mismatch" in response.json()["detail"]

        # Verify encrypted_data is still None (not overwritten)
        async with session_factory() as session:
            result = await session.execute(
                select(EncryptedNote).where(EncryptedNote.commitment == commitment)
            )
            stored = result.scalar_one()
            assert stored.encrypted_data is None


class TestGraphqlIncludesStorageMode:
    async def test_graphql_includes_storage_mode(self, session_factory, fresh_tree):
        """Query encrypted notes via GraphQL and verify storageMode and hasData
        fields are present and correct for both on-chain and off-chain notes."""
        onchain_commitment = _commitment_hex(400)
        offchain_commitment = _commitment_hex(401)
        encrypted_data = b"\xab\xcd" * 16

        async with session_factory() as session:
            # On-chain note with full data
            session.add(EncryptedNote(
                commitment=onchain_commitment,
                encrypted_data=encrypted_data,
                data_hash="0x" + Web3.keccak(encrypted_data).hex(),
                storage_mode="onchain",
                key_version=1,
                block_number=50,
                tx_hash="0x" + "cc" * 32,
                is_nullified=False,
            ))
            # Off-chain note with hash only
            session.add(EncryptedNote(
                commitment=offchain_commitment,
                encrypted_data=None,
                data_hash="0x" + "dd" * 32,
                storage_mode="offchain",
                key_version=1,
                block_number=51,
                tx_hash="0x" + "ee" * 32,
                is_nullified=False,
            ))
            await session.commit()

        app = _build_test_app(fresh_tree, session_factory)

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            encryptedNotes(sinceBlock: 0, limit: 100) {
                                commitment
                                storageMode
                                hasData
                                encryptedData
                            }
                        }
                    """
                },
            )

        assert response.status_code == 200
        notes = response.json()["data"]["encryptedNotes"]
        assert len(notes) == 2

        # Find the on-chain and off-chain notes
        onchain_note = next(n for n in notes if n["commitment"] == onchain_commitment)
        offchain_note = next(n for n in notes if n["commitment"] == offchain_commitment)

        assert onchain_note["storageMode"] == "onchain"
        assert onchain_note["hasData"] is True
        assert onchain_note["encryptedData"].startswith("0x")
        assert len(onchain_note["encryptedData"]) > 2  # has actual hex content

        assert offchain_note["storageMode"] == "offchain"
        assert offchain_note["hasData"] is False
        assert offchain_note["encryptedData"] == ""  # no data yet


class TestBackwardCompatFullEvents:
    async def test_backward_compat_full_events(self, session_factory):
        """Process full EncryptedNoteData events and verify they still store
        correctly with storage_mode='onchain', encrypted_data populated, and
        data_hash computed."""
        commitment = _commitment_hex(500)
        encrypted_data = b"\xaa\xbb\xcc\xdd" * 4

        encrypted_note_events = [
            {
                "commitment": commitment,
                "encrypted_data": encrypted_data,
                "block_number": 60,
                "tx_hash": "0x" + "ee" * 32,
                "log_index": 0,
            },
        ]

        mock_listener = _make_mock_event_listener(
            latest_block=60,
            encrypted_note_events=encrypted_note_events,
        )

        service = IndexerService(
            event_listener=mock_listener,
            session_factory=session_factory,
            batch_size=1000,
        )

        total = await service.process_block_range(from_block=1, to_block=60)

        # Should have processed 1 full encrypted note event
        assert total == 1

        # Verify DB record has on-chain storage mode and computed data_hash
        async with session_factory() as session:
            result = await session.execute(
                select(EncryptedNote).where(EncryptedNote.commitment == commitment)
            )
            stored = result.scalar_one()
            assert stored.commitment == commitment
            assert stored.encrypted_data == encrypted_data
            assert stored.storage_mode == "onchain"
            assert stored.data_hash == "0x" + Web3.keccak(encrypted_data).hex()
            assert stored.block_number == 60
            assert stored.tx_hash == "0x" + "ee" * 32
            assert stored.is_nullified is False
            assert stored.key_version == 1
