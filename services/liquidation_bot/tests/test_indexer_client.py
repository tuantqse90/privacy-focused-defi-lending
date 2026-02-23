"""Tests for the indexer client."""

import pytest
import httpx

from src.services.indexer_client import IndexerClient


@pytest.fixture
def indexer_client():
    return IndexerClient(indexer_url="http://localhost:8001")


async def test_parse_tree_response(indexer_client, httpx_mock):
    """Should parse Merkle tree GraphQL response correctly."""
    httpx_mock.post(
        "http://localhost:8001/graphql",
        json={
            "data": {
                "merkleTree": {
                    "root": "0x" + "ab" * 32,
                    "nextLeafIndex": 5,
                    "depth": 20,
                }
            }
        },
    )
    result = await indexer_client.get_merkle_tree()
    assert result["root"] == "0x" + "ab" * 32
    assert result["nextLeafIndex"] == 5
    assert result["depth"] == 20


async def test_parse_path_response(indexer_client, httpx_mock):
    """Should parse Merkle path GraphQL response correctly."""
    siblings = ["0x" + f"{i:02x}" * 32 for i in range(20)]
    httpx_mock.post(
        "http://localhost:8001/graphql",
        json={
            "data": {
                "merklePath": {
                    "siblings": siblings,
                    "pathIndices": [0] * 20,
                    "root": "0x" + "cd" * 32,
                }
            }
        },
    )
    result = await indexer_client.get_merkle_path(0)
    assert len(result["siblings"]) == 20
    assert result["root"] == "0x" + "cd" * 32


async def test_nullifier_check(indexer_client, httpx_mock):
    """Should correctly parse nullifier check response."""
    httpx_mock.post(
        "http://localhost:8001/graphql",
        json={"data": {"isNullified": True}},
    )
    result = await indexer_client.is_nullified("0x" + "ff" * 32)
    assert result is True


@pytest.fixture
def httpx_mock(monkeypatch):
    """Simple httpx mock for async client."""

    class MockResponse:
        def __init__(self, json_data, status_code=200):
            self._json = json_data
            self.status_code = status_code

        def json(self):
            return self._json

        def raise_for_status(self):
            if self.status_code >= 400:
                raise httpx.HTTPStatusError(
                    "Error", request=None, response=self
                )

    class MockAsyncClient:
        def __init__(self):
            self._responses = {}

        def post(self, url, json_data=None, status_code=200, *, json=None):
            self._responses[url] = MockResponse(json_data or json, status_code)

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

    mock_client = MockAsyncClient()
    _original_post = None

    class PostTracker:
        def __init__(self):
            self._posts = []
            self._response = None

        def post(self, url, *, json=None, status_code=200):
            self._response = MockResponse(json, status_code)
            mock_client._responses[url] = self._response

    tracker = PostTracker()

    class PatchedAsyncClient:
        def __init__(self):
            self._url_responses = {}

        async def post(self, url, *, json=None):
            return mock_client._responses.get(url, MockResponse({"data": {}}, 200))

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

    # Provide a simpler mock object
    class HttpxMock:
        def __init__(self):
            self._responses = {}

        def post(self, url, *, json=None, status_code=200):
            self._responses[url] = MockResponse(json, status_code)

    mock = HttpxMock()

    class MockedClient:
        async def post(self, url, *, json=None):
            return mock._responses.get(url, MockResponse({"data": {}}, 200))

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

    monkeypatch.setattr(httpx, "AsyncClient", MockedClient)
    return mock
