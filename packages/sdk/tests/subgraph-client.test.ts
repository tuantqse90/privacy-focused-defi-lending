import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SubgraphClient } from '../src/subgraph-client.js';

const MOCK_URL = 'http://localhost:8000/subgraphs/name/shadowlend';

function mockFetch(data: unknown, ok = true, status = 200) {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    json: () => Promise.resolve({ data }),
  });
}

function mockFetchError(errors: Array<{ message: string }>) {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ errors }),
  });
}

describe('SubgraphClient', () => {
  let client: SubgraphClient;

  beforeEach(() => {
    client = new SubgraphClient(MOCK_URL);
    vi.restoreAllMocks();
  });

  describe('getStats', () => {
    it('returns protocol stats', async () => {
      const stats = {
        totalDeposits: '10',
        totalBorrows: '5',
        totalRepays: '3',
        totalWithdrawals: '2',
        totalLiquidations: '1',
        totalLeaves: '10',
        totalNullifiers: '8',
        totalRelayOperations: '15',
        encryptedDataMode: 0,
      };
      globalThis.fetch = mockFetch({ protocolStats: stats });

      const result = await client.getStats();
      expect(result).toEqual(stats);
    });

    it('returns defaults when stats is null', async () => {
      globalThis.fetch = mockFetch({ protocolStats: null });

      const result = await client.getStats();
      expect(result.totalDeposits).toBe('0');
      expect(result.totalLeaves).toBe('0');
    });
  });

  describe('getRecentEvents', () => {
    it('returns recent events', async () => {
      const events = [
        {
          id: '0xabc-0',
          opType: 'Deposit',
          commitment: '0x123',
          nullifier: null,
          newCommitment: null,
          asset: '0x000',
          protocolId: '1',
          blockNumber: '100',
          blockTimestamp: '1700000000',
          txHash: '0xabc',
        },
      ];
      globalThis.fetch = mockFetch({ protocolEvents: events });

      const result = await client.getRecentEvents(10);
      expect(result).toHaveLength(1);
      expect(result[0].opType).toBe('Deposit');
    });
  });

  describe('getEventsByType', () => {
    it('filters by opType', async () => {
      globalThis.fetch = mockFetch({ protocolEvents: [] });

      await client.getEventsByType('Borrow', 25);
      const call = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
      const body = JSON.parse(call[1].body);
      expect(body.query).toContain('opType: "Borrow"');
    });
  });

  describe('isNullified', () => {
    it('returns true when nullifier exists', async () => {
      globalThis.fetch = mockFetch({ nullifier: { id: '0xdef' } });
      expect(await client.isNullified('0xDEF')).toBe(true);
    });

    it('returns false when nullifier is null', async () => {
      globalThis.fetch = mockFetch({ nullifier: null });
      expect(await client.isNullified('0xaaa')).toBe(false);
    });
  });

  describe('getEncryptedNote', () => {
    it('returns note when found', async () => {
      const note = {
        id: '0x123',
        commitment: '0x123',
        encryptedData: '0xaabb',
        dataHash: null,
        storageMode: 'full',
        blockNumber: '50',
        blockTimestamp: '1700000000',
      };
      globalThis.fetch = mockFetch({ encryptedNote: note });

      const result = await client.getEncryptedNote('0x123');
      expect(result).toEqual(note);
    });

    it('returns null when not found', async () => {
      globalThis.fetch = mockFetch({ encryptedNote: null });

      const result = await client.getEncryptedNote('0xfff');
      expect(result).toBeNull();
    });
  });

  describe('getMerkleLeaves', () => {
    it('returns leaves', async () => {
      const leaves = [{ id: '0x1', commitment: '0x1', leafIndex: '0', blockNumber: '10', blockTimestamp: '1700000000' }];
      globalThis.fetch = mockFetch({ merkleLeaves: leaves });

      const result = await client.getMerkleLeaves(10);
      expect(result).toHaveLength(1);
      expect(result[0].leafIndex).toBe('0');
    });
  });

  describe('getNullifiers', () => {
    it('returns nullifiers', async () => {
      const nullifiers = [{ id: '0xn1', nullifierHash: '0xn1', blockNumber: '20', blockTimestamp: '1700000000', txHash: '0xtx' }];
      globalThis.fetch = mockFetch({ nullifiers });

      const result = await client.getNullifiers(10);
      expect(result).toHaveLength(1);
    });
  });

  describe('error handling', () => {
    it('throws on HTTP error', async () => {
      globalThis.fetch = mockFetch(null, false, 500);
      await expect(client.getStats()).rejects.toThrow('HTTP 500');
    });

    it('throws on GraphQL errors', async () => {
      globalThis.fetch = mockFetchError([{ message: 'bad query' }]);
      await expect(client.getStats()).rejects.toThrow('bad query');
    });

    it('throws on network failure', async () => {
      globalThis.fetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
      await expect(client.getStats()).rejects.toThrow('ECONNREFUSED');
    });
  });

  describe('raw query', () => {
    it('supports arbitrary queries', async () => {
      globalThis.fetch = mockFetch({ custom: 'data' });
      const result = await client.query<{ custom: string }>('{ custom }');
      expect(result.custom).toBe('data');
    });
  });
});
