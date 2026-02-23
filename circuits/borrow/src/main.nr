use privacy_lib::{
    compute_commitment, compute_owner, compute_nullifier,
    compute_merkle_root, assert_health_factor,
    ACTION_BORROW, TREE_DEPTH,
};

/// Borrow circuit: proves a user can borrow against their private collateral position.
///
/// The circuit verifies:
///   1. Ownership of the existing note via secret key
///   2. Correct old commitment reconstruction from private note fields
///   3. Merkle inclusion of the old commitment in the state tree
///   4. Correct nullifier derivation (binds key + commitment + borrow action)
///   5. Valid state transition (debt increases, fee deducted from collateral)
///   6. Correct new commitment for the updated position
///   7. Health factor remains above the liquidation threshold after borrowing
///   8. Relayer fee does not exceed the user-specified maximum
///   9. Protocol ID in private note matches the public protocol ID
///
/// Private inputs (note fields + Merkle proof data):
///   - secret_key: User's secret key (proves ownership)
///   - owner: Derived owner = hash(secret_key)
///   - asset: Collateral token address as field
///   - amount: Current collateral amount in the note
///   - debt: Current debt amount in the note
///   - debt_asset: Debt token address as field
///   - protocol: Lending protocol identifier
///   - nonce: Current note nonce
///   - merkle_path: Sibling hashes along the Merkle path (20 levels)
///   - merkle_index: Leaf index in the Merkle tree
///   - new_nonce: Fresh nonce for the new note commitment
///
/// Public inputs (verified on-chain by PrivacyVault):
///   - merkle_root: Expected Merkle root (index 0)
///   - nullifier: Nullifier of the consumed note (index 1)
///   - new_commitment: Commitment of the new note (index 2)
///   - borrow_amount: Amount being borrowed (index 3)
///   - recipient: Address to receive borrowed tokens (index 4)
///   - protocol_id: Lending protocol identifier (index 5)
///   - oracle_price_collateral: Oracle price of collateral asset (index 6)
///   - oracle_price_debt: Oracle price of debt asset (index 7)
///   - liquidation_threshold: LT in 1e18 scale (index 8)
///   - relayer_fee: Fee deducted from collateral for the relayer (index 9)
///   - max_relayer_fee: User's maximum acceptable relayer fee (index 10)
fn main(
    // Private inputs
    secret_key: Field,
    owner: Field,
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
    borrow_amount: pub Field,
    recipient: pub Field,
    protocol_id: pub Field,
    oracle_price_collateral: pub Field,
    oracle_price_debt: pub Field,
    liquidation_threshold: pub Field,
    relayer_fee: pub Field,
    max_relayer_fee: pub Field,
) {
    // Suppress unused variable warning — recipient is a public input validated on-chain
    let _ = recipient;

    // ── Constraint 1: Ownership ──────────────────────────────────────────
    let derived_owner = compute_owner(secret_key);
    assert(derived_owner == owner, "Invalid owner: secret key does not match");

    // ── Constraint 2: Old commitment reconstruction ──────────────────────
    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);

    // ── Constraint 3: Merkle inclusion proof ─────────────────────────────
    let computed_root = compute_merkle_root(old_commitment, merkle_index, merkle_path);
    assert(computed_root == merkle_root, "Invalid Merkle proof: root mismatch");

    // ── Constraint 4: Nullifier correctness ──────────────────────────────
    let computed_nullifier = compute_nullifier(secret_key, old_commitment, ACTION_BORROW);
    assert(computed_nullifier == nullifier, "Invalid nullifier");

    // ── Constraint 5: State transition ───────────────────────────────────
    assert(borrow_amount != 0, "Borrow amount must be non-zero");
    let new_debt = debt + borrow_amount;
    let new_amount = amount - relayer_fee;

    // ── Constraint 6: New commitment verification ────────────────────────
    let computed_new_commitment = compute_commitment(
        owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce,
    );
    assert(computed_new_commitment == new_commitment, "Invalid new commitment");

    // ── Constraint 7: Health factor check ────────────────────────────────
    assert_health_factor(
        new_amount,
        oracle_price_collateral,
        new_debt,
        oracle_price_debt,
        liquidation_threshold,
    );

    // ── Constraint 8: Fee bounds ─────────────────────────────────────────
    assert(
        max_relayer_fee.lt(relayer_fee) == false,
        "Relayer fee exceeds maximum",
    );

    // ── Constraint 9: Protocol match ─────────────────────────────────────
    assert(protocol == protocol_id, "Protocol mismatch");
}

// ──────────────────────────────────────────────────────────────────────────
// Tests
// ──────────────────────────────────────────────────────────────────────────

/// Helper: build a trivial Merkle path where all siblings are zero.
/// The root is computed by hashing the leaf up through 20 levels of zero siblings.
fn test_merkle_path() -> [Field; 20] {
    [0; 20]
}

/// Helper: compute a Merkle root from a leaf at index 0 with all-zero siblings.
fn test_merkle_root(leaf: Field) -> Field {
    use privacy_lib::compute_merkle_root;
    compute_merkle_root(leaf, 0, test_merkle_path())
}

#[test]
fn test_borrow_valid() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_BORROW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000; // 10e18
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let borrow_amount = 2000000000000000000; // 2e18
    let relayer_fee = 10000000000000000; // 0.01e18
    let max_relayer_fee = 50000000000000000; // 0.05e18
    let oracle_price_collateral = 1000000000000000000; // 1e18
    let oracle_price_debt = 1000000000000000000; // 1e18
    let liquidation_threshold = 825000000000000000; // 0.825e18

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_BORROW);

    let new_amount = amount - relayer_fee;
    let new_debt = debt + borrow_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, borrow_amount,
        0x7777, // recipient
        protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Invalid owner: secret key does not match")]
fn test_borrow_wrong_owner_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_BORROW};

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
    let borrow_amount = 2000000000000000000;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(wrong_secret_key, old_commitment, ACTION_BORROW);

    let new_amount = amount - relayer_fee;
    let new_debt = debt + borrow_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        wrong_secret_key, owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, borrow_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Invalid Merkle proof: root mismatch")]
fn test_borrow_bad_merkle_root_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_BORROW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let borrow_amount = 2000000000000000000;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let wrong_root = 0x9999;
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_BORROW);

    let new_amount = amount - relayer_fee;
    let new_debt = debt + borrow_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        wrong_root, nullifier, new_commitment, borrow_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Invalid nullifier")]
fn test_borrow_wrong_nullifier_fails() {
    use privacy_lib::{compute_commitment, compute_owner, ACTION_BORROW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let borrow_amount = 2000000000000000000;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let wrong_nullifier = 0xBAD;

    let new_amount = amount - relayer_fee;
    let new_debt = debt + borrow_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, wrong_nullifier, new_commitment, borrow_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Invalid new commitment")]
fn test_borrow_wrong_new_commitment_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_BORROW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let borrow_amount = 2000000000000000000;
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_BORROW);
    let wrong_new_commitment = 0xBAD;

    main(
        secret_key, owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, wrong_new_commitment, borrow_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Position is unhealthy: health factor below threshold")]
fn test_borrow_health_factor_too_low_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_BORROW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000; // 10e18 collateral
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let borrow_amount = 9000000000000000000; // 9e18 — way too much debt
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000; // 82.5%

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_BORROW);

    let new_amount = amount - relayer_fee;
    let new_debt = debt + borrow_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, borrow_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Relayer fee exceeds maximum")]
fn test_borrow_fee_exceeds_max_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_BORROW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let borrow_amount = 2000000000000000000;
    let relayer_fee = 100000000000000000; // 0.1e18
    let max_relayer_fee = 50000000000000000; // 0.05e18 — less than actual fee
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_BORROW);

    let new_amount = amount - relayer_fee;
    let new_debt = debt + borrow_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, borrow_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee,
    );
}

#[test(should_fail_with = "Borrow amount must be non-zero")]
fn test_borrow_zero_amount_fails() {
    use privacy_lib::{compute_commitment, compute_owner, compute_nullifier, ACTION_BORROW};

    let secret_key = 0x1234;
    let owner = compute_owner(secret_key);
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt: Field = 0;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let borrow_amount: Field = 0; // zero!
    let relayer_fee = 10000000000000000;
    let max_relayer_fee = 50000000000000000;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(secret_key, old_commitment, ACTION_BORROW);

    let new_amount = amount - relayer_fee;
    let new_debt = debt + borrow_amount;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        secret_key, owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, new_nonce,
        merkle_root, nullifier, new_commitment, borrow_amount,
        0x7777, protocol,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        relayer_fee, max_relayer_fee,
    );
}
