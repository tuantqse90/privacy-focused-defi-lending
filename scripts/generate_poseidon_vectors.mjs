/**
 * Generate Poseidon test vectors and extract constants from circomlibjs.
 * These are the single source of truth for all implementations.
 */
import { buildPoseidon } from 'circomlibjs';

const poseidon = await buildPoseidon();
const F = poseidon.F;

function toHex(val) {
  return '0x' + F.toObject(val).toString(16).padStart(64, '0');
}

function toDec(val) {
  return F.toObject(val).toString(10);
}

// Generate test vectors
const vectors = {
  field: {
    p: '21888242871839275222246405745257275088548364400416034343698204186575808495617',
    p_hex: '0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001'
  },
  t2: {
    description: 'poseidon with 1 input (state width t=2)',
    vectors: []
  },
  t3: {
    description: 'poseidon with 2 inputs (state width t=3) — used for Merkle tree',
    vectors: []
  },
  t4: {
    description: 'poseidon with 3 inputs (state width t=4) — used for nullifier',
    vectors: []
  },
  t8: {
    description: 'poseidon with 7 inputs (state width t=8) — used for commitment',
    vectors: []
  }
};

// t=2 vectors (1 input) — for owner derivation
const t2_inputs = [
  [0n],
  [1n],
  [42n],
  [0xabn],  // SECRET_KEY from commitment.test.ts
];
for (const inputs of t2_inputs) {
  const result = poseidon(inputs.map(x => F.e(x)));
  vectors.t2.vectors.push({
    inputs: inputs.map(x => '0x' + x.toString(16).padStart(64, '0')),
    output_hex: toHex(result),
    output_dec: toDec(result)
  });
}

// t=3 vectors (2 inputs) — for Merkle tree
const t3_inputs = [
  [0n, 0n],
  [1n, 2n],
  [0n, 1n],
  [1n, 0n],
  // Realistic 32-byte values for Merkle tree consistency
  [0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdefn,
   0xfedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321n],
];
for (const inputs of t3_inputs) {
  const result = poseidon(inputs.map(x => F.e(x)));
  vectors.t3.vectors.push({
    inputs: inputs.map(x => '0x' + x.toString(16).padStart(64, '0')),
    output_hex: toHex(result),
    output_dec: toDec(result)
  });
}

// t=4 vectors (3 inputs) — for nullifier
const t4_inputs = [
  [0n, 0n, 0n],
  [1n, 2n, 3n],
  // Realistic: key, commitment, action_nonce
  [0xabn, 0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdefn, 1n],
];
for (const inputs of t4_inputs) {
  const result = poseidon(inputs.map(x => F.e(x)));
  vectors.t4.vectors.push({
    inputs: inputs.map(x => '0x' + x.toString(16).padStart(64, '0')),
    output_hex: toHex(result),
    output_dec: toDec(result)
  });
}

// t=8 vectors (7 inputs) — for commitment
const t8_inputs = [
  [0n, 0n, 0n, 0n, 0n, 0n, 0n],
  [1n, 2n, 3n, 4n, 5n, 6n, 7n],
  // Realistic: owner, asset, amount, debt, debt_asset, protocol, nonce
  [
    0xabn,
    0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaan,
    1000n,
    0n,
    0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbn,
    0n,
    42n
  ],
];
for (const inputs of t8_inputs) {
  const result = poseidon(inputs.map(x => F.e(x)));
  vectors.t8.vectors.push({
    inputs: inputs.map(x => '0x' + x.toString(16).padStart(64, '0')),
    output_hex: toHex(result),
    output_dec: toDec(result)
  });
}

// Also compute the zero hashes chain (for Merkle tree initialization)
const zeroHashes = [];
let currentZero = poseidon([F.e(0n), F.e(0n)]);
zeroHashes.push(toHex(currentZero));
for (let i = 1; i < 20; i++) {
  currentZero = poseidon([currentZero, currentZero]);
  zeroHashes.push(toHex(currentZero));
}

// Compute the empty tree root: hash(zeroHashes[19], zeroHashes[19])
const emptyRoot = poseidon([F.e(BigInt(zeroHashes[19])), F.e(BigInt(zeroHashes[19]))]);
vectors.merkle = {
  description: 'Merkle tree zero hashes and empty root (depth 20)',
  zero_hashes: zeroHashes,
  empty_root: toHex(emptyRoot)
};

console.log(JSON.stringify(vectors, null, 2));
