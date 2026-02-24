"""Indexer client — async HTTP client for the Indexer GraphQL API."""

import httpx
import structlog

logger = structlog.get_logger()


class IndexerClient:
    """Async client for the Indexer service's GraphQL API."""

    def __init__(self, indexer_url: str) -> None:
        self.graphql_url = f"{indexer_url.rstrip('/')}/graphql"

    async def get_merkle_tree(self) -> dict:
        """Query the current Merkle tree state."""
        query = """
        query {
            merkleTree {
                root
                nextLeafIndex
                depth
            }
        }
        """
        data = await self._query(query)
        return data["merkleTree"]

    async def get_merkle_path(self, leaf_index: int) -> dict:
        """Query the Merkle proof path for a leaf."""
        query = """
        query($leafIndex: Int!) {
            merklePath(leafIndex: $leafIndex) {
                siblings
                pathIndices
                root
            }
        }
        """
        data = await self._query(query, {"leafIndex": leaf_index})
        return data["merklePath"]

    async def is_nullified(self, nullifier: str) -> bool:
        """Check if a nullifier has been consumed."""
        query = """
        query($nullifier: String!) {
            isNullified(nullifier: $nullifier)
        }
        """
        data = await self._query(query, {"nullifier": nullifier})
        return data["isNullified"]

    async def get_events(
        self, since_block: int = 0, limit: int = 100
    ) -> list[dict]:
        """Fetch recent protocol events."""
        query = """
        query($sinceBlock: Int!, $limit: Int!) {
            events(sinceBlock: $sinceBlock, limit: $limit) {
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
        data = await self._query(query, {"sinceBlock": since_block, "limit": limit})
        return data["events"]

    async def get_encrypted_notes(
        self,
        since_block: int = 0,
        only_active: bool = True,
        limit: int = 100,
    ) -> list[dict]:
        """Fetch encrypted note data from the indexer."""
        query = """
        query($sinceBlock: Int!, $onlyActive: Boolean!, $limit: Int!) {
            encryptedNotes(sinceBlock: $sinceBlock, onlyActive: $onlyActive, limit: $limit) {
                commitment
                encryptedData
                keyVersion
                blockNumber
                txHash
                isNullified
            }
        }
        """
        data = await self._query(
            query,
            {"sinceBlock": since_block, "onlyActive": only_active, "limit": limit},
        )
        return data["encryptedNotes"]

    async def _query(self, query: str, variables: dict | None = None) -> dict:
        """Execute a GraphQL query."""
        payload: dict = {"query": query}
        if variables:
            payload["variables"] = variables

        async with httpx.AsyncClient() as client:
            response = await client.post(self.graphql_url, json=payload)
            response.raise_for_status()
            result = response.json()

        if "errors" in result:
            logger.error("graphql_error", errors=result["errors"])
            raise RuntimeError(f"GraphQL error: {result['errors']}")

        return result["data"]
