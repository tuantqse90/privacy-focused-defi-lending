use privacy_lib::{
    compute_commitment, compute_nullifier, compute_merkle_root,
    assert_unhealthy,
    ACTION_LIQUIDATE, SCALE_FACTOR, TREE_DEPTH,
};

/// Liquidate circuit: proves a position is unhealthy and can be partially liquidated.
///
/// Unlike other circuits, liquidation uses a `liquidation_key` instead of the borrower's
/// `secret_key`. This allows authorized liquidators to prove a position is unhealthy
/// without knowing the position owner's secret key.
///
/// The circuit uses a division-free seized collateral calculation:
///   Instead of: seized = (debt_to_cover * price_d * (1e18 + bonus)) / price_c
///   Verifies:   seized * price_c == debt_to_cover * price_d * (SCALE_FACTOR + bonus)
///   The actual `seized` value is computed off-chain and provided as a private witness.
///
/// The circuit verifies:
///   1. Correct old commitment reconstruction from private note fields
///   2. Merkle inclusion of the old commitment in the state tree
///   3. Correct nullifier derivation (binds liquidation_key + commitment + liquidate action)
///   4. Position is unhealthy (collateral value < required value)
///   5. Close factor: debt_to_cover does not exceed allowed fraction of total debt
///   6. Seized collateral calculation (division-free verification)
///   7. Seized amount does not exceed total collateral
///   8. Public seized matches private seized (liquidation_amount == seized)
///   9. Valid state transition (collateral and debt both decrease)
///  10. Correct new commitment for the residual position
///
/// Public input ordering matches PrivacyVault.sol:
///   [0] merkle_root, [1] nullifier, [2] new_commitment,
///   [3] liquidation_amount (PI_LIQ_COLLATERAL), [4] debt_to_cover (PI_LIQ_DEBT),
///   [5] protocol_id (PI_LIQ_PROTOCOL), [6] liquidator_address (PI_LIQ_LIQUIDATOR),
///   [7] oracle_price_collateral, [8] oracle_price_debt, [9] liquidation_threshold,
///   [10] liquidation_bonus, [11] close_factor
fn main(
    // Private inputs
    owner: Field,
    asset: Field,
    amount: Field,
    debt: Field,
    debt_asset: Field,
    protocol: Field,
    nonce: Field,
    merkle_path: [Field; 20],
    merkle_index: Field,
    liquidation_key: Field,
    seized: Field,
    new_nonce: Field,
    // Public inputs
    merkle_root: pub Field,
    nullifier: pub Field,
    new_commitment: pub Field,
    liquidation_amount: pub Field,
    debt_to_cover: pub Field,
    protocol_id: pub Field,
    liquidator_address: pub Field,
    oracle_price_collateral: pub Field,
    oracle_price_debt: pub Field,
    liquidation_threshold: pub Field,
    liquidation_bonus: pub Field,
    close_factor: pub Field,
) {
    // Suppress unused variable warning — liquidator_address is validated on-chain
    let _ = liquidator_address;

    // ── Constraint 1: Old commitment reconstruction ──────────────────────
    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);

    // ── Constraint 2: Merkle inclusion proof ─────────────────────────────
    let computed_root = compute_merkle_root(old_commitment, merkle_index, merkle_path);
    assert(computed_root == merkle_root, "Invalid Merkle proof: root mismatch");

    // ── Constraint 3: Nullifier correctness ──────────────────────────────
    // Uses liquidation_key instead of owner's secret_key
    let computed_nullifier = compute_nullifier(liquidation_key, old_commitment, ACTION_LIQUIDATE);
    assert(computed_nullifier == nullifier, "Invalid nullifier");

    // ── Constraint 4: Position is unhealthy ──────────────────────────────
    assert_unhealthy(
        amount,
        oracle_price_collateral,
        debt,
        oracle_price_debt,
        liquidation_threshold,
    );

    // ── Constraint 5: Close factor check ─────────────────────────────────
    // debt_to_cover must not exceed the allowed fraction of total debt
    // debt_to_cover * SCALE_FACTOR <= debt * close_factor
    assert(debt_to_cover != 0, "Debt to cover must be non-zero");
    let max_coverable = debt * close_factor;
    let cover_scaled = debt_to_cover * SCALE_FACTOR;
    assert(
        max_coverable.lt(cover_scaled) == false,
        "Exceeds close factor: too much debt covered",
    );

    // ── Constraint 6: Seized collateral calculation (division-free) ──────
    // seized * price_c == debt_to_cover * price_d * (SCALE_FACTOR + bonus)
    let left = seized * oracle_price_collateral;
    let right = debt_to_cover * oracle_price_debt * (SCALE_FACTOR + liquidation_bonus);
    assert(left == right, "Invalid seized collateral calculation");

    // ── Constraint 7: Seized bounds ──────────────────────────────────────
    assert(
        amount.lt(seized) == false,
        "Seized collateral exceeds total collateral",
    );

    // ── Constraint 8: Public match ───────────────────────────────────────
    assert(seized == liquidation_amount, "Seized amount mismatch with public input");

    // ── Constraint 9: State transition ───────────────────────────────────
    let new_amount = amount - seized;
    let new_debt = debt - debt_to_cover;

    // ── Constraint 10: New commitment verification ───────────────────────
    let computed_new_commitment = compute_commitment(
        owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce,
    );
    assert(computed_new_commitment == new_commitment, "Invalid new commitment");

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
fn test_liquidate_valid() {
    use privacy_lib::{compute_commitment, compute_nullifier, ACTION_LIQUIDATE, SCALE_FACTOR};

    let owner = 0xAAAA;
    let asset = 0xdead;
    let amount = 10000000000000000000; // 10e18 collateral
    let debt = 15000000000000000000; // 15e18 debt — position is unhealthy
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let liquidation_key = 0x9999;
    let oracle_price_collateral = 1000000000000000000; // 1e18
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000; // 0.825e18
    let liquidation_bonus = 50000000000000000; // 0.05e18 (5%)
    let close_factor = 500000000000000000; // 0.5e18 (50%)
    let debt_to_cover = 5000000000000000000; // 5e18

    // seized = debt_to_cover * price_d * (SCALE_FACTOR + bonus) / price_c
    // = 5e18 * 1e18 * (1e18 + 0.05e18) / 1e18 = 5.25e18
    let seized = 5250000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(liquidation_key, old_commitment, ACTION_LIQUIDATE);

    let new_amount = amount - seized;
    let new_debt = debt - debt_to_cover;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, liquidation_key, seized, new_nonce,
        merkle_root, nullifier, new_commitment, seized, debt_to_cover,
        protocol, 0x7777, // liquidator_address
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        liquidation_bonus, close_factor,
    );
}

#[test(should_fail_with = "Position is healthy: cannot liquidate")]
fn test_liquidate_healthy_position_fails() {
    use privacy_lib::{compute_commitment, compute_nullifier, ACTION_LIQUIDATE, SCALE_FACTOR};

    let owner = 0xAAAA;
    let asset = 0xdead;
    let amount = 10000000000000000000; // 10e18 collateral
    let debt = 2000000000000000000; // 2e18 debt — position is healthy
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let liquidation_key = 0x9999;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;
    let liquidation_bonus = 50000000000000000;
    let close_factor = 500000000000000000;
    let debt_to_cover = 1000000000000000000;
    let seized = 1050000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(liquidation_key, old_commitment, ACTION_LIQUIDATE);

    let new_amount = amount - seized;
    let new_debt = debt - debt_to_cover;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, liquidation_key, seized, new_nonce,
        merkle_root, nullifier, new_commitment, seized, debt_to_cover,
        protocol, 0x7777,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        liquidation_bonus, close_factor,
    );
}

#[test(should_fail_with = "Exceeds close factor: too much debt covered")]
fn test_liquidate_exceeds_close_factor_fails() {
    use privacy_lib::{compute_commitment, compute_nullifier, ACTION_LIQUIDATE, SCALE_FACTOR};

    let owner = 0xAAAA;
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 15000000000000000000; // 15e18 unhealthy
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let liquidation_key = 0x9999;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;
    let liquidation_bonus = 50000000000000000;
    let close_factor = 500000000000000000; // 50%
    let debt_to_cover = 10000000000000000000; // 10e18 — exceeds 50% of 15e18

    // seized calculation for the claimed debt_to_cover
    let seized = 10500000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(liquidation_key, old_commitment, ACTION_LIQUIDATE);

    let new_amount = amount - seized;
    let new_debt = debt - debt_to_cover;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, liquidation_key, seized, new_nonce,
        merkle_root, nullifier, new_commitment, seized, debt_to_cover,
        protocol, 0x7777,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        liquidation_bonus, close_factor,
    );
}

#[test(should_fail_with = "Invalid seized collateral calculation")]
fn test_liquidate_wrong_seized_calc_fails() {
    use privacy_lib::{compute_commitment, compute_nullifier, ACTION_LIQUIDATE, SCALE_FACTOR};

    let owner = 0xAAAA;
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 15000000000000000000;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let liquidation_key = 0x9999;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;
    let liquidation_bonus = 50000000000000000;
    let close_factor = 500000000000000000;
    let debt_to_cover = 5000000000000000000;
    let seized = 6000000000000000000; // wrong! should be 5.25e18

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(liquidation_key, old_commitment, ACTION_LIQUIDATE);

    let new_amount = amount - seized;
    let new_debt = debt - debt_to_cover;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, liquidation_key, seized, new_nonce,
        merkle_root, nullifier, new_commitment, seized, debt_to_cover,
        protocol, 0x7777,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        liquidation_bonus, close_factor,
    );
}

#[test(should_fail_with = "Seized collateral exceeds total collateral")]
fn test_liquidate_seized_exceeds_collateral_fails() {
    use privacy_lib::{compute_commitment, compute_nullifier, ACTION_LIQUIDATE, SCALE_FACTOR};

    let owner = 0xAAAA;
    let asset = 0xdead;
    let amount = 3000000000000000000; // 3e18 — small collateral
    let debt = 15000000000000000000; // 15e18 — very unhealthy
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let liquidation_key = 0x9999;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;
    let liquidation_bonus = 50000000000000000;
    let close_factor = 500000000000000000;
    let debt_to_cover = 5000000000000000000;
    let seized = 5250000000000000000; // 5.25e18 > 3e18 collateral

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(liquidation_key, old_commitment, ACTION_LIQUIDATE);

    // Can't compute valid new_commitment since seized > amount would underflow
    let new_commitment = 0x1111; // dummy

    main(
        owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, liquidation_key, seized, new_nonce,
        merkle_root, nullifier, new_commitment, seized, debt_to_cover,
        protocol, 0x7777,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        liquidation_bonus, close_factor,
    );
}

#[test(should_fail_with = "Invalid Merkle proof: root mismatch")]
fn test_liquidate_bad_merkle_root_fails() {
    use privacy_lib::{compute_commitment, compute_nullifier, ACTION_LIQUIDATE, SCALE_FACTOR};

    let owner = 0xAAAA;
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 15000000000000000000;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let liquidation_key = 0x9999;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;
    let liquidation_bonus = 50000000000000000;
    let close_factor = 500000000000000000;
    let debt_to_cover = 5000000000000000000;
    let seized = 5250000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let wrong_root = 0x9999;
    let nullifier = compute_nullifier(liquidation_key, old_commitment, ACTION_LIQUIDATE);

    let new_amount = amount - seized;
    let new_debt = debt - debt_to_cover;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, liquidation_key, seized, new_nonce,
        wrong_root, nullifier, new_commitment, seized, debt_to_cover,
        protocol, 0x7777,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        liquidation_bonus, close_factor,
    );
}

#[test(should_fail_with = "Invalid nullifier")]
fn test_liquidate_wrong_nullifier_fails() {
    use privacy_lib::{compute_commitment, ACTION_LIQUIDATE, SCALE_FACTOR};

    let owner = 0xAAAA;
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 15000000000000000000;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let liquidation_key = 0x9999;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;
    let liquidation_bonus = 50000000000000000;
    let close_factor = 500000000000000000;
    let debt_to_cover = 5000000000000000000;
    let seized = 5250000000000000000;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let wrong_nullifier = 0xBAD;

    let new_amount = amount - seized;
    let new_debt = debt - debt_to_cover;
    let new_commitment = compute_commitment(owner, asset, new_amount, new_debt, debt_asset, protocol, new_nonce);

    main(
        owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, liquidation_key, seized, new_nonce,
        merkle_root, wrong_nullifier, new_commitment, seized, debt_to_cover,
        protocol, 0x7777,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        liquidation_bonus, close_factor,
    );
}

#[test(should_fail_with = "Debt to cover must be non-zero")]
fn test_liquidate_zero_debt_to_cover_fails() {
    use privacy_lib::{compute_commitment, compute_nullifier, ACTION_LIQUIDATE, SCALE_FACTOR};

    let owner = 0xAAAA;
    let asset = 0xdead;
    let amount = 10000000000000000000;
    let debt = 15000000000000000000;
    let debt_asset = 0xbeef;
    let protocol = 1;
    let nonce = 0xabcd;
    let new_nonce = 0xef01;
    let liquidation_key = 0x9999;
    let oracle_price_collateral = 1000000000000000000;
    let oracle_price_debt = 1000000000000000000;
    let liquidation_threshold = 825000000000000000;
    let liquidation_bonus = 50000000000000000;
    let close_factor = 500000000000000000;
    let debt_to_cover: Field = 0;
    let seized: Field = 0;

    let old_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce);
    let merkle_root = test_merkle_root(old_commitment);
    let nullifier = compute_nullifier(liquidation_key, old_commitment, ACTION_LIQUIDATE);

    let new_commitment = compute_commitment(owner, asset, amount, debt, debt_asset, protocol, new_nonce);

    main(
        owner, asset, amount, debt, debt_asset, protocol, nonce,
        test_merkle_path(), 0, liquidation_key, seized, new_nonce,
        merkle_root, nullifier, new_commitment, seized, debt_to_cover,
        protocol, 0x7777,
        oracle_price_collateral, oracle_price_debt, liquidation_threshold,
        liquidation_bonus, close_factor,
    );
}
