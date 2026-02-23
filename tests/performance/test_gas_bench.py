"""Gas usage benchmarks — measures gas consumption of key operations on Anvil.

Note: Real contract gas costs are higher than Foundry mock tests because:
- First deposit pays cold storage costs for Merkle tree initialization
- ZKVerifier.verify() emits events (non-view call via raw .call())
- ERC20 safeTransferFrom includes approval checks
- Subsequent deposits are cheaper (warm storage)
"""

from fixtures.notes import MOCK_PROOF, deposit_public_inputs, random_commitment
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE
from helpers.contract_client import ERC20Client, PMClient, VaultClient


class TestDepositGas:
    def test_deposit_gas_under_800k(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """deposit() should consume less than 800k gas (first deposit, cold storage)."""
        commitment = random_commitment(800)
        pis = deposit_public_inputs()

        receipt = vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )

        gas_used = receipt["gasUsed"]
        assert gas_used < 800_000, f"deposit() used {gas_used} gas (limit 800k)"


class TestInsertLeafGas:
    def test_warm_deposit_gas_under_300k(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Second deposit (warm storage) should use < 300k gas.

        First deposit pays cold storage costs. Second deposit with warm storage
        gives a better measure of the insertLeaf + verify overhead.
        """
        commitment1 = random_commitment(810)
        commitment2 = random_commitment(811)
        pis = deposit_public_inputs()

        # First deposit — cold storage (higher gas)
        vault.deposit(
            commitment1, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )

        # Second deposit — warm storage
        receipt2 = vault.deposit(
            commitment2, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )

        gas_used = receipt2["gasUsed"]
        assert gas_used < 300_000, f"Second deposit used {gas_used} gas (limit 300k)"


class TestNullifierGas:
    def test_nullifier_mark_gas_low(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """borrow() (includes markNullified) should stay under 800k gas."""
        from fixtures.notes import borrow_public_inputs, random_nullifier

        commitment = random_commitment(820)
        pis = deposit_public_inputs()
        vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )

        root = pm.get_root()
        nullifier = random_nullifier(820)
        new_c = random_commitment(821)
        borrow_pis = borrow_public_inputs(
            root, nullifier, new_c, DEPOSIT_AMOUNT // 4, ALICE.address,
        )

        receipt = vault.borrow(MOCK_PROOF, borrow_pis, ALICE.address, ALICE.private_key)
        gas_used = receipt["gasUsed"]

        assert gas_used < 800_000, f"borrow() used {gas_used} gas (limit 800k)"
