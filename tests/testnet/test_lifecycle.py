"""Monad testnet E2E lifecycle tests — env-gated.

Full deposit → borrow → repay → withdraw lifecycle on real Monad testnet.

Required env vars:
  - MONAD_RPC_URL: Monad testnet RPC endpoint
  - DEPLOYER_PRIVATE_KEY: Private key with funded account

Optional env vars (skip fresh deploy if all set):
  - VAULT_ADDRESS: Deployed PrivacyVault proxy address
  - PM_ADDRESS: Deployed PositionManager proxy address
  - TOKEN_ADDRESS: Deployed ERC20 token address
"""

import os

import pytest
from web3 import Web3
from web3.exceptions import ContractLogicError

from fixtures.notes import (
    MOCK_PROOF,
    borrow_public_inputs,
    deposit_public_inputs,
    liquidate_public_inputs,
    make_encrypted_position_data,
    generate_ecies_keypair,
    random_commitment,
    random_nullifier,
    repay_public_inputs,
    withdraw_public_inputs,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from helpers.contract_client import ERC20Client, PMClient, VaultClient

pytestmark = pytest.mark.testnet

SKIP_REASON = "Monad env vars not set (MONAD_RPC_URL, DEPLOYER_PRIVATE_KEY)"
MIN_BALANCE_WEI = 2 * 10**18  # 2 MON
GAS_BUFFER = 1.5


def _has_monad_config() -> bool:
    return all(
        os.environ.get(v) for v in ["MONAD_RPC_URL", "DEPLOYER_PRIVATE_KEY"]
    )


def _has_deployed_contracts() -> bool:
    return all(
        os.environ.get(v) for v in ["VAULT_ADDRESS", "PM_ADDRESS", "TOKEN_ADDRESS"]
    )


def _send_with_estimate(
    w3: Web3,
    tx_builder,
    sender: str,
    sender_key: str,
    label: str = "",
    timeout: int = 120,
) -> dict:
    """Build, estimate gas, simulate via eth_call, then send a transaction."""
    tx = tx_builder.build_transaction({
        "from": sender,
        "nonce": w3.eth.get_transaction_count(sender),
        "gas": 30_000_000,
        "gasPrice": w3.eth.gas_price,
    })

    # Simulate via eth_call
    try:
        w3.eth.call({"to": tx["to"], "from": sender, "data": tx["data"]})
    except ContractLogicError as e:
        raise RuntimeError(f"{label} simulation reverted: {e}") from e
    except Exception as e:
        err_msg = str(e)
        if "revert" in err_msg.lower() or "execution reverted" in err_msg.lower():
            raise RuntimeError(f"{label} simulation reverted: {err_msg}") from e

    # Estimate gas with buffer
    try:
        estimated = w3.eth.estimate_gas({
            "to": tx["to"],
            "from": sender,
            "data": tx["data"],
            "value": tx.get("value", 0),
        })
        gas_limit = int(estimated * GAS_BUFFER)
    except Exception:
        gas_limit = 10_000_000

    tx["gas"] = gas_limit
    tx["nonce"] = w3.eth.get_transaction_count(sender)

    signed = w3.eth.account.sign_transaction(tx, sender_key)
    tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=timeout)

    if receipt["status"] != 1:
        raise RuntimeError(
            f"{label} reverted on-chain (gas_used={receipt['gasUsed']})"
        )

    return receipt


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module")
def monad_w3():
    rpc_url = os.environ["MONAD_RPC_URL"]
    w3 = Web3(Web3.HTTPProvider(rpc_url, request_kwargs={"timeout": 60}))
    assert w3.is_connected(), f"Cannot connect to Monad at {rpc_url}"
    return w3


@pytest.fixture(scope="module")
def deployer_key():
    key = os.environ["DEPLOYER_PRIVATE_KEY"]
    if not key.startswith("0x"):
        key = f"0x{key}"
    return key


@pytest.fixture(scope="module")
def deployer_address(monad_w3, deployer_key):
    return monad_w3.eth.account.from_key(deployer_key).address


@pytest.fixture(scope="module")
def lifecycle_contracts(monad_w3, deployer_address, deployer_key):
    """Deploy or reuse contracts for lifecycle testing."""
    balance = monad_w3.eth.get_balance(deployer_address)
    print(f"\n  Deployer: {deployer_address}")
    print(f"  Balance: {balance / 10**18:.6f} MON")

    if _has_deployed_contracts():
        vault_addr = os.environ["VAULT_ADDRESS"]
        pm_addr = os.environ["PM_ADDRESS"]
        token_addr = os.environ["TOKEN_ADDRESS"]
        print(f"  Reusing: vault={vault_addr}, pm={pm_addr}, token={token_addr}")
    else:
        if balance < MIN_BALANCE_WEI:
            pytest.skip(
                f"Insufficient balance: {balance / 10**18:.4f} MON < "
                f"{MIN_BALANCE_WEI / 10**18:.1f} MON minimum"
            )
        from helpers.deployer import deploy_benchmark_contracts

        addrs = deploy_benchmark_contracts(monad_w3, deployer_address, deployer_key)
        vault_addr = addrs.privacy_vault
        pm_addr = addrs.position_manager
        token_addr = addrs.token
        print(f"\n  Deployed:")
        print(f"    VAULT_ADDRESS={vault_addr}")
        print(f"    PM_ADDRESS={pm_addr}")
        print(f"    TOKEN_ADDRESS={token_addr}")

    vault = VaultClient(monad_w3, vault_addr, gas_limit=10_000_000)
    pm = PMClient(monad_w3, pm_addr)
    token = ERC20Client(monad_w3, token_addr)

    # Mint and approve enough tokens for all tests
    _send_with_estimate(
        monad_w3,
        token.contract.functions.mint(deployer_address, 100 * DEPOSIT_AMOUNT),
        deployer_address, deployer_key, label="mint",
    )
    _send_with_estimate(
        monad_w3,
        token.contract.functions.approve(vault.address, 2**256 - 1),
        deployer_address, deployer_key, label="approve",
    )

    return {
        "vault": vault,
        "pm": pm,
        "token": token,
        "token_address": token_addr,
    }


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestDeposit:
    def test_deposit(self, monad_w3, lifecycle_contracts, deployer_address, deployer_key):
        """Single deposit: verify LeafInserted event and nextLeafIndex."""
        vault = lifecycle_contracts["vault"]
        pm = lifecycle_contracts["pm"]
        token_addr = lifecycle_contracts["token_address"]

        leaf_before = pm.contract.functions.nextLeafIndex().call()

        commitment = random_commitment(3000)
        pis = deposit_public_inputs()

        receipt = _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                commitment, DEPOSIT_AMOUNT,
                Web3.to_checksum_address(token_addr),
                MORPHO_PROTOCOL_ID, MOCK_PROOF, pis,
            ),
            deployer_address, deployer_key, label="deposit",
        )

        assert receipt["status"] == 1
        print(f"\n  Deposit gas: {receipt['gasUsed']:,}")

        leaf_after = pm.contract.functions.nextLeafIndex().call()
        assert leaf_after == leaf_before + 1, (
            f"nextLeafIndex should increment: {leaf_before} -> {leaf_after}"
        )

        # Check for LeafInserted event in logs
        leaf_inserted_topic = Web3.keccak(text="LeafInserted(bytes32,uint256,bytes32)")
        found = any(
            log["topics"][0] == leaf_inserted_topic
            for log in receipt["logs"]
            if log["topics"]
        )
        assert found, "LeafInserted event not found in logs"


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestBorrow:
    def test_borrow(self, monad_w3, lifecycle_contracts, deployer_address, deployer_key):
        """Deposit then borrow: verify nullifier is marked used."""
        vault = lifecycle_contracts["vault"]
        pm = lifecycle_contracts["pm"]
        token_addr = lifecycle_contracts["token_address"]

        # Deposit
        c1 = random_commitment(3010)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c1, DEPOSIT_AMOUNT,
                Web3.to_checksum_address(token_addr),
                MORPHO_PROTOCOL_ID, MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit-setup",
        )

        # Borrow
        root = pm.get_root()
        null = random_nullifier(3010)
        new_c = random_commitment(3011)
        b_pis = borrow_public_inputs(
            root, null, new_c, DEPOSIT_AMOUNT // 4, deployer_address,
        )

        receipt = _send_with_estimate(
            monad_w3,
            vault.contract.functions.borrow(MOCK_PROOF, b_pis),
            deployer_address, deployer_key, label="borrow",
        )

        assert receipt["status"] == 1
        print(f"\n  Borrow gas: {receipt['gasUsed']:,}")

        # Verify nullifier is marked
        is_used = pm.contract.functions.usedNullifiers(null).call()
        assert is_used, "Nullifier should be marked as used after borrow"


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestFullCycle:
    def test_full_cycle(self, monad_w3, lifecycle_contracts, deployer_address, deployer_key):
        """Full lifecycle: deposit -> borrow -> repay -> withdraw."""
        vault = lifecycle_contracts["vault"]
        pm = lifecycle_contracts["pm"]
        token_addr = lifecycle_contracts["token_address"]
        cs_token = Web3.to_checksum_address(token_addr)

        # 1. Deposit
        c1 = random_commitment(3020)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                c1, DEPOSIT_AMOUNT, cs_token,
                MORPHO_PROTOCOL_ID, MOCK_PROOF, deposit_public_inputs(),
            ),
            deployer_address, deployer_key, label="deposit",
        )
        print(f"\n  1. Deposit OK")

        # 2. Borrow
        root1 = pm.get_root()
        null1 = random_nullifier(3020)
        c2 = random_commitment(3021)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.borrow(
                MOCK_PROOF,
                borrow_public_inputs(root1, null1, c2, DEPOSIT_AMOUNT // 4, deployer_address),
            ),
            deployer_address, deployer_key, label="borrow",
        )
        print(f"  2. Borrow OK")

        # 3. Repay
        root2 = pm.get_root()
        null2 = random_nullifier(3021)
        c3 = random_commitment(3022)
        _send_with_estimate(
            monad_w3,
            vault.contract.functions.repay(
                MOCK_PROOF,
                repay_public_inputs(root2, null2, c3),
                DEPOSIT_AMOUNT // 4, cs_token,
            ),
            deployer_address, deployer_key, label="repay",
        )
        print(f"  3. Repay OK")

        # 4. Withdraw
        root3 = pm.get_root()
        null3 = random_nullifier(3022)
        c4 = random_commitment(3023)
        receipt = _send_with_estimate(
            monad_w3,
            vault.contract.functions.withdraw(
                MOCK_PROOF,
                withdraw_public_inputs(root3, null3, c4, DEPOSIT_AMOUNT // 2, deployer_address),
            ),
            deployer_address, deployer_key, label="withdraw",
        )
        print(f"  4. Withdraw OK")

        assert receipt["status"] == 1
        print(f"  Full cycle complete.")


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestMultiDeposit:
    def test_multi_deposit(self, monad_w3, lifecycle_contracts, deployer_address, deployer_key):
        """3 consecutive deposits: verify Merkle root changes each time."""
        vault = lifecycle_contracts["vault"]
        pm = lifecycle_contracts["pm"]
        token_addr = lifecycle_contracts["token_address"]
        cs_token = Web3.to_checksum_address(token_addr)

        roots = [pm.get_root()]

        for i in range(3):
            c = random_commitment(3030 + i)
            _send_with_estimate(
                monad_w3,
                vault.contract.functions.deposit(
                    c, DEPOSIT_AMOUNT, cs_token,
                    MORPHO_PROTOCOL_ID, MOCK_PROOF, deposit_public_inputs(),
                ),
                deployer_address, deployer_key, label=f"deposit-{i}",
            )
            new_root = pm.get_root()
            roots.append(new_root)
            print(f"\n  Deposit {i}: root={new_root.hex()[:16]}...")

        # All roots should be unique
        unique_roots = set(r.hex() for r in roots)
        assert len(unique_roots) == 4, (
            f"Expected 4 unique roots (initial + 3 deposits), got {len(unique_roots)}"
        )


@pytest.mark.skipif(not _has_monad_config(), reason=SKIP_REASON)
class TestEncryptedData:
    def test_encrypted_data(self, monad_w3, lifecycle_contracts, deployer_address, deployer_key):
        """Deposit with encrypted blob: verify EncryptedNoteData event."""
        vault = lifecycle_contracts["vault"]
        token_addr = lifecycle_contracts["token_address"]
        cs_token = Web3.to_checksum_address(token_addr)

        # Generate ECIES keypair for encryption
        _priv_key, pub_key = generate_ecies_keypair()

        commitment = random_commitment(3050)
        pis = deposit_public_inputs()

        # Create encrypted position data
        encrypted_data = make_encrypted_position_data(
            pub_key,
            owner=deployer_address,
            asset=token_addr,
            amount=DEPOSIT_AMOUNT,
        )

        # Use the 7-param deposit (with encryptedData)
        receipt = _send_with_estimate(
            monad_w3,
            vault.contract.functions.deposit(
                commitment, DEPOSIT_AMOUNT, cs_token,
                MORPHO_PROTOCOL_ID, MOCK_PROOF, pis, encrypted_data,
            ),
            deployer_address, deployer_key, label="deposit-encrypted",
        )

        assert receipt["status"] == 1
        print(f"\n  Encrypted deposit gas: {receipt['gasUsed']:,}")

        # Check for EncryptedNoteData event
        encrypted_topic = Web3.keccak(text="EncryptedNoteData(bytes32,bytes)")
        found = any(
            log["topics"][0] == encrypted_topic
            for log in receipt["logs"]
            if log["topics"]
        )
        assert found, "EncryptedNoteData event not found in logs"
