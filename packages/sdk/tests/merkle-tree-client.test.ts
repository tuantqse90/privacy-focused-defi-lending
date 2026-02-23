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
