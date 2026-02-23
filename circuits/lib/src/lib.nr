use std::hash::pedersen_hash;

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
/// commitment = pedersen_hash([owner, asset, amount, debt, debt_asset, protocol, nonce])
pub fn compute_commitment(
    owner: Field,
    asset: Field,
    amount: Field,
    debt: Field,
    debt_asset: Field,
    protocol: Field,
    nonce: Field,
) -> Field {
    pedersen_hash([owner, asset, amount, debt, debt_asset, protocol, nonce])
}

// ──────────────────────────────────────────────────────────────────────────
// Owner Derivation
// ──────────────────────────────────────────────────────────────────────────

/// Derive a public owner identifier from a secret key.
///
/// owner = pedersen_hash([secret_key])
pub fn compute_owner(secret_key: Field) -> Field {
    pedersen_hash([secret_key])
}

// ──────────────────────────────────────────────────────────────────────────
// Nullifier Derivation
// ──────────────────────────────────────────────────────────────────────────

/// Compute a nullifier that binds a key, commitment, and action together.
///
/// nullifier = pedersen_hash([key, commitment, action_nonce])
///
/// The action_nonce differentiates nullifiers across operations (borrow, repay, etc.)
/// so the same note can have distinct nullifiers per action type.
pub fn compute_nullifier(key: Field, commitment: Field, action_nonce: Field) -> Field {
    pedersen_hash([key, commitment, action_nonce])
}

// ──────────────────────────────────────────────────────────────────────────
// Merkle Proof Verification
// ──────────────────────────────────────────────────────────────────────────

/// Verify a Merkle inclusion proof and return the computed root.
///
/// Starting from `leaf`, walks up the tree using `path` siblings.
/// Bit `i` of `index` determines whether the current node is the left (0) or right (1)
/// child at level `i`.
pub fn compute_merkle_root(leaf: Field, index: Field, path: [Field; 20]) -> Field {
    let index_bits = index.to_le_bits(TREE_DEPTH);
    let mut current = leaf;

    for i in 0..TREE_DEPTH {
        let sibling = path[i];
        if index_bits[i] == 0 {
            // Current node is the left child
            current = pedersen_hash([current, sibling]);
        } else {
            // Current node is the right child
            current = pedersen_hash([sibling, current]);
        }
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
