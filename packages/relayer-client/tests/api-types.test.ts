import { describe, it, expect } from 'vitest';
import type { RelayRequestWire, TxStatusResponseWire } from '../src/api-types.js';

describe('API wire types', () => {
  it('should have snake_case relay request fields', () => {
    const req: RelayRequestWire = {
      operation_type: 'borrow',
      proof: '0xabcd',
      public_inputs: ['0x01', '0x02'],
      relayer_fee: '1000',
    };
    expect(req.operation_type).toBe('borrow');
    expect(req.public_inputs).toHaveLength(2);
    expect(req.relayer_fee).toBe('1000');
  });

  it('should have snake_case status response fields', () => {
    const res: TxStatusResponseWire = {
      tx_hash: '0xabc',
      status: 'confirmed',
      block_number: 12345,
      gas_used: 21000,
    };
    expect(res.tx_hash).toBe('0xabc');
    expect(res.block_number).toBe(12345);
  });
});
