import { describe, it, expect } from 'vitest';
import { serializeProofInput, deserializeProofInput } from '../src/serialization.js';

describe('serializeProofInput / deserializeProofInput', () => {
  it('round-trips simple bigint', () => {
    const input = { amount: 1000n };
    const serialized = serializeProofInput(input);
    expect(typeof serialized.amount).toBe('string');
    expect(serialized.amount).toBe('__bigint__:1000');
    const deserialized = deserializeProofInput(serialized);
    expect(deserialized.amount).toBe(1000n);
  });

  it('round-trips 0n', () => {
    const input = { value: 0n };
    const result = deserializeProofInput(serializeProofInput(input));
    expect(result.value).toBe(0n);
  });

  it('round-trips BN254 field-size bigint', () => {
    const fieldSize = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
    const input = { field: fieldSize };
    const result = deserializeProofInput(serializeProofInput(input));
    expect(result.field).toBe(fieldSize);
  });

  it('preserves hex strings unchanged', () => {
    const input = { commitment: '0xabcdef1234567890' as `0x${string}` };
    const serialized = serializeProofInput(input);
    expect(serialized.commitment).toBe('0xabcdef1234567890');
    const result = deserializeProofInput(serialized);
    expect(result.commitment).toBe('0xabcdef1234567890');
  });

  it('preserves numbers and booleans', () => {
    const input = { protocol: 3, isFullWithdrawal: true };
    const result = deserializeProofInput(serializeProofInput(input));
    expect(result.protocol).toBe(3);
    expect(result.isFullWithdrawal).toBe(true);
  });

  it('round-trips DepositProofInput with bigint', () => {
    const input = {
      commitment: '0xabc' as `0x${string}`,
      amount: 100000000000000000n,
      asset: '0xdef' as `0x${string}`,
      protocol: 0,
    };
    const result = deserializeProofInput(serializeProofInput(input));
    expect(result.amount).toBe(100000000000000000n);
    expect(result.commitment).toBe('0xabc');
    expect(result.protocol).toBe(0);
  });

  it('round-trips nested object with MerklePath bigints', () => {
    const input = {
      note: {
        amount: 500n,
        debt: 100n,
        nonce: 42n,
        owner: '0xaaa' as `0x${string}`,
      },
      merklePath: {
        siblings: ['0x111', '0x222'] as `0x${string}`[],
        pathIndices: [0, 1],
        root: '0xroot' as `0x${string}`,
      },
      leafIndex: 5,
      borrowAmount: 200n,
    };
    const result = deserializeProofInput(serializeProofInput(input));
    expect(result.note.amount).toBe(500n);
    expect(result.note.debt).toBe(100n);
    expect(result.note.nonce).toBe(42n);
    expect(result.note.owner).toBe('0xaaa');
    expect(result.merklePath.siblings).toEqual(['0x111', '0x222']);
    expect(result.merklePath.pathIndices).toEqual([0, 1]);
    expect(result.leafIndex).toBe(5);
    expect(result.borrowAmount).toBe(200n);
  });

  it('handles null and undefined', () => {
    const input = { a: null, b: undefined };
    const result = deserializeProofInput(serializeProofInput(input));
    expect(result.a).toBeNull();
    expect(result.b).toBeUndefined();
  });
});
