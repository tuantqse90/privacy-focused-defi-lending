"""Throughput benchmarks — mock proof assembly, concurrent relay, fee estimation."""

import time

from web3 import Web3

from fixtures.notes import (
    MOCK_PROOF,
    borrow_public_inputs,
    deposit_public_inputs,
    random_commitment,
    random_nullifier,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE, DEPLOYER, RELAYER_OPERATOR
from helpers.contract_client import ERC20Client, PMClient, RelayerClient, VaultClient

OP_BORROW = 1


class TestProofAssemblySpeed:
    def test_mock_proof_assembly_under_100ms(self):
        """Assembling 100 mock proof + PI sets should take < 100ms (pure Python)."""
        start = time.perf_counter()
        for i in range(100):
            root = Web3.keccak(i.to_bytes(32, "big"))
            nul = Web3.keccak(b"nul" + i.to_bytes(32, "big"))
            comm = Web3.keccak(b"comm" + i.to_bytes(32, "big"))
            _ = borrow_public_inputs(
                root, nul, comm, DEPOSIT_AMOUNT // 4,
                "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
            )
        elapsed = time.perf_counter() - start

        assert elapsed < 0.1, f"100 proof assemblies took {elapsed:.4f}s (limit 0.1s)"


class TestConcurrentRelayRequests:
    def test_20_sequential_relay_requests(
        self,
        vault: VaultClient,
        pm: PMClient,
        relayer_contract: RelayerClient,
        token: ERC20Client,
        token_address: str,
    ):
        """20 sequential relay requests should all succeed within timeout.

        Note: truly concurrent requests are not possible with a single Anvil
        instance (transactions are serialized). This tests sequential throughput.
        """
        # Seed: make 20 deposits first
        pis_dep = deposit_public_inputs()
        for i in range(20):
            c = random_commitment(900 + i)
            vault.deposit(
                c, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
                MOCK_PROOF, pis_dep, ALICE.address, ALICE.private_key,
            )

        root = pm.get_root()
        success_count = 0

        start = time.perf_counter()
        for i in range(20):
            nul = random_nullifier(900 + i)
            new_c = random_commitment(920 + i)
            nonce = Web3.keccak(f"relay-bench-{i}".encode())
            pis = borrow_public_inputs(root, nul, new_c, DEPOSIT_AMOUNT // 4, ALICE.address)

            receipt = relayer_contract.relay(
                OP_BORROW, MOCK_PROOF, pis, nonce,
                RELAYER_OPERATOR.address, RELAYER_OPERATOR.private_key,
            )
            if receipt["status"] == 1:
                success_count += 1
            # Update root for next iteration (tree changes with each insert)
            root = pm.get_root()

        elapsed = time.perf_counter() - start

        assert success_count == 20, f"Only {success_count}/20 relays succeeded"
        # Just ensure it completes — no strict time limit for on-chain txs
        assert elapsed < 120, f"20 relays took {elapsed:.1f}s (limit 120s)"


class TestFeeEstimateSpeed:
    def test_fee_estimate_under_10ms(self, w3: Web3):
        """Gas price lookup (basis for fee estimation) should be < 10ms."""
        start = time.perf_counter()
        gas_price = w3.eth.gas_price
        elapsed = time.perf_counter() - start

        assert gas_price > 0
        assert elapsed < 0.01, f"Gas price lookup took {elapsed:.4f}s (limit 0.01s)"
