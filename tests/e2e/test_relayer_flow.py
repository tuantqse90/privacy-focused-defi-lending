"""Relayer flow tests — operations routed through Relayer.relay() to the vault."""

from web3 import Web3

from fixtures.notes import (
    MOCK_PROOF,
    borrow_public_inputs,
    deposit_public_inputs,
    random_commitment,
    random_nullifier,
    withdraw_public_inputs,
)
from fixtures.oracle_prices import DEPOSIT_AMOUNT, MORPHO_PROTOCOL_ID
from fixtures.wallets import ALICE, BOB, RELAYER_OPERATOR
from helpers.contract_client import ERC20Client, PMClient, RelayerClient, VaultClient

# Relayer operation type constants (must match Relayer.sol)
OP_BORROW = 1
OP_WITHDRAW = 3


def _deposit_as_alice(vault, pm, token, token_address):
    """Helper: deposit as Alice to create a note."""
    commitment = random_commitment(600)
    pis = deposit_public_inputs()
    vault.deposit(
        commitment, DEPOSIT_AMOUNT, token_address, MORPHO_PROTOCOL_ID,
        MOCK_PROOF, pis, ALICE.address, ALICE.private_key,
    )
    return commitment


class TestRelayBorrow:
    def test_relay_borrow(
        self,
        vault: VaultClient,
        pm: PMClient,
        relayer_contract: RelayerClient,
        token: ERC20Client,
        token_address: str,
    ):
        """Relayer.relay(OP_BORROW) forwards borrow to vault and succeeds."""
        _deposit_as_alice(vault, pm, token, token_address)

        root = pm.get_root()
        nullifier = random_nullifier(600)
        new_commitment = random_commitment(601)
        relay_nonce = Web3.keccak(text="relay-borrow-1")

        pis = borrow_public_inputs(
            root, nullifier, new_commitment, DEPOSIT_AMOUNT // 4, ALICE.address,
        )

        receipt = relayer_contract.relay(
            op_type=OP_BORROW,
            proof=MOCK_PROOF,
            public_inputs=pis,
            relay_nonce=relay_nonce,
            sender=RELAYER_OPERATOR.address,
            sender_key=RELAYER_OPERATOR.private_key,
        )

        assert receipt["status"] == 1
        assert pm.is_nullified(nullifier)
        assert pm.next_leaf_index() == 2  # deposit + borrow


class TestRelayWithdraw:
    def test_relay_withdraw(
        self,
        vault: VaultClient,
        pm: PMClient,
        relayer_contract: RelayerClient,
        token: ERC20Client,
        token_address: str,
    ):
        """Relayer.relay(OP_WITHDRAW) forwards withdraw to vault and succeeds."""
        _deposit_as_alice(vault, pm, token, token_address)

        root = pm.get_root()
        nullifier = random_nullifier(610)
        new_commitment = random_commitment(611)
        relay_nonce = Web3.keccak(text="relay-withdraw-1")

        pis = withdraw_public_inputs(
            root, nullifier, new_commitment, DEPOSIT_AMOUNT // 2, ALICE.address,
        )

        receipt = relayer_contract.relay(
            op_type=OP_WITHDRAW,
            proof=MOCK_PROOF,
            public_inputs=pis,
            relay_nonce=relay_nonce,
            sender=RELAYER_OPERATOR.address,
            sender_key=RELAYER_OPERATOR.private_key,
        )

        assert receipt["status"] == 1
        assert pm.is_nullified(nullifier)


class TestNonceReplayReverts:
    def test_nonce_replay_reverts(
        self,
        vault: VaultClient,
        pm: PMClient,
        relayer_contract: RelayerClient,
        token: ERC20Client,
        token_address: str,
    ):
        """Relaying with a used nonce should revert (receipt status == 0)."""
        _deposit_as_alice(vault, pm, token, token_address)

        root = pm.get_root()
        relay_nonce = Web3.keccak(text="replay-nonce")

        # First relay — succeeds
        nul1 = random_nullifier(620)
        c1 = random_commitment(621)
        pis1 = borrow_public_inputs(root, nul1, c1, DEPOSIT_AMOUNT // 4, ALICE.address)
        receipt1 = relayer_contract.relay(
            OP_BORROW, MOCK_PROOF, pis1, relay_nonce,
            RELAYER_OPERATOR.address, RELAYER_OPERATOR.private_key,
        )
        assert receipt1["status"] == 1

        # Second relay with same nonce — should revert
        root2 = pm.get_root()
        nul2 = random_nullifier(622)
        c2 = random_commitment(623)
        pis2 = borrow_public_inputs(root2, nul2, c2, DEPOSIT_AMOUNT // 4, ALICE.address)
        receipt2 = relayer_contract.relay(
            OP_BORROW, MOCK_PROOF, pis2, relay_nonce,
            RELAYER_OPERATOR.address, RELAYER_OPERATOR.private_key,
        )
        assert receipt2["status"] == 0, "Should revert with RelayNonceAlreadyUsed"


class TestUnauthorizedRelayer:
    def test_unauthorized_relayer(
        self,
        vault: VaultClient,
        pm: PMClient,
        relayer_contract: RelayerClient,
        token: ERC20Client,
        token_address: str,
    ):
        """Non-authorized account cannot relay (receipt status == 0)."""
        _deposit_as_alice(vault, pm, token, token_address)

        root = pm.get_root()
        nul = random_nullifier(630)
        c = random_commitment(631)
        relay_nonce = Web3.keccak(text="unauth-nonce")

        pis = borrow_public_inputs(root, nul, c, DEPOSIT_AMOUNT // 4, ALICE.address)

        # BOB is not authorized as a relayer
        receipt = relayer_contract.relay(
            OP_BORROW, MOCK_PROOF, pis, relay_nonce,
            BOB.address, BOB.private_key,
        )
        assert receipt["status"] == 0, "Should revert with UnauthorizedRelayer"
