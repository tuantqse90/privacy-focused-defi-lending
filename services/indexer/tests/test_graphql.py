"""Tests for the Strawberry GraphQL schema.

Uses httpx AsyncClient with a test FastAPI app to exercise GraphQL queries.
"""

import httpx
from fastapi import FastAPI
from strawberry.fastapi import GraphQLRouter
from web3 import Web3

from src.merkle.tree import IncrementalMerkleTree
from src.models.merkle_root import MerkleRoot
from src.models.nullifier import Nullifier
from src.models.protocol_event import ProtocolEvent
from src.resolvers.schema import create_schema


def _commitment_bytes(seed: int) -> bytes:
    """Generate a deterministic 32-byte commitment."""
    return Web3.keccak(seed.to_bytes(32, "big"))


def _build_test_app(tree: IncrementalMerkleTree, session_factory) -> FastAPI:
    """Build a minimal FastAPI app with the GraphQL router for testing."""
    app = FastAPI()
    schema = create_schema(tree=tree, session_factory=session_factory)
    graphql_app = GraphQLRouter(schema)
    app.include_router(graphql_app, prefix="/graphql")
    return app


class TestMerkleTreeQuery:
    async def test_merkle_tree_query(self, session_factory, fresh_tree):
        """Query merkleTree and verify root, nextLeafIndex, and depth."""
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
                            merkleTree {
                                root
                                nextLeafIndex
                                depth
                            }
                        }
                    """
                },
            )

        assert response.status_code == 200
        data = response.json()["data"]["merkleTree"]

        assert data["root"] == "0x" + fresh_tree.get_root().hex()
        assert data["nextLeafIndex"] == 0
        assert data["depth"] == 20


class TestMerklePathQuery:
    async def test_merkle_path_query(self, session_factory, fresh_tree):
        """Insert a leaf, query merklePath, and verify siblings are returned."""
        commitment = _commitment_bytes(42)
        fresh_tree.insert_leaf(commitment)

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
                            merklePath(leafIndex: 0) {
                                siblings
                                pathIndices
                                root
                            }
                        }
                    """
                },
            )

        assert response.status_code == 200
        data = response.json()["data"]["merklePath"]

        assert len(data["siblings"]) == 20
        assert len(data["pathIndices"]) == 20
        assert data["root"] == "0x" + fresh_tree.get_root().hex()

        # All siblings should be 0x-prefixed hex strings of 66 chars (0x + 64)
        for s in data["siblings"]:
            assert s.startswith("0x")
            assert len(s) == 66


class TestIsNullifiedQuery:
    async def test_is_nullified_query(self, session_factory, fresh_tree):
        """Insert a nullifier in DB, verify query returns true; unknown returns false."""
        known_nullifier = "0x" + "dd" * 32
        unknown_nullifier = "0x" + "ee" * 32

        # Insert nullifier directly into DB
        async with session_factory() as session:
            session.add(Nullifier(
                nullifier_hash=known_nullifier,
                block_number=50,
                tx_hash="0x" + "aa" * 32,
            ))
            await session.commit()

        app = _build_test_app(fresh_tree, session_factory)

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            # Query known nullifier
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query IsNullified($nullifier: String!) {
                            isNullified(nullifier: $nullifier)
                        }
                    """,
                    "variables": {"nullifier": known_nullifier},
                },
            )
            assert response.status_code == 200
            assert response.json()["data"]["isNullified"] is True

            # Query unknown nullifier
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query IsNullified($nullifier: String!) {
                            isNullified(nullifier: $nullifier)
                        }
                    """,
                    "variables": {"nullifier": unknown_nullifier},
                },
            )
            assert response.status_code == 200
            assert response.json()["data"]["isNullified"] is False


class TestEventsQuery:
    async def test_events_query(self, session_factory, fresh_tree):
        """Insert protocol events, query with sinceBlock and limit filters."""
        # Insert events at different block numbers
        async with session_factory() as session:
            for i in range(5):
                session.add(ProtocolEvent(
                    event_type="Deposit" if i % 2 == 0 else "Borrow",
                    commitment="0x" + bytes([i] * 32).hex(),
                    nullifier=None if i % 2 == 0 else "0x" + bytes([i + 10] * 32).hex(),
                    block_number=10 + i,
                    tx_hash="0x" + bytes([i + 20] * 32).hex(),
                    log_index=i,
                    protocol_id=1,
                ))
            await session.commit()

        app = _build_test_app(fresh_tree, session_factory)

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            # Query all events since block 0
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            events(sinceBlock: 0, limit: 100) {
                                eventType
                                commitment
                                nullifier
                                blockNumber
                                txHash
                                logIndex
                                protocolId
                            }
                        }
                    """
                },
            )
            assert response.status_code == 200
            events = response.json()["data"]["events"]
            assert len(events) == 5

            # Verify ordering by block_number
            block_numbers = [e["blockNumber"] for e in events]
            assert block_numbers == sorted(block_numbers)

            # Query with sinceBlock filter
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            events(sinceBlock: 13, limit: 100) {
                                eventType
                                blockNumber
                            }
                        }
                    """
                },
            )
            assert response.status_code == 200
            events = response.json()["data"]["events"]
            assert len(events) == 2  # blocks 13 and 14
            assert all(e["blockNumber"] >= 13 for e in events)

            # Query with limit
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            events(sinceBlock: 0, limit: 2) {
                                eventType
                            }
                        }
                    """
                },
            )
            assert response.status_code == 200
            events = response.json()["data"]["events"]
            assert len(events) == 2


class TestRootsQuery:
    async def test_roots_query(self, session_factory, fresh_tree):
        """Insert Merkle roots, query recent roots with count parameter."""
        # Insert roots
        async with session_factory() as session:
            for i in range(5):
                session.add(MerkleRoot(
                    root_hash="0x" + bytes([i + 1] * 32).hex(),
                    leaf_count=i + 1,
                    block_number=10 + i,
                ))
            await session.commit()

        app = _build_test_app(fresh_tree, session_factory)

        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            # Query recent 3 roots
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            roots(count: 3)
                        }
                    """
                },
            )
            assert response.status_code == 200
            roots = response.json()["data"]["roots"]
            assert len(roots) == 3

            # Roots should be ordered by descending id (most recent first)
            # The last inserted root (id=5) should be first
            assert roots[0] == "0x" + bytes([5] * 32).hex()
            assert roots[1] == "0x" + bytes([4] * 32).hex()
            assert roots[2] == "0x" + bytes([3] * 32).hex()

            # Query all roots
            response = await client.post(
                "/graphql",
                json={
                    "query": """
                        query {
                            roots(count: 100)
                        }
                    """
                },
            )
            assert response.status_code == 200
            all_roots = response.json()["data"]["roots"]
            assert len(all_roots) == 5
