use privacy_lib::{
    compute_commitment, compute_owner, compute_nullifier,
    compute_merkle_root,
    ACTION_REPAY, TREE_DEPTH,
};

/// Repay circuit: proves a user can repay debt on their private position.
///
/// The circuit verifies:
///   1. Ownership of the existing note via secret key
///   2. Correct old commitment reconstruction from private note fields
///   3. Merkle inclusion of the old commitment in the state tree
///   4. Correct nullifier derivation (binds key + commitment + repay action)
///   5. Repay amount is valid (non-zero, does not exceed current debt)
///   6. Valid state transition (debt decreases, fee deducted from collateral)
///   7. Correct new commitment for the updated position
///   8. Relayer fee does not exceed the user-specified maximum
///
/// No health factor check needed — repaying always improves health.
///
/// Public input ordering matches PrivacyVault.sol:
///   [0] merkle_root, [1] nullifier, [2] new_commitment,
///   [3] protocol_id (PI_REPAY_PROTOCOL=3), [4] repay_amount,
///   [5] relayer_fee, [6] max_relayer_fee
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
    protocol_id: pub Field,
    repay_amount: pub Field,
    relayer_fee: pub Field,
    max_relayer_fee: pub Field,
) {
    // ── Constraint 1: Ownership (derive owner from secret key) ───────────
    let owner = compute_owner(secret_key);

    // ── Constraint 2: Old commitment reconstruction ──────────────────────
    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);

    // ── Constraint 3: Merkle inclusion proof ─────────────────────────────
    let computed_root = compute_merkle_root(old_commitment, merkle_index, merkle_path);
    assert(computed_root == merkle_root, "Invalid Merkle proof: root mismatch");

    // ── Constraint 4: Nullifier correctness ──────────────────────────────
    let computed_nullifier = compute_nullifier(secret_key, old_commitment, ACTION_REPAY);
    assert(computed_nullifier == nullifier, "Invalid nullifier");

    // ── Constraint 5: Repay bounds ───────────────────────────────────────
    assert(repay_amount != 0, "Repay amount must be non-zero");
    // Cannot repay more than current debt (no overpayment)
    assert(debt.lt(repay_amount) == false, "Repay amount exceeds current debt");

    // ── Constraint 6: State transition ───────────────────────────────────
    let new_debt = debt - repay_amount;
    let new_amount = amount - relayer_fee;

    // ── Constraint 7: New commitment verification ────────────────────────
    let computed_new_commitment = compute_commitment(
        owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce,
    );
    assert(computed_new_commitment == new_commitment, "Invalid new commitment");

    // ── Constraint 8: Fee bounds ─────────────────────────────────────────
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
fn test_repay_valid() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_REPAY};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000; // 10e18
    let debt = 5000000000000000000; // 5e18 existing debt
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let repay_amount = 2000000000000000000; // 2e18
    let relayer_fee = 10000000000000000; // 0.01e18
    let max_relayer_fee = 50000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_REPAY);

    let new_amount = amount - relayer_fee;
    let new_debt = debt - repay_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, protocol, repay_amount,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Repay amount exceeds current debt")]
fn test_repay_overpay_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_REPAY};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 2000000000000000000; // 2e18 debt
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let repay_amount = 5000000000000000000; // 5e18 — exceeds 2e18 debt
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_REPAY);

    // These would underflow in a real scenario, but the assertion fires first
    let new_commitment = 0x1111; // dummy — won't reach this check

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, protocol, repay_amount,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Invalid Merkle proof: root mismatch")]
fn test_repay_wrong_secret_key_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_REPAY};

    let secret_key = 0x1234;
    let wrong_secret_key = 0x5678;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 5000000000000000000;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let repay_amount = 2000000000000000000;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;

    // Build commitment with the real owner — but pass wrong_secret_key to main()
    // which will derive a different owner, producing a different commitment → root mismatch
    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(wrong_secret_key, old_commitment, ACTION_REPAY);

    let new_amount = amount - relayer_fee;
    let new_debt = debt - repay_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        wrong_secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, protocol, repay_amount,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Invalid Merkle proof: root mismatch")]
fn test_repay_bad_merkle_root_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_REPAY};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 5000000000000000000;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let repay_amount = 2000000000000000000;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let wrong_root = 0x9999;
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_REPAY);

    let new_amount = amount - relayer_fee;
    let new_debt = debt - repay_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        wrong_root, nullifier, new_commitment, protocol, repay_amount,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Invalid nullifier")]
fn test_repay_wrong_nullifier_fails() {
    use privacy_lib::{compute_commitment, compute_owner, ACTION_REPAY};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 5000000000000000000;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let repay_amount = 2000000000000000000;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let wrong_nullifier = 0xBAD;

    let new_amount = amount - relayer_fee;
    let new_debt = debt - repay_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, wrong_nullifier, new_commitment, protocol, repay_amount,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Repay amount must be non-zero")]
fn test_repay_zero_amount_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_REPAY};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 5000000000000000000;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let repay_amount: Field = 0;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_REPAY);

    let new_commitment = compute_commitment(owner, asset, amount - relayer_fee, debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, protocol, repay_amount,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Relayer fee exceeds maximum")]
fn test_repay_fee_exceeds_max_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_REPAY};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 5000000000000000000;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let repay_amount = 2000000000000000000;
    let relayer_fee = 100000000000000000; // 0.1e18
    let max_relayer_fee = 50000000000000000; // 0.05e18

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_REPAY);

    let new_amount = amount - relayer_fee;
    let new_debt = debt - repay_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, protocol, repay_amount,
        relayer_fee, max_relayer_fee,
    );
}
