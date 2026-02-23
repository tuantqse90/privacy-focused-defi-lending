import { describe, it, expect, beforeEach } from 'vitest';
import { ProofGenerator } from '../src/proof-generator.js';
import { CIRCUIT_IDS, PI_COUNTS } from '@privacy-defi/core';
import type { DepositProofInput, BorrowProofInput, RepayProofInput, WithdrawProofInput, LiquidateProofInput, MerklePath } from '@privacy-defi/core';

const ZERO32 = '0x0000000000000000000000000000000000000000000000000000000000000000' as `0x${string}`;

const mockPath: MerklePath = {
  siblings: Array(20).fill(ZERO32) as `0x${string}`[],
  pathIndices: Array(20).fill(0),
  root: '0x1111111111111111111111111111111111111111111111111111111111111111' as `0x${string}`,
};

const mockNote = {
  owner: ZERO32,
  asset: ZERO32,
  amount: 1000n,
  debt: 0n,
  debtAsset: ZERO32,
  protocol: 0,
  nonce: 42n,
};

describe('ProofGenerator', () => {
  let pg: ProofGenerator;

  beforeEach(async () => {
    pg = new ProofGenerator();
    await pg.initialize();
  });

  it('should throw if not initialized', async () => {
    const fresh = new ProofGenerator();
    expect(fresh.isInitialized).toBe(false);
    await expect(
      fresh.generateDepositProof({ commitment: ZERO32, amount: 100n, asset: ZERO32, protocol: 0 }),
    ).rejects.toThrow('not initialized');
  });

  it('should generate deposit proof with 4 public inputs', async () => {
    const input: DepositProofInput = { commitment: ZERO32, amount: 100n, asset: ZERO32, protocol: 0 };
    const result = await pg.generateDepositProof(input);
    expect(result.proof).toMatch(/^0x[0-9a-f]+$/);
    expect(result.publicInputs).toHaveLength(PI_COUNTS[CIRCUIT_IDS.DEPOSIT]);
  });

  it('should generate borrow proof with 11 public inputs', async () => {
    const input: BorrowProofInput = {
      secretKey: ZERO32, note: mockNote, newNonce: 1n, actionNonce: 1n,
      merklePath: mockPath, leafIndex: 0,
      borrowAmount: 500n, recipient: ZERO32,
      priceCollateral: 2000n, priceDebt: 1n, liquidationThreshold: 8000n,
      relayerFee: 10n, maxRelayerFee: 100n,
    };
    const result = await pg.generateBorrowProof(input);
    expect(result.publicInputs).toHaveLength(PI_COUNTS[CIRCUIT_IDS.BORROW]);
  });

  it('should generate repay proof with 7 public inputs', async () => {
    const input: RepayProofInput = {
      secretKey: ZERO32, note: { ...mockNote, debt: 500n }, newNonce: 2n, actionNonce: 2n,
      merklePath: mockPath, leafIndex: 0,
      repayAmount: 200n, relayerFee: 10n, maxRelayerFee: 100n,
    };
    const result = await pg.generateRepayProof(input);
    expect(result.publicInputs).toHaveLength(PI_COUNTS[CIRCUIT_IDS.REPAY]);
  });

  it('should generate withdraw proof with 12 public inputs', async () => {
    const input: WithdrawProofInput = {
      secretKey: ZERO32, note: mockNote, newNonce: 3n, actionNonce: 3n,
      merklePath: mockPath, leafIndex: 0,
      withdrawAmount: 100n, recipient: ZERO32,
      priceCollateral: 2000n, priceDebt: 1n, liquidationThreshold: 8000n,
      relayerFee: 10n, maxRelayerFee: 100n, isFullWithdrawal: false,
    };
    const result = await pg.generateWithdrawProof(input);
    expect(result.publicInputs).toHaveLength(PI_COUNTS[CIRCUIT_IDS.WITHDRAW]);
  });

  it('should generate liquidate proof with 12 public inputs', async () => {
    const input: LiquidateProofInput = {
      secretKey: ZERO32, note: { ...mockNote, debt: 1000n }, newNonce: 4n, actionNonce: 4n,
      merklePath: mockPath, leafIndex: 0,
      liquidationAmount: 500n, debtToCover: 400n,
      liquidatorAddress: ZERO32,
      priceCollateral: 2000n, priceDebt: 1n, liquidationThreshold: 8000n,
      bonus: 500n, closeFactor: 5000n,
    };
    const result = await pg.generateLiquidateProof(input);
    expect(result.publicInputs).toHaveLength(PI_COUNTS[CIRCUIT_IDS.LIQUIDATE]);
  });

  it('should return estimated proving times', () => {
    expect(pg.getEstimatedProvingTime(CIRCUIT_IDS.DEPOSIT)).toBe(2000);
    expect(pg.getEstimatedProvingTime(CIRCUIT_IDS.BORROW)).toBe(8000);
  });

  it('should throw for unknown circuit proving time', () => {
    expect(() => pg.getEstimatedProvingTime(99)).toThrow('Unknown circuit ID');
  });
});
