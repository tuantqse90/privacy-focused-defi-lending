/**
 * SubgraphClient — queries TheGraph subgraph for ShadowLend protocol data.
 * Complements MerkleTreeClient (Python indexer) which is still needed for
 * Merkle path computation and off-chain encrypted data submission.
 */

export interface ProtocolEvent {
  id: string;
  opType: string;
  commitment: string | null;
  nullifier: string | null;
  newCommitment: string | null;
  asset: string | null;
  protocolId: string | null;
  blockNumber: string;
  blockTimestamp: string;
  txHash: string;
}

export interface ProtocolStats {
  totalDeposits: string;
  totalBorrows: string;
  totalRepays: string;
  totalWithdrawals: string;
  totalLiquidations: string;
  totalLeaves: string;
  totalNullifiers: string;
  totalRelayOperations: string;
  encryptedDataMode: number;
}

export interface MerkleLeafEntry {
  id: string;
  commitment: string;
  leafIndex: string;
  blockNumber: string;
  blockTimestamp: string;
}

export interface NullifierEntry {
  id: string;
  nullifierHash: string;
  blockNumber: string;
  blockTimestamp: string;
  txHash: string;
}

export interface EncryptedNoteEntry {
  id: string;
  commitment: string;
  encryptedData: string | null;
  dataHash: string | null;
  storageMode: string;
  blockNumber: string;
  blockTimestamp: string;
}

export interface SubgraphClientOptions {
  /** Request timeout in ms (default: 10000) */
  timeout?: number;
}

export class SubgraphClient {
  private url: string;
  private timeout: number;

  constructor(subgraphUrl: string, options?: SubgraphClientOptions) {
    this.url = subgraphUrl.replace(/\/$/, '');
    this.timeout = options?.timeout ?? 10_000;
  }

  /** Get global protocol statistics. */
  async getStats(): Promise<ProtocolStats> {
    const data = await this.query<{ protocolStats: ProtocolStats | null }>(`{
      protocolStats(id: "global") {
        totalDeposits totalBorrows totalRepays totalWithdrawals totalLiquidations
        totalLeaves totalNullifiers totalRelayOperations encryptedDataMode
      }
    }`);

    return data.protocolStats ?? {
      totalDeposits: '0',
      totalBorrows: '0',
      totalRepays: '0',
      totalWithdrawals: '0',
      totalLiquidations: '0',
      totalLeaves: '0',
      totalNullifiers: '0',
      totalRelayOperations: '0',
      encryptedDataMode: 0,
    };
  }

  /** Get recent protocol events, ordered by block number descending. */
  async getRecentEvents(first = 50, skip = 0): Promise<ProtocolEvent[]> {
    const data = await this.query<{ protocolEvents: ProtocolEvent[] }>(`{
      protocolEvents(first: ${first}, skip: ${skip}, orderBy: blockNumber, orderDirection: desc) {
        id opType commitment nullifier newCommitment asset protocolId
        blockNumber blockTimestamp txHash
      }
    }`);
    return data.protocolEvents;
  }

  /** Get events filtered by operation type. */
  async getEventsByType(opType: string, first = 50): Promise<ProtocolEvent[]> {
    const data = await this.query<{ protocolEvents: ProtocolEvent[] }>(`{
      protocolEvents(first: ${first}, where: { opType: "${opType}" }, orderBy: blockNumber, orderDirection: desc) {
        id opType commitment nullifier newCommitment asset protocolId
        blockNumber blockTimestamp txHash
      }
    }`);
    return data.protocolEvents;
  }

  /** Get total leaf count and recent Merkle leaves. */
  async getMerkleLeaves(first = 50, skip = 0): Promise<MerkleLeafEntry[]> {
    const data = await this.query<{ merkleLeaves: MerkleLeafEntry[] }>(`{
      merkleLeaves(first: ${first}, skip: ${skip}, orderBy: leafIndex, orderDirection: desc) {
        id commitment leafIndex blockNumber blockTimestamp
      }
    }`);
    return data.merkleLeaves;
  }

  /** Check if a nullifier exists. */
  async isNullified(nullifierHash: string): Promise<boolean> {
    const data = await this.query<{ nullifier: { id: string } | null }>(`{
      nullifier(id: "${nullifierHash.toLowerCase()}") { id }
    }`);
    return data.nullifier !== null;
  }

  /** Get encrypted note by commitment. */
  async getEncryptedNote(commitment: string): Promise<EncryptedNoteEntry | null> {
    const data = await this.query<{ encryptedNote: EncryptedNoteEntry | null }>(`{
      encryptedNote(id: "${commitment.toLowerCase()}") {
        id commitment encryptedData dataHash storageMode blockNumber blockTimestamp
      }
    }`);
    return data.encryptedNote;
  }

  /** Get recent nullifiers. */
  async getNullifiers(first = 50): Promise<NullifierEntry[]> {
    const data = await this.query<{ nullifiers: NullifierEntry[] }>(`{
      nullifiers(first: ${first}, orderBy: blockNumber, orderDirection: desc) {
        id nullifierHash blockNumber blockTimestamp txHash
      }
    }`);
    return data.nullifiers;
  }

  /** Execute a raw GraphQL query. */
  async query<T>(query: string): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    let response: Response;
    try {
      response = await fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error(`Subgraph request timed out after ${this.timeout}ms`);
      }
      throw new Error(
        `Failed to connect to subgraph: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new Error(`Subgraph returned HTTP ${response.status}`);
    }

    const json = (await response.json()) as { data?: T; errors?: Array<{ message: string }> };
    if (json.errors?.length) {
      throw new Error(`Subgraph GraphQL error: ${json.errors[0].message}`);
    }
    if (!json.data) {
      throw new Error('No data in subgraph response');
    }
    return json.data;
  }
}
