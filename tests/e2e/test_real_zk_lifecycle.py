"""Real ZK proof E2E tests — deposit, borrow, repay, withdraw, liquidate with real Ultraplonk proofs.

These tests deploy real Noir-generated circuit verifiers and generate proofs via
nargo + bb CLI. They verify the complete flow: real proof generation -> on-chain
Ultraplonk verification -> Poseidon Merkle tree state updates.

All tests are skipped if nargo or bb are not installed.
"""

import pytest

from fixtures.wallets import ALICE, DEPLOYER
from helpers.contract_client import ERC20Client, PMClient, VaultClient
from helpers.prover import (
    HAS_BB,
    HAS_NARGO,
    ProofGenerator,
    _build_merkle_path_for_index,
    _int_to_bytes32,
    compute_commitment,
    compute_merkle_root,
    compute_owner,
)

# Skip entire module if nargo or bb not available
pytestmark = pytest.mark.skipif(
    not HAS_NARGO or not HAS_BB,
    reason="nargo or bb not installed",
)

DEPOSIT_AMOUNT = 10**18  # 1 token

# Note secrets
SECRET_KEY = 0x1234
NONCE_1 = 0xABCD
NONCE_2 = 0xABCE
NONCE_3 = 0xABCF
NONCE_4 = 0xABD0
PROTOCOL = 0

# Borrow params
BORROW_AMOUNT = 300000000000000000  # 0.3e18
RELAYER_FEE = 10000000000000000  # 0.01e18
MAX_RELAYER_FEE = 50000000000000000  # 0.05e18
ORACLE_PRICE_C = 2000000000000000000  # 2e18
ORACLE_PRICE_D = 1000000000000000000  # 1e18
LIQ_THRESHOLD = 825000000000000000  # 0.825e18

# Repay params
REPAY_AMOUNT = 100000000000000000  # 0.1e18

# Withdraw params
WITHDRAW_AMOUNT = 200000000000000000  # 0.2e18

# Liquidate params — borrow 0.9e18, then liquidate with lower oracle price
LIQ_BORROW_AMOUNT = 900000000000000000  # 0.9e18
LIQ_DEBT_TO_COVER = 100000000000000000  # 0.1e18
LIQ_SEIZED = 105000000000000000  # 0.105e18
LIQ_BONUS = 50000000000000000  # 0.05e18
LIQ_CLOSE_FACTOR = 500000000000000000  # 0.5e18
LIQ_KEY = 0x5678


def _asset_int(token_address: str) -> int:
    """Convert ERC20 address to field element."""
    return int(token_address, 16)


def _do_deposit(
    vault: VaultClient,
    token_address: str,
    proof_generator: ProofGenerator,
    owner: int,
    nonce: int,
    amount: int,
    asset_int: int,
) -> tuple:
    """Generate a deposit proof and execute on-chain. Returns (commitment_int, ProofResult)."""
    result = proof_generator.generate_deposit_proof(
        owner=owner, nonce=nonce, amount=amount,
        asset=asset_int, protocol=PROTOCOL,
    )
    commitment_bytes = _int_to_bytes32(result.commitment_int)

    receipt = vault.deposit(
        commitment=commitment_bytes, amount=amount,
        asset=token_address, protocol_id=PROTOCOL,
        proof=result.proof, public_inputs=result.public_inputs,
        sender=ALICE.address, sender_key=ALICE.private_key,
    )
    assert receipt["status"] == 1
    return result.commitment_int, result


class TestRealDepositE2E:
    def test_real_deposit_e2e(
        self,
        real_zk_snapshot,
        real_zk_vault: VaultClient,
        real_zk_pm: PMClient,
        real_zk_token: ERC20Client,
        real_zk_token_address: str,
        proof_generator: ProofGenerator,
    ):
        """Generate real deposit proof -> on-chain Ultraplonk verification -> Merkle insert."""
        asset_int = _asset_int(real_zk_token_address)
        owner = compute_owner(SECRET_KEY)
        assert real_zk_pm.next_leaf_index() == 0

        c0, dep = _do_deposit(
            real_zk_vault, real_zk_token_address, proof_generator,
            owner, NONCE_1, DEPOSIT_AMOUNT, asset_int,
        )

        assert real_zk_pm.next_leaf_index() == 1

        # Verify the on-chain root matches our Python Merkle computation
        on_chain_root = int.from_bytes(real_zk_pm.get_root(), "big")
        computed_root = compute_merkle_root(c0, 0, proof_generator.zero_hashes)
        assert computed_root == on_chain_root


class TestRealBorrowE2E:
    def test_real_borrow_e2e(
        self,
        real_zk_snapshot,
        real_zk_vault: VaultClient,
        real_zk_pm: PMClient,
        real_zk_token: ERC20Client,
        real_zk_token_address: str,
        proof_generator: ProofGenerator,
    ):
        """Deposit -> borrow with real proofs and on-chain Merkle root check."""
        asset_int = _asset_int(real_zk_token_address)
        owner = compute_owner(SECRET_KEY)

        # Deposit
        c0, _ = _do_deposit(
            real_zk_vault, real_zk_token_address, proof_generator,
            owner, NONCE_1, DEPOSIT_AMOUNT, asset_int,
        )

        # Read on-chain root
        root_int = int.from_bytes(real_zk_pm.get_root(), "big")
        path = list(proof_generator.zero_hashes)  # leaf at index 0

        # Generate borrow proof
        borrow = proof_generator.generate_borrow_proof(
            secret_key=SECRET_KEY,
            asset=asset_int, amount=DEPOSIT_AMOUNT, debt=0,
            debt_asset=0, protocol=PROTOCOL, nonce=NONCE_1,
            new_nonce=NONCE_2, borrow_amount=BORROW_AMOUNT,
            relayer_fee=RELAYER_FEE, max_relayer_fee=MAX_RELAYER_FEE,
            oracle_price_collateral=ORACLE_PRICE_C,
            oracle_price_debt=ORACLE_PRICE_D,
            liquidation_threshold=LIQ_THRESHOLD,
            recipient=int(ALICE.address, 16),
            merkle_index=0, merkle_path=path, merkle_root=root_int,
        )

        receipt = real_zk_vault.borrow(
            proof=borrow.proof, public_inputs=borrow.public_inputs,
            sender=ALICE.address, sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1
        assert real_zk_pm.is_nullified(_int_to_bytes32(borrow.nullifier_int))
        assert real_zk_pm.next_leaf_index() == 2


class TestRealRepayE2E:
    def test_real_repay_e2e(
        self,
        real_zk_snapshot,
        real_zk_vault: VaultClient,
        real_zk_pm: PMClient,
        real_zk_token: ERC20Client,
        real_zk_token_address: str,
        proof_generator: ProofGenerator,
    ):
        """Deposit -> borrow -> repay with real proofs."""
        asset_int = _asset_int(real_zk_token_address)
        owner = compute_owner(SECRET_KEY)

        # 1. Deposit
        c0, _ = _do_deposit(
            real_zk_vault, real_zk_token_address, proof_generator,
            owner, NONCE_1, DEPOSIT_AMOUNT, asset_int,
        )

        # 2. Borrow
        root_int = int.from_bytes(real_zk_pm.get_root(), "big")
        path0 = list(proof_generator.zero_hashes)

        borrow = proof_generator.generate_borrow_proof(
            secret_key=SECRET_KEY,
            asset=asset_int, amount=DEPOSIT_AMOUNT, debt=0,
            debt_asset=0, protocol=PROTOCOL, nonce=NONCE_1,
            new_nonce=NONCE_2, borrow_amount=BORROW_AMOUNT,
            relayer_fee=RELAYER_FEE, max_relayer_fee=MAX_RELAYER_FEE,
            oracle_price_collateral=ORACLE_PRICE_C,
            oracle_price_debt=ORACLE_PRICE_D,
            liquidation_threshold=LIQ_THRESHOLD,
            recipient=int(ALICE.address, 16),
            merkle_index=0, merkle_path=path0, merkle_root=root_int,
        )
        real_zk_vault.borrow(
            proof=borrow.proof, public_inputs=borrow.public_inputs,
            sender=ALICE.address, sender_key=ALICE.private_key,
        )

        # 3. Repay — prove membership of borrow output (index 1)
        c1 = borrow.new_commitment_int
        root_int2 = int.from_bytes(real_zk_pm.get_root(), "big")
        path1 = _build_merkle_path_for_index(1, [c0, c1], proof_generator.zero_hashes)

        # State after borrow: amount = DEPOSIT_AMOUNT - RELAYER_FEE, debt = BORROW_AMOUNT
        post_borrow_amount = DEPOSIT_AMOUNT - RELAYER_FEE

        repay = proof_generator.generate_repay_proof(
            secret_key=SECRET_KEY,
            asset=asset_int, amount=post_borrow_amount, debt=BORROW_AMOUNT,
            debt_asset=0, protocol=PROTOCOL, nonce=NONCE_2,
            new_nonce=NONCE_3, repay_amount=REPAY_AMOUNT,
            relayer_fee=RELAYER_FEE, max_relayer_fee=MAX_RELAYER_FEE,
            merkle_index=1, merkle_path=path1, merkle_root=root_int2,
        )

        # Mint extra tokens for repayment and approve
        real_zk_token.mint(
            ALICE.address, REPAY_AMOUNT, DEPLOYER.address, DEPLOYER.private_key,
        )

        receipt = real_zk_vault.repay(
            proof=repay.proof, public_inputs=repay.public_inputs,
            repay_amount=REPAY_AMOUNT, repay_asset=real_zk_token_address,
            sender=ALICE.address, sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1
        assert real_zk_pm.is_nullified(_int_to_bytes32(repay.nullifier_int))
        assert real_zk_pm.next_leaf_index() == 3


class TestRealWithdrawE2E:
    def test_real_withdraw_e2e(
        self,
        real_zk_snapshot,
        real_zk_vault: VaultClient,
        real_zk_pm: PMClient,
        real_zk_token: ERC20Client,
        real_zk_token_address: str,
        proof_generator: ProofGenerator,
    ):
        """Deposit -> partial withdraw with real proofs (no debt, HF trivially passes)."""
        asset_int = _asset_int(real_zk_token_address)
        owner = compute_owner(SECRET_KEY)

        # Deposit
        c0, _ = _do_deposit(
            real_zk_vault, real_zk_token_address, proof_generator,
            owner, NONCE_1, DEPOSIT_AMOUNT, asset_int,
        )

        # Withdraw
        root_int = int.from_bytes(real_zk_pm.get_root(), "big")
        path = list(proof_generator.zero_hashes)

        withdraw = proof_generator.generate_withdraw_proof(
            secret_key=SECRET_KEY,
            asset=asset_int, amount=DEPOSIT_AMOUNT, debt=0,
            debt_asset=0, protocol=PROTOCOL, nonce=NONCE_1,
            new_nonce=NONCE_2, withdraw_amount=WITHDRAW_AMOUNT,
            relayer_fee=RELAYER_FEE, max_relayer_fee=MAX_RELAYER_FEE,
            oracle_price_collateral=ORACLE_PRICE_C,
            oracle_price_debt=ORACLE_PRICE_D,
            liquidation_threshold=LIQ_THRESHOLD,
            recipient=int(ALICE.address, 16),
            is_full_withdrawal=0,
            merkle_index=0, merkle_path=path, merkle_root=root_int,
        )

        receipt = real_zk_vault.withdraw(
            proof=withdraw.proof, public_inputs=withdraw.public_inputs,
            sender=ALICE.address, sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1
        assert real_zk_pm.is_nullified(_int_to_bytes32(withdraw.nullifier_int))
        assert real_zk_pm.next_leaf_index() == 2


class TestRealFullLifecycle:
    def test_real_full_lifecycle(
        self,
        real_zk_snapshot,
        real_zk_vault: VaultClient,
        real_zk_pm: PMClient,
        real_zk_token: ERC20Client,
        real_zk_token_address: str,
        proof_generator: ProofGenerator,
    ):
        """deposit -> borrow -> repay -> withdraw (chained, real proofs at every step)."""
        asset_int = _asset_int(real_zk_token_address)
        owner = compute_owner(SECRET_KEY)
        leaves: list[int] = []

        # 1. Deposit
        c0, _ = _do_deposit(
            real_zk_vault, real_zk_token_address, proof_generator,
            owner, NONCE_1, DEPOSIT_AMOUNT, asset_int,
        )
        leaves.append(c0)
        assert real_zk_pm.next_leaf_index() == 1

        # 2. Borrow 0.3e18
        root1 = int.from_bytes(real_zk_pm.get_root(), "big")
        path0 = _build_merkle_path_for_index(0, leaves, proof_generator.zero_hashes)

        borrow = proof_generator.generate_borrow_proof(
            secret_key=SECRET_KEY,
            asset=asset_int, amount=DEPOSIT_AMOUNT, debt=0,
            debt_asset=0, protocol=PROTOCOL, nonce=NONCE_1,
            new_nonce=NONCE_2, borrow_amount=BORROW_AMOUNT,
            relayer_fee=RELAYER_FEE, max_relayer_fee=MAX_RELAYER_FEE,
            oracle_price_collateral=ORACLE_PRICE_C,
            oracle_price_debt=ORACLE_PRICE_D,
            liquidation_threshold=LIQ_THRESHOLD,
            recipient=int(ALICE.address, 16),
            merkle_index=0, merkle_path=path0, merkle_root=root1,
        )
        real_zk_vault.borrow(
            proof=borrow.proof, public_inputs=borrow.public_inputs,
            sender=ALICE.address, sender_key=ALICE.private_key,
        )
        c1 = borrow.new_commitment_int
        leaves.append(c1)
        assert real_zk_pm.next_leaf_index() == 2

        # 3. Repay 0.1e18 (state: amount=0.99e18, debt=0.3e18)
        root2 = int.from_bytes(real_zk_pm.get_root(), "big")
        path1 = _build_merkle_path_for_index(1, leaves, proof_generator.zero_hashes)

        repay = proof_generator.generate_repay_proof(
            secret_key=SECRET_KEY,
            asset=asset_int, amount=DEPOSIT_AMOUNT - RELAYER_FEE,
            debt=BORROW_AMOUNT, debt_asset=0, protocol=PROTOCOL,
            nonce=NONCE_2, new_nonce=NONCE_3, repay_amount=REPAY_AMOUNT,
            relayer_fee=RELAYER_FEE, max_relayer_fee=MAX_RELAYER_FEE,
            merkle_index=1, merkle_path=path1, merkle_root=root2,
        )
        real_zk_token.mint(
            ALICE.address, REPAY_AMOUNT, DEPLOYER.address, DEPLOYER.private_key,
        )
        real_zk_vault.repay(
            proof=repay.proof, public_inputs=repay.public_inputs,
            repay_amount=REPAY_AMOUNT, repay_asset=real_zk_token_address,
            sender=ALICE.address, sender_key=ALICE.private_key,
        )
        c2 = repay.new_commitment_int
        leaves.append(c2)
        assert real_zk_pm.next_leaf_index() == 3

        # 4. Partial withdraw 0.2e18 (state: amount=0.98e18, debt=0.2e18)
        root3 = int.from_bytes(real_zk_pm.get_root(), "big")
        path2 = _build_merkle_path_for_index(2, leaves, proof_generator.zero_hashes)

        post_repay_amount = DEPOSIT_AMOUNT - RELAYER_FEE - RELAYER_FEE  # two fees deducted
        post_repay_debt = BORROW_AMOUNT - REPAY_AMOUNT

        withdraw = proof_generator.generate_withdraw_proof(
            secret_key=SECRET_KEY,
            asset=asset_int, amount=post_repay_amount, debt=post_repay_debt,
            debt_asset=0, protocol=PROTOCOL, nonce=NONCE_3,
            new_nonce=NONCE_4, withdraw_amount=WITHDRAW_AMOUNT,
            relayer_fee=RELAYER_FEE, max_relayer_fee=MAX_RELAYER_FEE,
            oracle_price_collateral=ORACLE_PRICE_C,
            oracle_price_debt=ORACLE_PRICE_D,
            liquidation_threshold=LIQ_THRESHOLD,
            recipient=int(ALICE.address, 16),
            is_full_withdrawal=0,
            merkle_index=2, merkle_path=path2, merkle_root=root3,
        )
        receipt = real_zk_vault.withdraw(
            proof=withdraw.proof, public_inputs=withdraw.public_inputs,
            sender=ALICE.address, sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1
        assert real_zk_pm.next_leaf_index() == 4

        # Verify all nullifiers are spent
        assert real_zk_pm.is_nullified(_int_to_bytes32(borrow.nullifier_int))
        assert real_zk_pm.is_nullified(_int_to_bytes32(repay.nullifier_int))
        assert real_zk_pm.is_nullified(_int_to_bytes32(withdraw.nullifier_int))


class TestRealLiquidateE2E:
    def test_real_liquidate_e2e(
        self,
        real_zk_snapshot,
        real_zk_vault: VaultClient,
        real_zk_pm: PMClient,
        real_zk_token: ERC20Client,
        real_zk_token_address: str,
        proof_generator: ProofGenerator,
    ):
        """Deposit -> borrow (healthy) -> liquidate (unhealthy at lower oracle price)."""
        asset_int = _asset_int(real_zk_token_address)
        owner = compute_owner(SECRET_KEY)
        leaves: list[int] = []

        # 1. Deposit 1e18
        c0, _ = _do_deposit(
            real_zk_vault, real_zk_token_address, proof_generator,
            owner, NONCE_1, DEPOSIT_AMOUNT, asset_int,
        )
        leaves.append(c0)

        # 2. Borrow 0.9e18 with oracle_price_collateral=2e18 (passes HF)
        root1 = int.from_bytes(real_zk_pm.get_root(), "big")
        path0 = _build_merkle_path_for_index(0, leaves, proof_generator.zero_hashes)

        borrow = proof_generator.generate_borrow_proof(
            secret_key=SECRET_KEY,
            asset=asset_int, amount=DEPOSIT_AMOUNT, debt=0,
            debt_asset=0, protocol=PROTOCOL, nonce=NONCE_1,
            new_nonce=NONCE_2, borrow_amount=LIQ_BORROW_AMOUNT,
            relayer_fee=RELAYER_FEE, max_relayer_fee=MAX_RELAYER_FEE,
            oracle_price_collateral=ORACLE_PRICE_C,  # 2e18 -> healthy
            oracle_price_debt=ORACLE_PRICE_D,
            liquidation_threshold=LIQ_THRESHOLD,
            recipient=int(ALICE.address, 16),
            merkle_index=0, merkle_path=path0, merkle_root=root1,
        )
        real_zk_vault.borrow(
            proof=borrow.proof, public_inputs=borrow.public_inputs,
            sender=ALICE.address, sender_key=ALICE.private_key,
        )
        c1 = borrow.new_commitment_int
        leaves.append(c1)

        # 3. Liquidate with oracle_price_collateral=1e18 (unhealthy)
        root2 = int.from_bytes(real_zk_pm.get_root(), "big")
        path1 = _build_merkle_path_for_index(1, leaves, proof_generator.zero_hashes)

        post_borrow_amount = DEPOSIT_AMOUNT - RELAYER_FEE  # 0.99e18
        post_borrow_debt = LIQ_BORROW_AMOUNT  # 0.9e18

        liq = proof_generator.generate_liquidate_proof(
            owner=owner,
            asset=asset_int, amount=post_borrow_amount,
            debt=post_borrow_debt, debt_asset=0, protocol=PROTOCOL,
            nonce=NONCE_2, new_nonce=NONCE_3,
            liquidation_key=LIQ_KEY,
            seized=LIQ_SEIZED,
            debt_to_cover=LIQ_DEBT_TO_COVER,
            liquidator_address=int(ALICE.address, 16),
            oracle_price_collateral=ORACLE_PRICE_D,  # 1e18 -> unhealthy
            oracle_price_debt=ORACLE_PRICE_D,
            liquidation_threshold=LIQ_THRESHOLD,
            liquidation_bonus=LIQ_BONUS,
            close_factor=LIQ_CLOSE_FACTOR,
            merkle_index=1, merkle_path=path1, merkle_root=root2,
        )

        receipt = real_zk_vault.liquidate(
            proof=liq.proof, public_inputs=liq.public_inputs,
            sender=ALICE.address, sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 1
        assert real_zk_pm.is_nullified(_int_to_bytes32(liq.nullifier_int))
        assert real_zk_pm.next_leaf_index() == 3


class TestRealProofTamperedRejected:
    def test_real_proof_tampered_rejected(
        self,
        real_zk_snapshot,
        real_zk_vault: VaultClient,
        real_zk_pm: PMClient,
        real_zk_token: ERC20Client,
        real_zk_token_address: str,
        proof_generator: ProofGenerator,
    ):
        """Generate a valid deposit proof, flip a byte, verify vault reverts."""
        asset_int = _asset_int(real_zk_token_address)
        owner = compute_owner(SECRET_KEY)

        result = proof_generator.generate_deposit_proof(
            owner=owner, nonce=NONCE_1, amount=DEPOSIT_AMOUNT,
            asset=asset_int, protocol=PROTOCOL,
        )

        # Tamper with proof: flip a byte in the middle
        tampered = bytearray(result.proof)
        tampered[len(tampered) // 2] ^= 0xFF
        tampered = bytes(tampered)

        commitment_bytes = _int_to_bytes32(result.commitment_int)

        receipt = real_zk_vault.deposit(
            commitment=commitment_bytes, amount=DEPOSIT_AMOUNT,
            asset=real_zk_token_address, protocol_id=PROTOCOL,
            proof=tampered, public_inputs=result.public_inputs,
            sender=ALICE.address, sender_key=ALICE.private_key,
        )
        assert receipt["status"] == 0, "Tampered proof should revert"

        # Tree should be untouched
        assert real_zk_pm.next_leaf_index() == 0
