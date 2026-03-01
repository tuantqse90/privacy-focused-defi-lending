import { describe, it, expect } from 'vitest';
import {
  hexToDecimal,
  mapDepositInputs,
  mapBorrowInputs,
  mapRepayInputs,
  mapWithdrawInputs,
  mapLiquidateInputs,
} from '../src/input-mapper.js';
import type { BorrowProofInput, RepayProofInput, WithdrawProofInput, LiquidateProofInput, MerklePath } from '@privacy-defi/core';

const ZERO32 = '0x0000000000000000000000000000000000000000000000000000000000000000' as `0x${string}`;

const mockPath: MerklePath = {
  siblings: Array(20).fill(ZERO32) as `0x${string}`[],
  pathIndices: Array(20).fill(0),
  root: '0x1111111111111111111111111111111111111111111111111111111111111111' as `0x${string}`,
};

const mockNote = {
  owner: ZERO32,
  asset: '0x00000000000000000000000000000000000000000000000000000000000000ff' as `0x${string}`,
  amount: 1000n,
  debt: 0n,
  debtAsset: ZERO32,
  protocol: 0,
  nonce: 42n,
};

describe('hexToDecimal', () => {
  it('should convert 0x-prefixed hex to decimal string', () => {
    expect(hexToDecimal('0xff')).toBe('255');
    expect(hexToDecimal('0x0')).toBe('0');
    expect(hexToDecimal('0x1')).toBe('1');
  });

  it('should convert non-prefixed hex', () => {
    expect(hexToDecimal('ff')).toBe('255');
  });

  it('should handle large hex values', () => {
    const hex = '0x' + 'ff'.repeat(32);
    const result = hexToDecimal(hex);
    expect(BigInt(result)).toBe(BigInt(hex));
  });
});

describe('mapDepositInputs', () => {
  it('should map basic deposit inputs', () => {
    const result = mapDepositInputs({
      commitment: ZERO32,
      amount: 1000n,
      asset: '0x00000000000000000000000000000000000000000000000000000000000000ff' as `0x${string}`,
      protocol: 1,
    });
    expect(result.amount).toBe('1000');
    expect(result.asset).toBe('255');
    expect(result.protocol).toBe('1');
  });

  it('should include optional secret_key', () => {
    const result = mapDepositInputs({
      commitment: ZERO32,
      amount: 100n,
      asset: ZERO32,
      protocol: 0,
      secretKey: '0x' + 'ab'.repeat(32) as `0x${string}`,
    });
    expect(result).toHaveProperty('secret_key');
  });

  it('should include optional nonce', () => {
    const result = mapDepositInputs({
      commitment: ZERO32,
      amount: 100n,
      asset: ZERO32,
      protocol: 0,
      nonce: 42n,
    });
    expect(result.nonce).toBe('42');
  });
});

describe('mapBorrowInputs', () => {
  it('should map all borrow inputs including merkle path', () => {
    const input: BorrowProofInput = {
      secretKey: ZERO32, note: mockNote, newNonce: 1n, actionNonce: 1n,
      merklePath: mockPath, leafIndex: 5,
      borrowAmount: 500n, recipient: ZERO32,
      priceCollateral: 2000n, priceDebt: 1n, liquidationThreshold: 8000n,
      relayerFee: 10n, maxRelayerFee: 100n,
    };
    const result = mapBorrowInputs(input);
    expect(result.leaf_index).toBe('5');
    expect(result.borrow_amount).toBe('500');
    expect(result.siblings_0).toBe('0');
    expect(result.path_indices_0).toBe('0');
    expect(result.merkle_root).toBeDefined();
  });
});

describe('mapRepayInputs', () => {
  it('should map repay inputs', () => {
    const input: RepayProofInput = {
      secretKey: ZERO32, note: { ...mockNote, debt: 500n }, newNonce: 2n, actionNonce: 2n,
      merklePath: mockPath, leafIndex: 0,
      repayAmount: 200n, relayerFee: 10n, maxRelayerFee: 100n,
    };
    const result = mapRepayInputs(input);
    expect(result.repay_amount).toBe('200');
    expect(result.debt).toBe('500');
  });
});

describe('mapWithdrawInputs', () => {
  it('should map withdraw inputs with boolean conversion', () => {
    const input: WithdrawProofInput = {
      secretKey: ZERO32, note: mockNote, newNonce: 3n, actionNonce: 3n,
      merklePath: mockPath, leafIndex: 0,
      withdrawAmount: 100n, recipient: ZERO32,
      priceCollateral: 2000n, priceDebt: 1n, liquidationThreshold: 8000n,
      relayerFee: 10n, maxRelayerFee: 100n, isFullWithdrawal: true,
    };
    const result = mapWithdrawInputs(input);
    expect(result.is_full_withdrawal).toBe('1');
    expect(result.withdraw_amount).toBe('100');
  });

  it('should map false to 0', () => {
    const input: WithdrawProofInput = {
      secretKey: ZERO32, note: mockNote, newNonce: 3n, actionNonce: 3n,
      merklePath: mockPath, leafIndex: 0,
      withdrawAmount: 100n, recipient: ZERO32,
      priceCollateral: 2000n, priceDebt: 1n, liquidationThreshold: 8000n,
      relayerFee: 10n, maxRelayerFee: 100n, isFullWithdrawal: false,
    };
    const result = mapWithdrawInputs(input);
    expect(result.is_full_withdrawal).toBe('0');
  });
});

describe('mapLiquidateInputs', () => {
  it('should map liquidate inputs', () => {
    const input: LiquidateProofInput = {
      secretKey: ZERO32, note: { ...mockNote, debt: 1000n }, newNonce: 4n, actionNonce: 4n,
      merklePath: mockPath, leafIndex: 0,
      liquidationAmount: 500n, debtToCover: 400n,
      liquidatorAddress: ZERO32,
      priceCollateral: 2000n, priceDebt: 1n, liquidationThreshold: 8000n,
      bonus: 500n, closeFactor: 5000n,
    };
    const result = mapLiquidateInputs(input);
    expect(result.liquidation_amount).toBe('500');
    expect(result.debt_to_cover).toBe('400');
    expect(result.bonus).toBe('500');
    expect(result.close_factor).toBe('5000');
  });
});
