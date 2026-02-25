/**
 * MerkleTreeClient — raw fetch GraphQL client for the Indexer service.
 * Matches the Strawberry schema in services/indexer/src/resolvers/schema.py.
 */

import type { MerklePath } from '@privacy-defi/core';
import { MerkleTreeError } from '@privacy-defi/core';

/** Merkle tree info returned by the indexer. */
export interface MerkleTreeInfo {
  root: `0x${string}`;
  nextLeafIndex: number;
  depth: number;
}

/** Event from the indexer. */
export interface NoteEvent {
  eventType: string;
  commitment?: string;
  nullifier?: string;
  blockNumber: number;
  txHash: string;
  logIndex: number;
  protocolId?: number;
}

/** Options for MerkleTreeClient constructor. */
export interface MerkleTreeClientOptions {
  cacheTtlMs?: number;
  maxCacheSize?: number;
}

/** Cached path entry. */
interface CachedPathEntry {
  path: MerklePath;
  cachedAt: number;
  root: string;
}

export class MerkleTreeClient {
  private indexerUrl: string;
  private pathCache: Map<number, CachedPathEntry> = new Map();
  private cacheTtlMs: number;
  private maxCacheSize: number;

  constructor(indexerUrl: string, options?: MerkleTreeClientOptions) {
    this.indexerUrl = indexerUrl.replace(/\/$/, '');
    this.cacheTtlMs = options?.cacheTtlMs ?? 60_000;
    this.maxCacheSize = options?.maxCacheSize ?? 100;
  }

  /** Get current Merkle tree info (root, next leaf index, depth). */
  async getTreeInfo(): Promise<MerkleTreeInfo> {
    const data = await this.query<{
      merkleTree: { root: string; nextLeafIndex: number; depth: number };
    }>(`{ merkleTree { root nextLeafIndex depth } }`);

    return {
      root: data.merkleTree.root as `0x${string}`,
      nextLeafIndex: data.merkleTree.nextLeafIndex,
      depth: data.merkleTree.depth,
    };
  }

  /** Get the current Merkle root. */
  async getRoot(): Promise<`0x${string}`> {
    const info = await this.getTreeInfo();
    return info.root;
  }

  /** Get a Merkle proof path for a leaf at a given index. Uses cache if available. */
  async getPath(leafIndex: number): Promise<MerklePath> {
    // Check cache
    const cached = this.pathCache.get(leafIndex);
    if (cached) {
      const now = Date.now();
      if (now - cached.cachedAt < this.cacheTtlMs) {
        // Verify root hasn't changed
        const currentRoot = await this.getRoot();
        if (currentRoot === cached.root) {
          return cached.path;
        }
        // Root changed — invalidate this entry
        this.pathCache.delete(leafIndex);
      } else {
        // TTL expired
        this.pathCache.delete(leafIndex);
      }
    }

    const data = await this.query<{
      merklePath: { siblings: string[]; pathIndices: number[]; root: string };
    }>(`{ merklePath(leafIndex: ${leafIndex}) { siblings pathIndices root } }`);

    const path: MerklePath = {
      siblings: data.merklePath.siblings as `0x${string}`[],
      pathIndices: data.merklePath.pathIndices,
      root: data.merklePath.root as `0x${string}`,
    };

    // Store in cache with LRU eviction
    if (this.pathCache.size >= this.maxCacheSize) {
      // Evict oldest entry (first inserted)
      const firstKey = this.pathCache.keys().next().value;
      if (firstKey !== undefined) {
        this.pathCache.delete(firstKey);
      }
    }
    this.pathCache.set(leafIndex, {
      path,
      cachedAt: Date.now(),
      root: data.merklePath.root,
    });

    return path;
  }

  /** Clear all cached paths. */
  invalidateCache(): void {
    this.pathCache.clear();
  }

  /** Get the current cache size (for testing). */
  get cacheSize(): number {
    return this.pathCache.size;
  }

  /** Get the total number of leaves inserted. */
  async getLeafCount(): Promise<number> {
    const info = await this.getTreeInfo();
    return info.nextLeafIndex;
  }

  /** Check if a nullifier has been used. */
  async isNullified(nullifier: string): Promise<boolean> {
    const data = await this.query<{ isNullified: boolean }>(
      `{ isNullified(nullifier: "${nullifier}") }`,
    );
    return data.isNullified;
  }

  /** Verify that a root is known (in last N roots). */
  async verifyRoot(root: string, count = 10): Promise<boolean> {
    const data = await this.query<{ roots: string[] }>(
      `{ roots(count: ${count}) }`,
    );
    return data.roots.includes(root);
  }

  /** Get recent events since a block number. */
  async getEvents(sinceBlock = 0, limit = 100): Promise<NoteEvent[]> {
    const data = await this.query<{
      events: Array<{
        eventType: string;
        commitment: string | null;
        nullifier: string | null;
        blockNumber: number;
        txHash: string;
        logIndex: number;
        protocolId: number | null;
      }>;
    }>(`{ events(sinceBlock: ${sinceBlock}, limit: ${limit}) { eventType commitment nullifier blockNumber txHash logIndex protocolId } }`);

    return data.events.map((e) => ({
      eventType: e.eventType,
      commitment: e.commitment ?? undefined,
      nullifier: e.nullifier ?? undefined,
      blockNumber: e.blockNumber,
      txHash: e.txHash,
      logIndex: e.logIndex,
      protocolId: e.protocolId ?? undefined,
    }));
  }

  /** Execute a GraphQL query against the indexer. */
  private async query<T>(query: string): Promise<T> {
    let response: Response;
    try {
      response = await fetch(this.indexerUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
    } catch (error) {
      throw new MerkleTreeError(
        `Failed to connect to indexer: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    if (!response.ok) {
      throw new MerkleTreeError(`Indexer returned HTTP ${response.status}`);
    }

    const json = (await response.json()) as { data?: T; errors?: Array<{ message: string }> };
    if (json.errors?.length) {
      throw new MerkleTreeError(`GraphQL error: ${json.errors[0].message}`);
    }
    if (!json.data) {
      throw new MerkleTreeError('No data in GraphQL response');
    }
    return json.data;
  }
}
