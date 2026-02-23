import { describe, it, expect } from 'vitest';
import { CIRCUIT_METADATA, getCircuitInfo } from '../src/circuit-info.js';
import { CIRCUIT_IDS, PI_COUNTS } from '@privacy-defi/core';

describe('CIRCUIT_METADATA', () => {
  it('should have metadata for all 5 circuits', () => {
    expect(Object.keys(CIRCUIT_METADATA)).toHaveLength(5);
    expect(CIRCUIT_METADATA[CIRCUIT_IDS.DEPOSIT]).toBeDefined();
    expect(CIRCUIT_METADATA[CIRCUIT_IDS.BORROW]).toBeDefined();
    expect(CIRCUIT_METADATA[CIRCUIT_IDS.REPAY]).toBeDefined();
    expect(CIRCUIT_METADATA[CIRCUIT_IDS.WITHDRAW]).toBeDefined();
    expect(CIRCUIT_METADATA[CIRCUIT_IDS.LIQUIDATE]).toBeDefined();
  });

  it('should have PI counts matching core constants', () => {
    for (const [id, meta] of Object.entries(CIRCUIT_METADATA)) {
      expect(meta.publicInputCount).toBe(PI_COUNTS[Number(id) as keyof typeof PI_COUNTS]);
    }
  });
});

describe('getCircuitInfo', () => {
  it('should return info by ID', () => {
    const info = getCircuitInfo(CIRCUIT_IDS.DEPOSIT);
    expect(info.name).toBe('deposit');
    expect(info.publicInputCount).toBe(4);
  });

  it('should throw for unknown circuit ID', () => {
    expect(() => getCircuitInfo(99)).toThrow('Unknown circuit ID');
  });
});
