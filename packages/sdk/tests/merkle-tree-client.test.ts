import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MerkleTreeClient } from '../src/merkle-tree-client.js';
import { MerkleTreeError } from '@privacy-defi/core';

const INDEXER_URL = 'https://indexer.example.com/graphql';

function mockGraphQL(data: unknown) {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: () => Promise.resolve({ data }),
  } as Response);
}

describe('MerkleTreeClient', () => {
  let client: MerkleTreeClient;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    client = new MerkleTreeClient(INDEXER_URL);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('should get tree info', async () => {
    globalThis.fetch = mockGraphQL({
      merkleTree: { root: '0xabcd', nextLeafIndex: 42, depth: 20 },
    });

    const info = await client.getTreeInfo();
    expect(info.root).toBe('0xabcd');
    expect(info.nextLeafIndex).toBe(42);
    expect(info.depth).toBe(20);
  });

  it('should get Merkle path', async () => {
    const siblings = Array(20).fill('0x0000000000000000000000000000000000000000000000000000000000000000');
    const pathIndices = Array(20).fill(0);
    globalThis.fetch = mockGraphQL({
      merklePath: { siblings, pathIndices, root: '0xabcd' },
    });

    const path = await client.getPath(5);
    expect(path.siblings).toHaveLength(20);
    expect(path.pathIndices).toHaveLength(20);
    expect(path.root).toBe('0xabcd');
  });

  it('should check nullifier status', async () => {
    globalThis.fetch = mockGraphQL({ isNullified: true });

    const result = await client.isNullified('0x1234');
    expect(result).toBe(true);
  });

  it('should verify root against history', async () => {
    globalThis.fetch = mockGraphQL({
      roots: ['0xaaaa', '0xbbbb', '0xcccc'],
    });

    expect(await client.verifyRoot('0xbbbb')).toBe(true);
    globalThis.fetch = mockGraphQL({ roots: ['0xaaaa'] });
    expect(await client.verifyRoot('0xzzzz')).toBe(false);
  });

  it('should get events', async () => {
    globalThis.fetch = mockGraphQL({
      events: [
        {
          eventType: 'Deposit',
          commitment: '0x1111',
          nullifier: null,
          blockNumber: 100,
          txHash: '0xabc',
          logIndex: 0,
          protocolId: 0,
        },
      ],
    });

    const events = await client.getEvents(0, 10);
    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe('Deposit');
    expect(events[0].commitment).toBe('0x1111');
    expect(events[0].nullifier).toBeUndefined();
  });

  it('should throw MerkleTreeError on GraphQL errors', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ errors: [{ message: 'Bad query' }] }),
    } as Response);

    await expect(client.getRoot()).rejects.toThrow(MerkleTreeError);
  });
});

describe('MerkleTreeClient path cache', () => {
  let client: MerkleTreeClient;
  let originalFetch: typeof globalThis.fetch;
  let callCount: number;

  const siblings = Array(20).fill('0x0000000000000000000000000000000000000000000000000000000000000000');
  const pathIndices = Array(20).fill(0);
  const root = '0xabcd';

  function mockFetchForCache() {
    return vi.fn().mockImplementation(() => {
      callCount++;
      // Figure out what query is being made based on call order / body
      // Return appropriate response for any query
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            data: {
              merklePath: { siblings, pathIndices, root },
              merkleTree: { root, nextLeafIndex: 42, depth: 20 },
            },
          }),
      } as Response);
    });
  }

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    callCount = 0;
    client = new MerkleTreeClient(INDEXER_URL, { cacheTtlMs: 60_000, maxCacheSize: 3 });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('should cache path on first fetch', async () => {
    globalThis.fetch = mockFetchForCache();
    await client.getPath(5);
    expect(client.cacheSize).toBe(1);
  });

  it('should return cached path on second call (same root)', async () => {
    globalThis.fetch = mockFetchForCache();

    const path1 = await client.getPath(5);
    const initialCalls = callCount;

    const path2 = await client.getPath(5);
    // Second call should make 1 additional call for getRoot check (not the full path query)
    expect(path2.root).toBe(path1.root);
    // Cache hit: 1 root check call, not a full path query
    expect(callCount).toBeLessThanOrEqual(initialCalls + 1);
  });

  it('should invalidate cache on root change', async () => {
    globalThis.fetch = mockFetchForCache();
    await client.getPath(5);
    expect(client.cacheSize).toBe(1);

    // Change root
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          data: {
            merklePath: { siblings, pathIndices, root: '0xnewroot' },
            merkleTree: { root: '0xnewroot', nextLeafIndex: 43, depth: 20 },
          },
        }),
    } as Response);

    const path = await client.getPath(5);
    expect(path.root).toBe('0xnewroot');
  });

  it('should evict oldest entry when cache is full (LRU)', async () => {
    globalThis.fetch = mockFetchForCache();

    // Fill cache with 3 entries (maxCacheSize=3)
    await client.getPath(0);
    await client.getPath(1);
    await client.getPath(2);
    expect(client.cacheSize).toBe(3);

    // Add one more — should evict entry for index 0
    await client.getPath(3);
    expect(client.cacheSize).toBe(3);
  });

  it('should clear all entries on invalidateCache', async () => {
    globalThis.fetch = mockFetchForCache();

    await client.getPath(0);
    await client.getPath(1);
    expect(client.cacheSize).toBe(2);

    client.invalidateCache();
    expect(client.cacheSize).toBe(0);
  });

  it('should expire entries after TTL', async () => {
    const shortTtlClient = new MerkleTreeClient(INDEXER_URL, { cacheTtlMs: 1 });
    globalThis.fetch = mockFetchForCache();

    await shortTtlClient.getPath(5);
    expect(shortTtlClient.cacheSize).toBe(1);

    // Wait for TTL to expire
    await new Promise((resolve) => setTimeout(resolve, 10));

    // Next call should re-fetch (TTL expired)
    const path = await shortTtlClient.getPath(5);
    expect(path.root).toBe(root);
  });
});
