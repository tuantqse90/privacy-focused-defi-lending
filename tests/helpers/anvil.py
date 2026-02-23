"""Anvil process manager for E2E testing.

Starts a local Anvil instance (Foundry's EVM node) as a subprocess,
provides snapshot/revert for test isolation, and cleans up on exit.
"""

import subprocess
import time
from typing import Optional

import httpx
from web3 import Web3


class AnvilProcess:
    """Manages an Anvil subprocess for integration testing."""

    def __init__(self) -> None:
        self._process: Optional[subprocess.Popen] = None
        self._port: int = 0

    @property
    def rpc_url(self) -> str:
        return f"http://127.0.0.1:{self._port}"

    @property
    def port(self) -> int:
        return self._port

    def start(self, port: int = 8546) -> str:
        """Start Anvil on the given port. Returns the RPC URL.

        Uses a non-default port (8546) to avoid conflicts with running dev nodes.
        """
        self._port = port
        self._process = subprocess.Popen(
            [
                "anvil",
                "--port", str(port),
                "--accounts", "10",
                "--balance", "10000",
                "--block-time", "1",
                "--silent",
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )

        # Wait for Anvil to be ready (poll JSON-RPC)
        url = self.rpc_url
        for _ in range(30):
            try:
                resp = httpx.post(
                    url,
                    json={"jsonrpc": "2.0", "method": "eth_blockNumber", "params": [], "id": 1},
                    timeout=1.0,
                )
                if resp.status_code == 200:
                    return url
            except httpx.ConnectError:
                pass
            time.sleep(0.2)

        self.stop()
        raise RuntimeError(f"Anvil failed to start on port {port} within 6 seconds")

    def stop(self) -> None:
        """Stop the Anvil subprocess."""
        if self._process is not None:
            self._process.terminate()
            try:
                self._process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self._process.kill()
                self._process.wait()
            self._process = None

    def snapshot(self, w3: Web3) -> str:
        """Take an EVM snapshot. Returns the snapshot ID."""
        result = w3.provider.make_request("evm_snapshot", [])
        return result["result"]

    def revert(self, w3: Web3, snapshot_id: str) -> bool:
        """Revert EVM state to a previous snapshot."""
        result = w3.provider.make_request("evm_revert", [snapshot_id])
        return result["result"]
