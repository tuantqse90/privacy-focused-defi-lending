use std::hash::poseidon::bn254::{hash_1, hash_2, hash_3, hash_7};

// ──────────────────────────────────────────────────────────────────────────
// Constants
// ──────────────────────────────────────────────────────────────────────────

/// Merkle tree depth (supports 2^20 = 1,048,576 leaves).
pub global TREE_DEPTH: u32 = 20;

/// Scale factor for fixed-point arithmetic (1e18).
pub global SCALE_FACTOR: Field = 1000000000000000000;

/// Action nonce constants — used in nullifier derivation to bind nullifiers to specific actions.
pub global ACTION_BORROW: Field = 1;
pub global ACTION_REPAY: Field = 2;
pub global ACTION_WITHDRAW: Field = 3;
pub global ACTION_LIQUIDATE: Field = 4;

// ──────────────────────────────────────────────────────────────────────────
// Note Commitment
// ──────────────────────────────────────────────────────────────────────────

/// Compute a note commitment from its constituent fields.
///
/// commitment = poseidon([owner, asset, amount, debt, debt_asset, protocol, nonce])
///
/// Uses Poseidon over BN254 (t=8, circomlib-compatible).
pub fn compute_commitment(
    owner: Field,
    asset: Field,
    amount: Field,
    debt: Field,
    debt_asset: Field,
    protocol: Field,
    nonce: Field,
) -> Field {
    hash_7([owner, asset, amount, debt, debt_asset, protocol, nonce])
}

// ──────────────────────────────────────────────────────────────────────────
// Owner Derivation
// ──────────────────────────────────────────────────────────────────────────

/// Derive a public owner identifier from a secret key.
///
/// owner = poseidon([secret_key])
///
/// Uses Poseidon over BN254 (t=2, circomlib-compatible).
pub fn compute_owner(secret_key: Field) -> Field {
    hash_1([secret_key])
}

// ──────────────────────────────────────────────────────────────────────────
// Nullifier Derivation
// ──────────────────────────────────────────────────────────────────────────

/// Compute a nullifier that binds a key, commitment, and action together.
///
/// nullifier = poseidon([key, commitment, action_nonce])
///
/// Uses Poseidon over BN254 (t=4, circomlib-compatible).
/// The action_nonce differentiates nullifiers across operations (borrow, repay, etc.)
/// so the same note can have distinct nullifiers per action type.
pub fn compute_nullifier(key: Field, commitment: Field, action_nonce: Field) -> Field {
    hash_3([key, commitment, action_nonce])
}

// ──────────────────────────────────────────────────────────────────────────
// Merkle Proof Verification
// ──────────────────────────────────────────────────────────────────────────

/// Verify a Merkle inclusion proof and return the computed root.
///
/// Starting from `leaf`, walks up the tree using `path` siblings.
/// Bit `i` of `index` determines whether the current node is the left (0) or right (1)
/// child at level `i`.
///
/// Uses a branchless conditional swap to avoid duplicating hash constraints:
///   bit=0 → (current, sibling), bit=1 → (sibling, current)
/// This halves the Poseidon hash gates vs an if/else branch (1 hash per level, not 2).
///
/// Uses Poseidon over BN254 (t=3, circomlib-compatible) for each tree level.
pub fn compute_merkle_root(leaf: Field, index: Field, path: [Field; 20]) -> Field {
    let index_bits = index.to_le_bits(TREE_DEPTH);
    let mut current = leaf;

    for i in 0..TREE_DEPTH {
        let sibling = path[i];
        // Branchless swap: bit=0 → (current, sibling), bit=1 → (sibling, current)
        let bit = index_bits[i] as Field;
        let left = current + bit * (sibling - current);
        let right = sibling + bit * (current - sibling);
        current = hash_2([left, right]);
    }

    current
}

// ──────────────────────────────────────────────────────────────────────────
// Health Factor Checks
// ──────────────────────────────────────────────────────────────────────────

/// Assert that a position is healthy (collateral value >= required value).
///
/// Checks: collateral * price_c * lt >= debt * price_d * SCALE_FACTOR
///
/// All values use 1e18 fixed-point. `lt` is the liquidation threshold in 1e18 scale
/// (e.g., 0.825e18 for 82.5%).
pub fn assert_health_factor(
    collateral: Field,
    price_c: Field,
    debt: Field,
    price_d: Field,
    lt: Field,
) {
    let collateral_value = collateral * price_c * lt;
    let debt_value = debt * price_d * SCALE_FACTOR;
    assert(collateral_value.lt(debt_value) == false, "Position is unhealthy: health factor below threshold");
}

/// Assert that a position is unhealthy (for liquidation eligibility).
///
/// Checks: collateral * price_c * lt < debt * price_d * SCALE_FACTOR
pub fn assert_unhealthy(
    collateral: Field,
    price_c: Field,
    debt: Field,
    price_d: Field,
    lt: Field,
) {
    let collateral_value = collateral * price_c * lt;
    let debt_value = debt * price_d * SCALE_FACTOR;
    assert(debt_value.lt(collateral_value) | (debt_value == collateral_value) == false, "Position is healthy: cannot liquidate");
}
