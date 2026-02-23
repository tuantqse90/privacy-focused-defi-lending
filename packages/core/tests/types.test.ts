import { describe, it, expect } from 'vitest';
import type { Note, DepositParams, PrivacyClientConfig, ProofResult } from '../src/index.js';
import { NoteStatus, OperationType, Protocol } from '../src/index.js';

describe('types', () => {
  it('should have correct enum values for compile-time type checks', () => {
    // Verify enum values exist and are correct
    expect(NoteStatus.Active).toBe('active');
    expect(NoteStatus.Spent).toBe('spent');
    expect(NoteStatus.Pending).toBe('pending');
    expect(OperationType.Borrow).toBe('borrow');
    expect(OperationType.Repay).toBe('repay');
    expect(OperationType.Withdraw).toBe('withdraw');
    expect(OperationType.Liquidate).toBe('liquidate');
    expect(Protocol.Morpho).toBe(0);
    expect(Protocol.Curvance).toBe(1);
    expect(Protocol.TownSquare).toBe(2);

    // Type-level checks: these just need to compile
    const _note: Note = {
      commitment: '0x01' as `0x${string}`,
      owner: '0x02' as `0x${string}`,
      asset: '0x03' as `0x${string}`,
      amount: 1n,
      debt: 0n,
      debtAsset: '0x04' as `0x${string}`,
      protocol: 0,
      nonce: 1n,
      status: NoteStatus.Active,
    };
    expect(_note).toBeDefined();
  });
});
