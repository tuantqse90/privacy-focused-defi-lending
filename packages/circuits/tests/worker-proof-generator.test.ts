import { describe, it, expect, vi } from 'vitest';
import { WorkerProofGenerator } from '../src/worker-proof-generator.js';
import type { DepositProofInput, BorrowProofInput, RepayProofInput, WithdrawProofInput, LiquidateProofInput, ProofProgress } from '@privacy-defi/core';

const MOCK_DEPOSIT_INPUT: DepositProofInput = {
  commitment: '0xabc123' as `0x${string}`,
  amount: 1000000000000000000n,
  asset: '0x1111111111111111111111111111111111111111' as `0x${string}`,
  protocol: 0,
};

const MOCK_MERKLE_PATH = {
  siblings: Array(20).fill('0x0000000000000000000000000000000000000000000000000000000000000000') as `0x${string}`[],
  pathIndices: Array(20).fill(0),
  root: '0xabcdef' as `0x${string}`,
};

const MOCK_NOTE = {
  owner: '0x1111111111111111111111111111111111111111' as `0x${string}`,
  asset: '0x2222222222222222222222222222222222222222' as `0x${string}`,
  amount: 1000000000000000000n,
  debt: 0n,
  debtAsset: '0x0000000000000000000000000000000000000000' as `0x${string}`,
  protocol: 0,
  nonce: 42n,
};

const MOCK_BORROW_INPUT: BorrowProofInput = {
  secretKey: '0xsecret' as `0x${string}`,
  note: MOCK_NOTE,
  newNonce: 43n,
  actionNonce: 1n,
  merklePath: MOCK_MERKLE_PATH,
  leafIndex: 0,
  borrowAmount: 500000000000000000n,
  recipient: '0x3333333333333333333333333333333333333333' as `0x${string}`,
  priceCollateral: 2000n,
  priceDebt: 1n,
  liquidationThreshold: 8000n,
  relayerFee: 0n,
  maxRelayerFee: 1000000n,
};

const MOCK_REPAY_INPUT: RepayProofInput = {
  secretKey: '0xsecret' as `0x${string}`,
  note: { ...MOCK_NOTE, debt: 500000000000000000n },
  newNonce: 44n,
  actionNonce: 2n,
  merklePath: MOCK_MERKLE_PATH,
  leafIndex: 0,
  repayAmount: 250000000000000000n,
  relayerFee: 0n,
  maxRelayerFee: 1000000n,
};

const MOCK_WITHDRAW_INPUT: WithdrawProofInput = {
  secretKey: '0xsecret' as `0x${string}`,
  note: MOCK_NOTE,
  newNonce: 45n,
  actionNonce: 3n,
  merklePath: MOCK_MERKLE_PATH,
  leafIndex: 0,
  withdrawAmount: 500000000000000000n,
  recipient: '0x3333333333333333333333333333333333333333' as `0x${string}`,
  priceCollateral: 2000n,
  priceDebt: 1n,
  liquidationThreshold: 8000n,
  relayerFee: 0n,
  maxRelayerFee: 1000000n,
  isFullWithdrawal: false,
};

const MOCK_LIQUIDATE_INPUT: LiquidateProofInput = {
  secretKey: '0xsecret' as `0x${string}`,
  note: { ...MOCK_NOTE, debt: 900000000000000000n },
  newNonce: 46n,
  actionNonce: 4n,
  merklePath: MOCK_MERKLE_PATH,
  leafIndex: 0,
  liquidationAmount: 100000000000000000n,
  debtToCover: 50000000000000000n,
  liquidatorAddress: '0x4444444444444444444444444444444444444444' as `0x${string}`,
  priceCollateral: 2000n,
  priceDebt: 1n,
  liquidationThreshold: 8000n,
  bonus: 500n,
  closeFactor: 5000n,
};

describe('WorkerProofGenerator (fallback mode)', () => {
  it('initializes in fallback mode when forceMainThread is true', async () => {
    const gen = new WorkerProofGenerator({ forceMainThread: true });
    expect(gen.isUsingWorker).toBe(false);
    expect(gen.isInitialized).toBe(false);
    await gen.initialize();
    expect(gen.isInitialized).toBe(true);
  });

  it('falls back to main thread when Worker is undefined', async () => {
    // In Node.js/vitest, Worker is not available, so this should auto-fallback
    const gen = new WorkerProofGenerator();
    expect(gen.isUsingWorker).toBe(false);
    await gen.initialize();
    expect(gen.isInitialized).toBe(true);
  });

  it('generates deposit proof in fallback mode', async () => {
    const gen = new WorkerProofGenerator({ forceMainThread: true });
    await gen.initialize();
    const result = await gen.generateDepositProof(MOCK_DEPOSIT_INPUT);
    expect(result.proof).toBeDefined();
    expect(result.publicInputs).toHaveLength(4);
  });

  it('generates borrow proof in fallback mode', async () => {
    const gen = new WorkerProofGenerator({ forceMainThread: true });
    await gen.initialize();
    const result = await gen.generateBorrowProof(MOCK_BORROW_INPUT);
    expect(result.proof).toBeDefined();
    expect(result.publicInputs).toHaveLength(11);
  });

  it('generates repay proof in fallback mode', async () => {
    const gen = new WorkerProofGenerator({ forceMainThread: true });
    await gen.initialize();
    const result = await gen.generateRepayProof(MOCK_REPAY_INPUT);
    expect(result.proof).toBeDefined();
    expect(result.publicInputs).toHaveLength(7);
  });

  it('generates withdraw proof in fallback mode', async () => {
    const gen = new WorkerProofGenerator({ forceMainThread: true });
    await gen.initialize();
    const result = await gen.generateWithdrawProof(MOCK_WITHDRAW_INPUT);
    expect(result.proof).toBeDefined();
    expect(result.publicInputs).toHaveLength(12);
  });

  it('generates liquidate proof in fallback mode', async () => {
    const gen = new WorkerProofGenerator({ forceMainThread: true });
    await gen.initialize();
    const result = await gen.generateLiquidateProof(MOCK_LIQUIDATE_INPUT);
    expect(result.proof).toBeDefined();
    expect(result.publicInputs).toHaveLength(12);
  });

  it('fires progress callback in fallback mode', async () => {
    const gen = new WorkerProofGenerator({ forceMainThread: true });
    await gen.initialize();
    const progressEvents: ProofProgress[] = [];
    await gen.generateDepositProof(MOCK_DEPOSIT_INPUT, (p) => progressEvents.push(p));
    expect(progressEvents.length).toBeGreaterThanOrEqual(2);
    expect(progressEvents[0].stage).toBe('preparing');
    expect(progressEvents[progressEvents.length - 1].stage).toBe('done');
    expect(progressEvents[progressEvents.length - 1].percent).toBe(100);
  });

  it('throws when not initialized', async () => {
    const gen = new WorkerProofGenerator({ forceMainThread: true });
    await expect(gen.generateDepositProof(MOCK_DEPOSIT_INPUT)).rejects.toThrow(
      /not initialized/,
    );
  });

  it('terminate is safe no-op in fallback mode', async () => {
    const gen = new WorkerProofGenerator({ forceMainThread: true });
    await gen.initialize();
    expect(() => gen.terminate()).not.toThrow();
    expect(gen.isInitialized).toBe(false);
  });

  it('handles concurrent generation via Promise.all', async () => {
    const gen = new WorkerProofGenerator({ forceMainThread: true });
    await gen.initialize();
    const results = await Promise.all([
      gen.generateDepositProof(MOCK_DEPOSIT_INPUT),
      gen.generateDepositProof({ ...MOCK_DEPOSIT_INPUT, amount: 2000n }),
      gen.generateDepositProof({ ...MOCK_DEPOSIT_INPUT, amount: 3000n }),
    ]);
    expect(results).toHaveLength(3);
    results.forEach((r) => {
      expect(r.proof).toBeDefined();
      expect(r.publicInputs).toHaveLength(4);
    });
  });
});
