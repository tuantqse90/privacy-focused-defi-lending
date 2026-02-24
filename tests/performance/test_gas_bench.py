"""Gas usage benchmarks — measures gas consumption of key operations on Anvil.

Note: Real contract gas costs are higher than Foundry mock tests because:
- UUPS proxy pattern adds DELEGATECALL overhead for both vault and PM
- Poseidon Merkle insertLeaf alone costs ~2.84M gas through the PM proxy
- First deposit pays cold storage costs for Merkle tree initialization
- ZKVerifier.verify() emits events (non-view call via raw .call())
- ERC20 safeTransferFrom includes approval checks
- Subsequent deposits are cheaper (warm storage)
"""

from fixtures.notes import (
    MOCK_PROOF,
    borrow_public_inputs,
    deposit_public_inputs,
    liquidate_public_inputs,
    random_commitment,
    random_nullifier,
    repay_public_inputs,
    withdraw_public_inputs,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE
from helpers.contract_client import ERC20Client, PMClient, VaultClient


class TestDepositGas:
    def test_deposit_gas_under_5M(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """deposit() should consume less than 5M gas (first deposit, cold storage, UUPS proxy).

        Poseidon insertLeaf alone costs ~2.84M through the PM proxy. Full deposit adds
        ZKVerifier call, ERC20 transfer, and adapter supply.
        """
        commitment = random_commitment(800)
        pis = deposit_public_inputs()

        receipt = vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )

        gas_used = receipt["gasUsed"]
        assert receipt["status"] == 1, f"deposit() reverted (gas used: {gas_used})"
        assert gas_used < 5_000_000, f"deposit() used {gas_used} gas (limit 5M)"


class TestInsertLeafGas:
    def test_warm_deposit_gas_under_4M(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """Second deposit (warm storage) should use < 4M gas (UUPS proxy overhead).

        Poseidon Merkle hashing dominates gas cost even with warm storage.
        Through UUPS proxies, warm insertLeaf is still ~2M+.
        """
        commitment1 = random_commitment(810)
        commitment2 = random_commitment(811)
        pis = deposit_public_inputs()

        # First deposit — cold storage (higher gas)
        r1 = vault.deposit(
            commitment1, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )
        assert r1["status"] == 1, "First deposit should succeed"

        # Second deposit — warm storage
        receipt2 = vault.deposit(
            commitment2, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )

        assert receipt2["status"] == 1, "Second deposit should succeed"
        gas_used = receipt2["gasUsed"]
        assert gas_used < 4_000_000, f"Second deposit used {gas_used} gas (limit 4M)"


class TestNullifierGas:
    def test_nullifier_mark_gas_under_5M(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """borrow() (includes markNullified + insertLeaf) should stay under 5M gas (UUPS proxy)."""
        commitment = random_commitment(820)
        pis = deposit_public_inputs()
        r = vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )
        assert r["status"] == 1, "Setup deposit should succeed"

        root = pm.get_root()
        nullifier = random_nullifier(820)
        new_c = random_commitment(821)
        borrow_pis = borrow_public_inputs(
            root, nullifier, new_c, DEPOSIT_AMOUNT // 4, ALICE.address,
        )

        receipt = vault.borrow(MOCK_PROOF, borrow_pis, ALICE.address, ALICE.private_key)
        assert receipt["status"] == 1, "borrow() should succeed"
        gas_used = receipt["gasUsed"]

        assert gas_used < 5_000_000, f"borrow() used {gas_used} gas (limit 5M)"


class TestRepayGas:
    def test_repay_gas_under_5M(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """repay() (nullify + insertLeaf + ERC20 transfer) should stay under 5M gas."""
        # Setup: deposit
        commitment = random_commitment(830)
        pis = deposit_public_inputs()
        r = vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )
        assert r["status"] == 1, "Setup deposit should succeed"

        # Setup: borrow
        root1 = pm.get_root()
        null1 = random_nullifier(830)
        commit2 = random_commitment(831)
        borrow_pis = borrow_public_inputs(
            root1, null1, commit2, DEPOSIT_AMOUNT // 4, ALICE.address,
        )
        r2 = vault.borrow(MOCK_PROOF, borrow_pis, ALICE.address, ALICE.private_key)
        assert r2["status"] == 1, "Setup borrow should succeed"

        # Repay — measured
        root2 = pm.get_root()
        null2 = random_nullifier(831)
        commit3 = random_commitment(832)
        r_pis = repay_public_inputs(root2, null2, commit3)

        receipt = vault.repay(
            MOCK_PROOF, r_pis, DEPOSIT_AMOUNT // 4, token_address,
            ALICE.address, ALICE.private_key,
        )

        gas_used = receipt["gasUsed"]
        assert receipt["status"] == 1, f"repay() reverted (gas used: {gas_used})"
        assert gas_used < 5_000_000, f"repay() used {gas_used} gas (limit 5M)"


class TestWithdrawGas:
    def test_withdraw_gas_under_5M(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """withdraw() (nullify + insertLeaf + adapter withdraw) should stay under 5M gas."""
        # Setup: deposit
        commitment = random_commitment(840)
        pis = deposit_public_inputs()
        r = vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )
        assert r["status"] == 1, "Setup deposit should succeed"

        # Withdraw (partial) — measured
        root = pm.get_root()
        null = random_nullifier(840)
        new_c = random_commitment(841)
        w_pis = withdraw_public_inputs(
            root, null, new_c, DEPOSIT_AMOUNT // 2, ALICE.address,
        )

        receipt = vault.withdraw(MOCK_PROOF, w_pis, ALICE.address, ALICE.private_key)

        gas_used = receipt["gasUsed"]
        assert receipt["status"] == 1, f"withdraw() reverted (gas used: {gas_used})"
        assert gas_used < 5_000_000, f"withdraw() used {gas_used} gas (limit 5M)"


class TestLiquidateGas:
    def test_liquidate_gas_under_5M(
        self, vault: VaultClient, pm: PMClient, token: ERC20Client, token_address: str
    ):
        """liquidate() (nullify + insertLeaf + adapter liquidate) should stay under 5M gas."""
        # Setup: deposit
        commitment = random_commitment(850)
        pis = deposit_public_inputs()
        r = vault.deposit(
            commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
            MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
        )
        assert r["status"] == 1, "Setup deposit should succeed"

        # Liquidate — measured
        root = pm.get_root()
        null = random_nullifier(850)
        new_c = random_commitment(851)
        l_pis = liquidate_public_inputs(
            root, null, new_c,
            collateral=DEPOSIT_AMOUNT,
            debt=DEPOSIT_AMOUNT // 2,
            liquidator=ALICE.address,
        )

        receipt = vault.liquidate(MOCK_PROOF, l_pis, ALICE.address, ALICE.private_key)

        gas_used = receipt["gasUsed"]
        assert receipt["status"] == 1, f"liquidate() reverted (gas used: {gas_used})"
        assert gas_used < 5_000_000, f"liquidate() used {gas_used} gas (limit 5M)"
