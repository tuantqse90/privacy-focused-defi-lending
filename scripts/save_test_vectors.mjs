/**
 * Save Poseidon test vectors to the shared fixtures file.
 */
import { buildPoseidon } from 'circomlibjs';
import { writeFileSync, mkdirSync } from 'fs';

const poseidon = await buildPoseidon();
const F = poseidon.F;

function toHex(val) {
  return '0x' + F.toObject(val).toString(16).padStart(64, '0');
}

function toDec(val) {
  return F.toObject(val).toString(10);
}

const vectors = {
  field: {
    p: '21888242871839275222246405745257275088548364400416034343698204186575808495617',
    p_hex: '0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001'
  },
  t2: { description: 'poseidon with 1 input (state width t=2) — owner derivation', vectors: [] },
  t3: { description: 'poseidon with 2 inputs (state width t=3) — Merkle tree', vectors: [] },
  t4: { description: 'poseidon with 3 inputs (state width t=4) — nullifier', vectors: [] },
  t8: { description: 'poseidon with 7 inputs (state width t=8) — commitment', vectors: [] }
};

// t=2 vectors
for (const inputs of [[0n], [1n], [42n], [0xabn]]) {
  const result = poseidon(inputs.map(x => F.e(x)));
  vectors.t2.vectors.push({
    inputs: inputs.map(x => '0x' + x.toString(16).padStart(64, '0')),
    output_hex: toHex(result),
    output_dec: toDec(result)
  });
}

// t=3 vectors
for (const inputs of [
  [0n, 0n], [1n, 2n], [0n, 1n], [1n, 0n],
  [0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdefn,
   0xfedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321n],
]) {
  const result = poseidon(inputs.map(x => F.e(x)));
  vectors.t3.vectors.push({
    inputs: inputs.map(x => '0x' + x.toString(16).padStart(64, '0')),
    output_hex: toHex(result),
    output_dec: toDec(result)
  });
}

// t=4 vectors
for (const inputs of [
  [0n, 0n, 0n], [1n, 2n, 3n],
  [0xabn, 0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdefn, 1n],
]) {
  const result = poseidon(inputs.map(x => F.e(x)));
  vectors.t4.vectors.push({
    inputs: inputs.map(x => '0x' + x.toString(16).padStart(64, '0')),
    output_hex: toHex(result),
    output_dec: toDec(result)
  });
}

// t=8 vectors
for (const inputs of [
  [0n, 0n, 0n, 0n, 0n, 0n, 0n],
  [1n, 2n, 3n, 4n, 5n, 6n, 7n],
  [0xabn, 0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaan, 1000n, 0n,
   0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbn, 0n, 42n],
]) {
  const result = poseidon(inputs.map(x => F.e(x)));
  vectors.t8.vectors.push({
    inputs: inputs.map(x => '0x' + x.toString(16).padStart(64, '0')),
    output_hex: toHex(result),
    output_dec: toDec(result)
  });
}

// Merkle zero hashes
const zeroHashes = [];
let currentZero = poseidon([F.e(0n), F.e(0n)]);
zeroHashes.push(toHex(currentZero));
for (let i = 1; i < 20; i++) {
  currentZero = poseidon([currentZero, currentZero]);
  zeroHashes.push(toHex(currentZero));
}
const emptyRoot = poseidon([F.e(BigInt(zeroHashes[19])), F.e(BigInt(zeroHashes[19]))]);
vectors.merkle = {
  description: 'Merkle tree zero hashes and empty root (depth 20)',
  zero_hashes: zeroHashes,
  empty_root: toHex(emptyRoot)
};

mkdirSync('tests/fixtures', { recursive: true });
writeFileSync('tests/fixtures/poseidon_test_vectors.json', JSON.stringify(vectors, null, 2));
console.log('Written to tests/fixtures/poseidon_test_vectors.json');
console.log(`t3 hash(0,0) = ${vectors.t3.vectors[0].output_hex}`);
console.log(`t3 hash(1,2) = ${vectors.t3.vectors[1].output_hex}`);
console.log(`Empty root = ${vectors.merkle.empty_root}`);
