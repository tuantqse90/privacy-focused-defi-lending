import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RelayerClient } from '../src/relayer-client.js';
import { OperationType } from '@privacy-defi/core';

const BASE_URL = 'https://relayer.example.com';

function mockFetch(status: number, body: unknown): typeof globalThis.fetch {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    statusText: `Status ${status}`,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as Response);
}

describe('RelayerClient', () => {
  let client: RelayerClient;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    client = new RelayerClient({ baseUrl: BASE_URL, maxRetries: 1, timeout: 5000 });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('relay', () => {
    it('should send POST /relay with snake_case body', async () => {
      const mock = mockFetch(200, { tx_hash: 'task-123', status: 'queued' });
      globalThis.fetch = mock;

      const result = await client.relay(
        OperationType.Borrow,
        '0xaabbcc' as `0x${string}`,
        ['0x01' as `0x${string}`],
        1000n,
      );

      expect(result.txHash).toBe('task-123');
      expect(result.status).toBe('queued');
      expect(mock).toHaveBeenCalledTimes(1);

      const [url, options] = (mock as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(url).toBe(`${BASE_URL}/relay`);
      const body = JSON.parse(options.body);
      expect(body.operation_type).toBe('borrow');
      expect(body.relayer_fee).toBe('1000');
    });

    it('should throw on 400 error', async () => {
      globalThis.fetch = mockFetch(400, { error: 'bad request' });
      await expect(
        client.relay(OperationType.Borrow, '0x' as `0x${string}`, [], 0n),
      ).rejects.toThrow('HTTP 400');
    });
  });

  describe('getStatus', () => {
    it('should GET /status/{txHash} and map fields', async () => {
      const mock = mockFetch(200, {
        tx_hash: 'task-123',
        status: 'confirmed',
        block_number: 42,
        gas_used: 21000,
      });
      globalThis.fetch = mock;

      const result = await client.getStatus('task-123');
      expect(result.txHash).toBe('task-123');
      expect(result.status).toBe('confirmed');
      expect(result.blockNumber).toBe(42);
      expect(result.gasUsed).toBe(21000);

      const [url] = (mock as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(url).toBe(`${BASE_URL}/status/task-123`);
    });

    it('should handle pending status with null fields', async () => {
      globalThis.fetch = mockFetch(200, {
        tx_hash: 'task-456',
        status: 'pending',
        block_number: null,
        gas_used: null,
      });

      const result = await client.getStatus('task-456');
      expect(result.status).toBe('pending');
      expect(result.blockNumber).toBeUndefined();
      expect(result.gasUsed).toBeUndefined();
    });

    it('should handle not_found status', async () => {
      globalThis.fetch = mockFetch(200, {
        tx_hash: 'unknown',
        status: 'not_found',
        block_number: null,
        gas_used: null,
      });

      const result = await client.getStatus('unknown');
      expect(result.status).toBe('not_found');
    });
  });

  describe('estimateFee', () => {
    it('should GET /fee-estimate with operation_type query param', async () => {
      const mock = mockFetch(200, {
        operation_type: 'borrow',
        estimated_gas: 300000,
        gas_price_wei: 50000000000,
        fee_wei: 15000000000000000,
      });
      globalThis.fetch = mock;

      const result = await client.estimateFee(OperationType.Borrow);
      expect(result.operationType).toBe('borrow');
      expect(result.estimatedGas).toBe(300000);
      expect(result.gasPriceWei).toBe(50000000000);
      expect(result.feeWei).toBe(15000000000000000);

      const [url] = (mock as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(url).toBe(`${BASE_URL}/fee-estimate?operation_type=borrow`);
    });

    it('should work for all operation types', async () => {
      for (const op of [OperationType.Borrow, OperationType.Repay, OperationType.Withdraw, OperationType.Liquidate]) {
        globalThis.fetch = mockFetch(200, {
          operation_type: op,
          estimated_gas: 100000,
          gas_price_wei: 1000,
          fee_wei: 100000000,
        });
        const result = await client.estimateFee(op);
        expect(result.operationType).toBe(op);
      }
    });
  });

  describe('getHealth', () => {
    it('should GET /health', async () => {
      const mock = mockFetch(200, { status: 'healthy' });
      globalThis.fetch = mock;

      const result = await client.getHealth();
      expect(result.status).toBe('healthy');

      const [url] = (mock as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(url).toBe(`${BASE_URL}/health`);
    });
  });

  describe('setRelayerUrl', () => {
    it('should update the base URL', async () => {
      const mock = mockFetch(200, { status: 'healthy' });
      globalThis.fetch = mock;

      client.setRelayerUrl('https://new-relayer.example.com');
      await client.getHealth();

      const [url] = (mock as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(url).toBe('https://new-relayer.example.com/health');
    });
  });
});
