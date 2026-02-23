import { describe, it, expect } from 'vitest';
import { bigintToHex, hexToBigint, formatPublicInputs } from '../src/utils.js';

describe('bigintToHex', () => {
  it('should convert bigint to 32-byte hex', () => {
    expect(bigintToHex(0n)).toBe('0x' + '0'.repeat(64));
    expect(bigintToHex(255n)).toBe('0x' + '0'.repeat(62) + 'ff');
    expect(bigintToHex(1n)).toBe('0x' + '0'.repeat(63) + '1');
  });
});

describe('hexToBigint', () => {
  it('should convert hex to bigint', () => {
    expect(hexToBigint('0xff')).toBe(255n);
    expect(hexToBigint('0x01')).toBe(1n);
    expect(hexToBigint('ff')).toBe(255n);
  });
});

describe('formatPublicInputs', () => {
  it('should format mixed value types to bytes32 hex', () => {
    const inputs = formatPublicInputs([42n, '0xabcd', 7, true, false]);
    expect(inputs).toHaveLength(5);
    expect(inputs[0]).toBe(bigintToHex(42n));
    expect(inputs[1]).toMatch(/^0x[0-9a-f]{64}$/);
    expect(inputs[2]).toBe(bigintToHex(7n));
    expect(inputs[3]).toBe(bigintToHex(1n));
    expect(inputs[4]).toBe(bigintToHex(0n));
  });
});
