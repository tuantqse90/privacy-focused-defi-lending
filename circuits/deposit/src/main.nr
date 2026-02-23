use privacy_lib::compute_commitment;

/// Deposit circuit: proves a note commitment is well-formed and matches public deposit parameters.
///
/// Private inputs:
///   - owner: Hash of user's secret key
///   - nonce: Random nonce for uniqueness
///
/// Public inputs:
///   - commitment: The note commitment to verify
///   - amount: Deposit amount (publicly visible in token transfer)
///   - asset: Token address encoded as field element
///   - protocol: Lending protocol identifier
fn main(
    // Private inputs
    owner: Field,
    nonce: Field,
    // Public inputs
    commitment: pub Field,
    amount: pub Field,
    asset: pub Field,
    protocol: pub Field,
) {
    // Constraint 1: Commitment is correctly computed
    // For a deposit, debt = 0 and debtAsset = 0
    let computed = compute_commitment(owner, asset, amount, 0, 0, protocol, nonce);
    assert(computed == commitment, "Invalid commitment: does not match inputs");

    // Constraint 2: Amount must be positive
    assert(amount != 0, "Amount must be non-zero");
}

#[test]
fn test_deposit_valid_commitment() {
    use privacy_lib::compute_commitment;

    let owner = 0x1234;
    let nonce = 0xabcd;
    let amount = 1000000000000000000; // 1e18
    let asset = 0xdead;
    let protocol = 0;

    let commitment = compute_commitment(owner, asset, amount, 0, 0, protocol, nonce);

    main(owner, nonce, commitment, amount, asset, protocol);
}

#[test(should_fail_with = "Invalid commitment: does not match inputs")]
fn test_deposit_wrong_commitment_fails() {
    let owner = 0x1234;
    let nonce = 0xabcd;
    let amount = 1000000000000000000;
    let asset = 0xdead;
    let protocol = 0;

    let wrong_commitment = 0x9999;

    main(owner, nonce, wrong_commitment, amount, asset, protocol);
}

#[test(should_fail_with = "Amount must be non-zero")]
fn test_deposit_zero_amount_fails() {
    use privacy_lib::compute_commitment;

    let owner = 0x1234;
    let nonce = 0xabcd;
    let amount = 0;
    let asset = 0xdead;
    let protocol = 0;

    let commitment = compute_commitment(owner, asset, amount, 0, 0, protocol, nonce);

    main(owner, nonce, commitment, amount, asset, protocol);
}

#[test]
fn test_deposit_different_nonce_different_commitment() {
    use privacy_lib::compute_commitment;

    let owner = 0x1234;
    let amount = 1000000000000000000;
    let asset = 0xdead;
    let protocol = 0;

    let commitment1 = compute_commitment(owner, asset, amount, 0, 0, protocol, 0x1111);
    let commitment2 = compute_commitment(owner, asset, amount, 0, 0, protocol, 0x2222);

    assert(commitment1 != commitment2, "Different nonces should produce different commitments");
}
