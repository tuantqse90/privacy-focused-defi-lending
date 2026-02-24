import { describe, it, expect } from 'vitest';
import { poseidon, poseidonHash } from '../poseidon.js';

describe('poseidon (bigint API)', () => {
  // t=2 (1 input) — owner derivation
  describe('t=2 (1 input)', () => {
    it('poseidon([0]) matches circomlibjs vector', () => {
      expect(poseidon([0n])).toBe(
        0x2a09a9fd93c590c26b91effbb2499f07e8f7aa12e2b4940a3aed2411cb65e11cn,
      );
    });

    it('poseidon([1]) matches circomlibjs vector', () => {
      expect(poseidon([1n])).toBe(
        0x29176100eaa962bdc1fe6c654d6a3c130e96a4d1168b33848b897dc502820133n,
      );
    });

    it('poseidon([0x2a]) matches circomlibjs vector', () => {
      expect(poseidon([0x2an])).toBe(
        0x1b408dafebeddf0871388399b1e53bd065fd70f18580be5cdde15d7eb2c52743n,
      );
    });

    it('poseidon([0xab]) matches circomlibjs vector', () => {
      expect(poseidon([0xabn])).toBe(
        0x02b004fdc6eb6ee6f78422d122eafcf241698afa47fb1daa3a90c682f981c152n,
      );
    });
  });

  // t=3 (2 inputs) — Merkle tree
  describe('t=3 (2 inputs)', () => {
    it('poseidon([0, 0]) matches circomlibjs vector', () => {
      expect(poseidon([0n, 0n])).toBe(
        0x2098f5fb9e239eab3ceac3f27b81e481dc3124d55ffed523a839ee8446b64864n,
      );
    });

    it('poseidon([1, 2]) matches circomlibjs vector', () => {
      expect(poseidon([1n, 2n])).toBe(
        0x115cc0f5e7d690413df64c6b9662e9cf2a3617f2743245519e19607a4417189an,
      );
    });

    it('poseidon([0, 1]) matches circomlibjs vector', () => {
      expect(poseidon([0n, 1n])).toBe(
        0x1bd20834f5de9830c643778a2e88a3a1363c8b9ac083d36d75bf87c49953e65en,
      );
    });

    it('poseidon([1, 0]) matches circomlibjs vector', () => {
      expect(poseidon([1n, 0n])).toBe(
        0x28bb28a2c7566e896a177dc7328d4298d197973bcac177fb8291984a1cc43b7fn,
      );
    });

    it('is non-commutative: hash(a,b) != hash(b,a)', () => {
      expect(poseidon([0n, 1n])).not.toBe(poseidon([1n, 0n]));
    });
  });

  // t=4 (3 inputs) — nullifier
  describe('t=4 (3 inputs)', () => {
    it('poseidon([0, 0, 0]) matches circomlibjs vector', () => {
      expect(poseidon([0n, 0n, 0n])).toBe(
        0x0bc188d27dcceadc1dcfb6af0a7af08fe2864eecec96c5ae7cee6db31ba599aan,
      );
    });

    it('poseidon([1, 2, 3]) matches circomlibjs vector', () => {
      expect(poseidon([1n, 2n, 3n])).toBe(
        0x0e7732d89e6939c0ff03d5e58dab6302f3230e269dc5b968f725df34ab36d732n,
      );
    });
  });

  // t=8 (7 inputs) — commitment
  describe('t=8 (7 inputs)', () => {
    it('poseidon([0,0,0,0,0,0,0]) matches circomlibjs vector', () => {
      expect(poseidon([0n, 0n, 0n, 0n, 0n, 0n, 0n])).toBe(
        0x0a47ead74da5372e7d2598e4f93c389bf03e8330219f8bf1e49b362f73491a26n,
      );
    });

    it('poseidon([1..7]) matches circomlibjs vector', () => {
      expect(poseidon([1n, 2n, 3n, 4n, 5n, 6n, 7n])).toBe(
        0x1c2f3482dbb140c4ebb9ada49abdbc374a9a85fcfc6533ec2e9df45b4921c318n,
      );
    });
  });

  // General properties
  describe('general properties', () => {
    it('is deterministic', () => {
      const a = poseidon([42n, 99n]);
      const b = poseidon([42n, 99n]);
      expect(a).toBe(b);
    });

    it('output is within BN254 field', () => {
      const P = 0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001n;
      expect(poseidon([0n, 0n])).toBeLessThan(P);
      expect(poseidon([0n, 0n])).toBeGreaterThanOrEqual(0n);
    });
  });
});

describe('poseidonHash (hex API)', () => {
  it('matches bigint API', () => {
    const hex = poseidonHash([
      '0x0000000000000000000000000000000000000000000000000000000000000001',
      '0x0000000000000000000000000000000000000000000000000000000000000002',
    ]);
    expect(hex).toBe('0x115cc0f5e7d690413df64c6b9662e9cf2a3617f2743245519e19607a4417189a');
  });

  it('returns 0x-prefixed 64-char lowercase hex', () => {
    const hex = poseidonHash([
      '0x0000000000000000000000000000000000000000000000000000000000000000',
    ]);
    expect(hex).toMatch(/^0x[0-9a-f]{64}$/);
  });
});
