use privacy_lib::{
    compute_commitment, compute_owner, compute_nullifier,
    compute_merkle_root, assert_health_factor,
    ACTION_WITHDRAW, TREE_DEPTH,
};

/// Withdraw circuit: proves a user can withdraw collateral from their private position.
///
/// Supports two modes:
///   - **Full withdrawal** (is_full_withdrawal == 1): All collateral withdrawn, debt must be zero,
///     new commitment must be zero (note is fully consumed).
///   - **Partial withdrawal** (is_full_withdrawal == 0): Some collateral withdrawn, health factor
///     must remain above liquidation threshold, new commitment reflects reduced position.
///
/// The circuit verifies:
///   1. Ownership of the existing note via secret key
///   2. Correct old commitment reconstruction from private note fields
///   3. Merkle inclusion of the old commitment in the state tree
///   4. Correct nullifier derivation (binds key + commitment + withdraw action)
///   5. is_full_withdrawal is boolean (0 or 1)
///   6. Valid state transition (collateral decreases by withdraw_amount + relayer_fee)
///   7. Full withdrawal: debt == 0, new_commitment == 0, withdraw_amount + relayer_fee == amount
///   8. Partial withdrawal: health factor check, new commitment verified
///   9. Relayer fee bounds
///  10. Withdraw amount is non-zero
///
/// Public input ordering matches PrivacyVault.sol:
///   [0] merkle_root, [1] nullifier, [2] new_commitment,
///   [3] withdraw_amount (PI_WITHDRAW_AMOUNT), [4] recipient (PI_WITHDRAW_RECIPIENT),
///   [5] protocol_id (PI_WITHDRAW_PROTOCOL),
///   [6] oracle_price_collateral, [7] oracle_price_debt, [8] liquidation_threshold,
///   [9] relayer_fee, [10] max_relayer_fee, [11] is_full_withdrawal
fn main(
    // Private inputs
    secret_key: Field,
    asset: Field,
    amount: Field,
    debt: Field,
    debt_asset: Field,
    protocol: Field,
    nonce: Field,
    merkle_path: [Field; 20],
    merkle_index: Field,
    new_nonce: Field,
    // Public inputs
    merkle_root: pub Field,
    nullifier: pub Field,
    new_commitment: pub Field,
    withdraw_amount: pub Field,
    recipient: pub Field,
    protocol_id: pub Field,
    oracle_price_collateral: pub Field,
    oracle_price_debt: pub Field,
    liquidation_threshold: pub Field,
    relayer_fee: pub Field,
    max_relayer_fee: pub Field,
    is_full_withdrawal: pub Field,
) {
    // Suppress unused variable warning — recipient is validated on-chain
    let _ = recipient;

    // ── Constraint 1: Ownership (derive owner from secret key) ───────────
    let owner = compute_owner(secret_key);

    // ── Constraint 2: Old commitment reconstruction ──────────────────────
    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);

    // ── Constraint 3: Merkle inclusion proof ─────────────────────────────
    let computed_root = compute_merkle_root(old_commitment, merkle_index, merkle_path);
    assert(computed_root == merkle_root, "Invalid Merkle proof: root mismatch");

    // ── Constraint 4: Nullifier correctness ──────────────────────────────
    let computed_nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW);
    assert(computed_nullifier == nullifier, "Invalid nullifier");

    // ── Constraint 5: Boolean check ──────────────────────────────────────
    assert(
        is_full_withdrawal * (is_full_withdrawal - 1) == 0,
        "is_full_withdrawal must be 0 or 1",
    );

    // ── Constraint 6: State transition ───────────────────────────────────
    let new_amount = amount - withdraw_amount - relayer_fee;

    // ── Constraint 10: Non-zero withdrawal ───────────────────────────────
    assert(withdraw_amount != 0, "Withdraw amount must be non-zero");

    // ── Constraint 7: Full withdrawal checks ─────────────────────────────
    if is_full_withdrawal == 1 {
        assert(debt == 0, "Full withdrawal requires zero debt");
        assert(new_commitment == 0, "Full withdrawal must have zero new commitment");
        assert(withdraw_amount + relayer_fee == amount, "Full withdrawal amount mismatch");
    }

    // ── Constraint 8: Partial withdrawal checks ──────────────────────────
    if is_full_withdrawal == 0 {
        // Health factor must remain safe after withdrawal
        assert_health_factor(
            new_amount,
            oracle_price_collateral,
            debt,
            oracle_price_debt,
            liquidation_threshold,
        );

        // New commitment must be correctly computed with reduced amount
        let computed_new_commitment = compute_commitment(
            owner, asset, new_amount, debt, debt_asset, protocol, new_nonce,
        );
        assert(computed_new_commitment == new_commitment, "Invalid new commitment");
    }

    // ── Constraint 9: Fee bounds ─────────────────────────────────────────
    assert(
        max_relayer_fee.lt(relayer_fee) == false,
        "Relayer fee exceeds maximum",
    );

    // ── Protocol match ───────────────────────────────────────────────────
    assert(protocol == protocol_id, "Protocol mismatch");
}

// ──────────────────────────────────────────────────────────────────────────
// Tests
// ──────────────────────────────────────────────────────────────────────────

fn test_merkle_path() -> [Field; 20] {
    [0; 20]
}

fn test_merkle_root(leaf: Field) -> Field {
    use privacy_lib::compute_merkle_root;
    compute_merkle_root(leaf, 0, test_merkle_path())
}

#[test]
fn test_withdraw_partial_valid() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_WITHDRAW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000; // 10e18
    let debt = 2000000000000000000; // 2e18
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let withdraw_amount = 3000000000000000000; // 3e18
    let relayer_fee = 10000000000000000; // 0.01e18
    let max_relayer_fee = 50000000000000000;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW);

    let new_amount = amount - withdraw_amount - relayer_fee;
    let new_commitment = compute_commitment(owner, asset, new_amount, debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, withdraw_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee, 0, // partial
    );
}

#[test]
fn test_withdraw_full_valid() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_WITHDRAW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000; // 10e18
    let debt: Field = 0; // no debt for full withdrawal
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let relayer_fee = 10000000000000000; // 0.01e18
    let max_relayer_fee = 50000000000000000;
    let withdraw_amount = amount - relayer_fee; // withdraw everything minus fee
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, 0, withdraw_amount, // new_commitment = 0 for full
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee, 1, // full withdrawal
    );
}

#[test(should_fail_with = "Full withdrawal requires zero debt")]
fn test_withdraw_full_with_debt_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_WITHDRAW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 1000000000000000000; // has debt — can't fully withdraw
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let withdraw_amount = amount - relayer_fee;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, 0, withdraw_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee, 1,
    );
}

#[test(should_fail_with = "Full withdrawal amount mismatch")]
fn test_withdraw_full_wrong_amount_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_WITHDRAW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let withdraw_amount = 5000000000000000000; // only withdrawing half — mismatch for full
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, 0, withdraw_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee, 1,
    );
}

#[test(should_fail_with = "Full withdrawal must have zero new commitment")]
fn test_withdraw_full_nonzero_commitment_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_WITHDRAW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let withdraw_amount = amount - relayer_fee;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW);

    let nonzero_commitment = 0xBEEF; // should be 0 for full withdrawal

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, nonzero_commitment, withdraw_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee, 1,
    );
}

#[test(should_fail_with = "Position is unhealthy: health factor below threshold")]
fn test_withdraw_partial_unhealthy_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_WITHDRAW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000; // 10e18
    let debt = 5000000000000000000; // 5e18
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let withdraw_amount = 8000000000000000000; // 8e18 — leaves only 2e18 for 5e18 debt
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW);

    let new_amount = amount - withdraw_amount - relayer_fee;
    let new_commitment = compute_commitment(owner, asset, new_amount, debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, withdraw_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee, 0,
    );
}

#[test(should_fail_with = "Invalid Merkle proof: root mismatch")]
fn test_withdraw_wrong_secret_key_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_WITHDRAW};

    let secret_key = 0x1234;
    let wrong_secret_key = 0x5678;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let withdraw_amount = 3000000000000000000;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    // Build commitment with the real owner — but pass wrong_secret_key to main()
    // which will derive a different owner, producing a different commitment → root mismatch
    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(wrong_secret_key, old_commitment, ACTION_WITHDRAW);

    let new_amount = amount - withdraw_amount - relayer_fee;
    let new_commitment = compute_commitment(owner, asset, new_amount, debt, debt_asset, protocol, new_nonce);

    main(
        wrong_secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, withdraw_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee, 0,
    );
}

#[test(should_fail_with = "Withdraw amount must be non-zero")]
fn test_withdraw_zero_amount_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_WITHDRAW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let withdraw_amount: Field = 0;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW);

    let new_amount = amount - withdraw_amount - relayer_fee;
    let new_commitment = compute_commitment(owner, asset, new_amount, debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, withdraw_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee, 0,
    );
}

#[test(should_fail_with = "Relayer fee exceeds maximum")]
fn test_withdraw_fee_exceeds_max_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_WITHDRAW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let withdraw_amount = 3000000000000000000;
    let relayer_fee = 100000000000000000; // 0.1e18
    let max_relayer_fee = 50000000000000000; // 0.05e18
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_WITHDRAW);

    let new_amount = amount - withdraw_amount - relayer_fee;
    let new_commitment = compute_commitment(owner, asset, new_amount, debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, withdraw_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee, 0,
    );
}
