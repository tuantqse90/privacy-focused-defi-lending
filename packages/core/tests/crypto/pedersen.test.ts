import { describe, it, expect } from 'vitest';
import { poseidonHash, hashLeftRight } from '../../src/crypto/pedersen.js';

describe('poseidonHash', () => {
  it('should produce deterministic output for the same input', () => {
    const a = '0x0000000000000000000000000000000000000000000000000000000000000001' as `0x${string}`;
    const result1 = poseidonHash([a]);
    const result2 = poseidonHash([a]);
    expect(result1).toBe(result2);
  });

  it('should produce different outputs for different inputs', () => {
    const a = '0x0000000000000000000000000000000000000000000000000000000000000001' as `0x${string}`;
    const b = '0x0000000000000000000000000000000000000000000000000000000000000002' as `0x${string}`;
    const result1 = poseidonHash([a]);
    const result2 = poseidonHash([b]);
    expect(result1).not.toBe(result2);
  });

  it('should return 0x-prefixed 64-char hex string', () => {
    const a = '0x00000000000000000000000000000000000000000000000000000000deadbeef' as `0x${string}`;
    const result = poseidonHash([a]);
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

  it('should match PoseidonT3 test vector for hash(0, 0)', () => {
    const zero = '0x0000000000000000000000000000000000000000000000000000000000000000' as `0x${string}`;
    const result = hashLeftRight(zero, zero);
    expect(result).toBe('0x2098f5fb9e239eab3ceac3f27b81e481dc3124d55ffed523a839ee8446b64864');
  });

  it('should match PoseidonT3 test vector for hash(1, 2)', () => {
    const one = '0x0000000000000000000000000000000000000000000000000000000000000001' as `0x${string}`;
    const two = '0x0000000000000000000000000000000000000000000000000000000000000002' as `0x${string}`;
    const result = hashLeftRight(one, two);
    expect(result).toBe('0x115cc0f5e7d690413df64c6b9662e9cf2a3617f2743245519e19607a4417189a');
  });
});
