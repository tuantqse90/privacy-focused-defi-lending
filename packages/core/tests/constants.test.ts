import { describe, it, expect } from 'vitest';
import { PI_COUNTS, CIRCUIT_IDS, TREE_DEPTH, CIRCUIT_NAMES, NUM_CIRCUITS } from '../src/constants.js';

describe('constants', () => {
  it('PI_COUNTS should match on-chain ZKVerifier.sol values', () => {
    expect(PI_COUNTS[CIRCUIT_IDS.DEPOSIT]).toBe(4);
    expect(PI_COUNTS[CIRCUIT_IDS.BORROW]).toBe(11);
    expect(PI_COUNTS[CIRCUIT_IDS.REPAY]).toBe(7);
    expect(PI_COUNTS[CIRCUIT_IDS.WITHDRAW]).toBe(12);
    expect(PI_COUNTS[CIRCUIT_IDS.LIQUIDATE]).toBe(12);
  });

  it('CIRCUIT_IDS should have correct values and count', () => {
    expect(CIRCUIT_IDS.DEPOSIT).toBe(0);
    expect(CIRCUIT_IDS.BORROW).toBe(1);
    expect(CIRCUIT_IDS.REPAY).toBe(2);
    expect(CIRCUIT_IDS.WITHDRAW).toBe(3);
    expect(CIRCUIT_IDS.LIQUIDATE).toBe(4);
    expect(NUM_CIRCUITS).toBe(5);
    expect(Object.keys(CIRCUIT_NAMES)).toHaveLength(5);
    expect(TREE_DEPTH).toBe(20);
  });
});
