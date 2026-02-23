import { describe, it, expect } from 'vitest';
import { pedersenHash, hashLeftRight } from '../../src/crypto/pedersen.js';

describe('pedersenHash (keccak256 placeholder)', () => {
  it('should produce deterministic output for the same input', () => {
    const a = '0x0000000000000000000000000000000000000000000000000000000000000001' as `0x${string}`;
    const result1 = pedersenHash([a]);
    const result2 = pedersenHash([a]);
    expect(result1).toBe(result2);
  });

  it('should produce different outputs for different inputs', () => {
    const a = '0x0000000000000000000000000000000000000000000000000000000000000001' as `0x${string}`;
    const b = '0x0000000000000000000000000000000000000000000000000000000000000002' as `0x${string}`;
    const result1 = pedersenHash([a]);
    const result2 = pedersenHash([b]);
    expect(result1).not.toBe(result2);
  });

  it('should return 0x-prefixed 64-char hex string', () => {
    const a = '0x00000000000000000000000000000000000000000000000000000000deadbeef' as `0x${string}`;
    const result = pedersenHash([a]);
    expect(result).toMatch(/^0x[0-9a-f]{64}$/);
  });
});

describe('hashLeftRight', () => {
  it('should hash two values deterministically', () => {
    const left = '0x0000000000000000000000000000000000000000000000000000000000000001' as `0x${string}`;
    const right = '0x0000000000000000000000000000000000000000000000000000000000000002' as `0x${string}`;
    const r1 = hashLeftRight(left, right);
    const r2 = hashLeftRight(left, right);
    expect(r1).toBe(r2);
    expect(r1).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('should be order-dependent (left != right swap)', () => {
    const a = '0x0000000000000000000000000000000000000000000000000000000000000001' as `0x${string}`;
    const b = '0x0000000000000000000000000000000000000000000000000000000000000002' as `0x${string}`;
    expect(hashLeftRight(a, b)).not.toBe(hashLeftRight(b, a));
  });
});
