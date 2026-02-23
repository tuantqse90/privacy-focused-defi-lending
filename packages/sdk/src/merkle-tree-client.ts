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

export class MerkleTreeClient {
  private indexerUrl: string;

  constructor(indexerUrl: string) {
    this.indexerUrl = indexerUrl.replace(/\/$/, '');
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

  /** Get a Merkle proof path for a leaf at a given index. */
  async getPath(leafIndex: number): Promise<MerklePath> {
    const data = await this.query<{
      merklePath: { siblings: string[]; pathIndices: number[]; root: string };
    }>(`{ merklePath(leafIndex: ${leafIndex}) { siblings pathIndices root } }`);

    return {
      siblings: data.merklePath.siblings as `0x${string}`[],
      pathIndices: data.merklePath.pathIndices,
      root: data.merklePath.root as `0x${string}`,
    };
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
