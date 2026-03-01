import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useExplorerData } from '../../src/hooks/useExplorerData.js';

// Mock SubgraphClient
const mockGetStats = vi.fn();
const mockGetRecentEvents = vi.fn();
const mockGetEncryptedNote = vi.fn();

vi.mock('@privacy-defi/sdk', async (importOriginal) => {
  const orig = (await importOriginal()) as Record<string, unknown>;
  return {
    ...orig,
    SubgraphClient: class {
      constructor() {}
      getStats = mockGetStats;
      getRecentEvents = mockGetRecentEvents;
      getEncryptedNote = mockGetEncryptedNote;
    },
  };
});

// Mock config — no subgraph URL by default (use indexer path)
vi.mock('../../src/config.js', () => ({
  DEFAULT_CONFIG: {
    rpcUrl: 'http://localhost:8545',
    vaultAddress: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
    positionManagerAddress: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
    relayerUrl: 'http://localhost:3001',
    indexerUrl: 'http://localhost:4000/graphql',
    subgraphUrl: '',
  },
}));

// Mock fetch for indexer queries
const mockFetch = vi.fn();
global.fetch = mockFetch as any;

describe('useExplorerData', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockFetch.mockReset();
    mockGetStats.mockReset();
    mockGetRecentEvents.mockReset();
    mockGetEncryptedNote.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function mockIndexerResponse(statsData: any, countsData: any) {
    let callCount = 0;
    mockFetch.mockImplementation(async () => ({
      ok: true,
      json: async () => {
        callCount++;
        if (callCount % 2 === 1) return { data: statsData };
        return { data: countsData };
      },
    }));
  }

  it('starts in loading state', () => {
    mockFetch.mockImplementation(() => new Promise(() => {})); // never resolves

    const { result } = renderHook(() => useExplorerData());

    expect(result.current.isLoading).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.merkleTree).toBeNull();
  });

  it('fetches data from indexer', async () => {
    mockIndexerResponse(
      {
        merkleTree: { root: '0xabc', nextLeafIndex: 42, depth: 20 },
        activeNotes: [{ commitment: '0x1' }, { commitment: '0x2' }],
        allNotes: [
          { commitment: '0x1', isNullified: false },
          { commitment: '0x2', isNullified: false },
          { commitment: '0x3', isNullified: true },
        ],
        events: [
          { eventType: 'Deposit', commitment: '0x1', nullifier: null, blockNumber: 100, txHash: '0xtx1', logIndex: 0 },
        ],
      },
      {
        events: [
          { eventType: 'Deposit' },
          { eventType: 'Deposit' },
          { eventType: 'Borrow' },
        ],
      },
    );

    const { result } = renderHook(() => useExplorerData());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.merkleTree).toEqual({ root: '0xabc', leafCount: 42, depth: 20 });
    expect(result.current.anonymity).toEqual({ active: 2, nullified: 1, total: 3 });
    expect(result.current.eventCounts).toEqual({ Deposit: 2, Borrow: 1 });
    expect(result.current.recentEvents).toHaveLength(1);
    expect(result.current.dataSource).toBe('indexer');
    expect(result.current.lastUpdated).toBeInstanceOf(Date);
  });

  it('handles fetch error', async () => {
    mockFetch.mockImplementation(async () => ({
      ok: false,
      status: 500,
    }));

    const { result } = renderHook(() => useExplorerData());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toContain('500');
  });

  it('handles GraphQL error', async () => {
    mockFetch.mockImplementation(async () => ({
      ok: true,
      json: async () => ({ errors: [{ message: 'Query failed' }] }),
    }));

    const { result } = renderHook(() => useExplorerData());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toContain('Query failed');
  });

  it('refresh triggers re-fetch', async () => {
    mockIndexerResponse(
      {
        merkleTree: { root: '0xabc', nextLeafIndex: 1, depth: 20 },
        activeNotes: [],
        allNotes: [],
        events: [],
      },
      { events: [] },
    );

    const { result } = renderHook(() => useExplorerData());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    const initialCalls = mockFetch.mock.calls.length;

    act(() => {
      result.current.refresh();
    });

    await waitFor(() => {
      expect(mockFetch.mock.calls.length).toBeGreaterThan(initialCalls);
    });
  });

  it('lookupCommitment queries indexer', async () => {
    // First setup the hook data
    mockIndexerResponse(
      {
        merkleTree: { root: '0x1', nextLeafIndex: 0, depth: 20 },
        activeNotes: [],
        allNotes: [],
        events: [],
      },
      { events: [] },
    );

    const { result } = renderHook(() => useExplorerData());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    // Mock the lookup call
    mockFetch.mockImplementationOnce(async () => ({
      ok: true,
      json: async () => ({
        data: {
          encryptedNote: {
            commitment: '0xabc',
            blockNumber: 50,
            txHash: '0xtx',
            hasData: true,
            storageMode: 'onchain',
            keyVersion: 1,
            isNullified: false,
          },
        },
      }),
    }));

    const found = await result.current.lookupCommitment('0xabc');
    expect(found).toBeDefined();
    expect(found?.commitment).toBe('0xabc');
    expect(found?.status).toBe('active');
  });

  it('lookupCommitment returns null on error', async () => {
    mockIndexerResponse(
      {
        merkleTree: { root: '0x1', nextLeafIndex: 0, depth: 20 },
        activeNotes: [],
        allNotes: [],
        events: [],
      },
      { events: [] },
    );

    const { result } = renderHook(() => useExplorerData());

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    mockFetch.mockImplementationOnce(async () => {
      throw new Error('Network error');
    });

    const found = await result.current.lookupCommitment('0xnotfound');
    expect(found).toBeNull();
  });
});
