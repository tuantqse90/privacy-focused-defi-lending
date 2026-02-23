import { describe, it, expect } from 'vitest';
import { computeOwner, computeCommitment, computeNullifier } from '../../src/crypto/commitment.js';

const SECRET_KEY = '0x00000000000000000000000000000000000000000000000000000000000000ab' as `0x${string}`;
const ASSET = '0x000000000000000000000000aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as `0x${string}`;
const DEBT_ASSET = '0x000000000000000000000000bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' as `0x${string}`;

describe('computeOwner', () => {
  it('should produce deterministic owner from secret key', () => {
    const owner1 = computeOwner(SECRET_KEY);
    const owner2 = computeOwner(SECRET_KEY);
    expect(owner1).toBe(owner2);
    expect(owner1).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('should produce different owners for different keys', () => {
    const key2 = '0x00000000000000000000000000000000000000000000000000000000000000cd' as `0x${string}`;
    expect(computeOwner(SECRET_KEY)).not.toBe(computeOwner(key2));
  });
});

describe('computeCommitment', () => {
  it('should produce deterministic commitment', () => {
    const owner = computeOwner(SECRET_KEY);
    const params = { owner, asset: ASSET, amount: 1000n, debt: 0n, debtAsset: DEBT_ASSET, protocol: 0, nonce: 42n };
    const c1 = computeCommitment(params);
    const c2 = computeCommitment(params);
    expect(c1).toBe(c2);
    expect(c1).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('should change with different amounts', () => {
    const owner = computeOwner(SECRET_KEY);
    const base = { owner, asset: ASSET, debt: 0n, debtAsset: DEBT_ASSET, protocol: 0, nonce: 42n };
    const c1 = computeCommitment({ ...base, amount: 1000n });
    const c2 = computeCommitment({ ...base, amount: 2000n });
    expect(c1).not.toBe(c2);
  });

  it('should change with different nonces', () => {
    const owner = computeOwner(SECRET_KEY);
    const base = { owner, asset: ASSET, amount: 1000n, debt: 0n, debtAsset: DEBT_ASSET, protocol: 0 };
    const c1 = computeCommitment({ ...base, nonce: 1n });
    const c2 = computeCommitment({ ...base, nonce: 2n });
    expect(c1).not.toBe(c2);
  });
});

describe('computeNullifier', () => {
  it('should produce deterministic nullifier', () => {
    const commitment = '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef' as `0x${string}`;
    const n1 = computeNullifier(SECRET_KEY, commitment, 1n);
    const n2 = computeNullifier(SECRET_KEY, commitment, 1n);
    expect(n1).toBe(n2);
    expect(n1).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('should differ for different action nonces (prevents replay)', () => {
    const commitment = '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef' as `0x${string}`;
    const n1 = computeNullifier(SECRET_KEY, commitment, 1n);
    const n2 = computeNullifier(SECRET_KEY, commitment, 2n);
    expect(n1).not.toBe(n2);
  });
});
