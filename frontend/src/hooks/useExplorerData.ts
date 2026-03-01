import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { SubgraphClient } from '@privacy-defi/sdk';
import { DEFAULT_CONFIG } from '../config.js';

interface MerkleTreeData {
  root: string;
  leafCount: number;
  depth: number;
}

interface EventEntry {
  id: string;
  eventType: string;
  commitment: string | null;
  nullifier: string | null;
  blockNumber: number;
  txHash: string;
}

interface CommitmentResult {
  commitment: string;
  status: string;
  blockNumber: number;
  txHash: string;
  hasEncryptedData: boolean;
  storageMode: string;
  keyVersion: number;
}

export interface ExplorerData {
  merkleTree: MerkleTreeData | null;
  anonymity: { active: number; nullified: number; total: number };
  eventCounts: Record<string, number>;
  recentEvents: EventEntry[];
  isLoading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  dataSource: 'subgraph' | 'indexer';
  refresh: () => void;
  lookupCommitment: (hash: string) => Promise<CommitmentResult | null>;
}

// --- Python indexer fetcher (original) ---

async function queryIndexer<T>(query: string): Promise<T> {
  const res = await fetch(DEFAULT_CONFIG.indexerUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`Indexer error: ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(json.errors[0]?.message ?? 'GraphQL error');
  return json.data as T;
}

const STATS_QUERY = `{
  merkleTree { root nextLeafIndex depth }
  activeNotes: encryptedNotes(onlyActive: true) { commitment }
  allNotes: encryptedNotes(onlyActive: false) { commitment isNullified }
  events(limit: 50) { eventType commitment nullifier blockNumber txHash logIndex }
}`;

const COUNTS_QUERY = `{
  events(limit: 1000) { eventType }
}`;

interface IndexerResult {
  merkleTree: MerkleTreeData;
  anonymity: { active: number; nullified: number; total: number };
  eventCounts: Record<string, number>;
  recentEvents: EventEntry[];
}

async function fetchFromIndexer(): Promise<IndexerResult> {
  const [stats, counts] = await Promise.all([
    queryIndexer<{
      merkleTree: { root: string; nextLeafIndex: number; depth: number };
      activeNotes: { commitment: string }[];
      allNotes: { commitment: string; isNullified: boolean }[];
      events: (EventEntry & { logIndex: number })[];
    }>(STATS_QUERY),
    queryIndexer<{ events: { eventType: string }[] }>(COUNTS_QUERY),
  ]);

  const activeCount = stats.activeNotes.length;
  const totalCount = stats.allNotes.length;
  const nullifiedCount = stats.allNotes.filter((n) => n.isNullified).length;

  const cMap: Record<string, number> = {};
  for (const e of counts.events) {
    cMap[e.eventType] = (cMap[e.eventType] ?? 0) + 1;
  }

  return {
    merkleTree: {
      root: stats.merkleTree.root,
      leafCount: stats.merkleTree.nextLeafIndex,
      depth: stats.merkleTree.depth,
    },
    anonymity: { active: activeCount, nullified: nullifiedCount, total: totalCount },
    eventCounts: cMap,
    recentEvents: stats.events.map((e, i) => ({
      id: `${e.blockNumber}-${e.logIndex ?? i}`,
      eventType: e.eventType,
      commitment: e.commitment,
      nullifier: e.nullifier,
      blockNumber: e.blockNumber,
      txHash: e.txHash,
    })),
  };
}

// --- Subgraph fetcher ---

async function fetchFromSubgraph(client: SubgraphClient): Promise<IndexerResult> {
  const [stats, events] = await Promise.all([
    client.getStats(),
    client.getRecentEvents(50),
  ]);

  const totalLeaves = parseInt(stats.totalLeaves, 10);
  const totalNullifiers = parseInt(stats.totalNullifiers, 10);
  const activeCount = totalLeaves - totalNullifiers;

  const eventCounts: Record<string, number> = {};
  if (parseInt(stats.totalDeposits, 10) > 0) eventCounts['Deposit'] = parseInt(stats.totalDeposits, 10);
  if (parseInt(stats.totalBorrows, 10) > 0) eventCounts['Borrow'] = parseInt(stats.totalBorrows, 10);
  if (parseInt(stats.totalRepays, 10) > 0) eventCounts['Repay'] = parseInt(stats.totalRepays, 10);
  if (parseInt(stats.totalWithdrawals, 10) > 0) eventCounts['Withdraw'] = parseInt(stats.totalWithdrawals, 10);
  if (parseInt(stats.totalLiquidations, 10) > 0) eventCounts['Liquidate'] = parseInt(stats.totalLiquidations, 10);

  const recentEvents: EventEntry[] = events.map((e) => ({
    id: e.id,
    eventType: e.opType,
    commitment: e.commitment,
    nullifier: e.nullifier,
    blockNumber: parseInt(e.blockNumber, 10),
    txHash: e.txHash,
  }));

  return {
    merkleTree: {
      root: '—',
      leafCount: totalLeaves,
      depth: 20,
    },
    anonymity: { active: activeCount, nullified: totalNullifiers, total: totalLeaves },
    eventCounts,
    recentEvents,
  };
}

// --- Hook ---

export function useExplorerData(): ExplorerData {
  const subgraphClient = useMemo(() => {
    if (DEFAULT_CONFIG.subgraphUrl) {
      return new SubgraphClient(DEFAULT_CONFIG.subgraphUrl);
    }
    return null;
  }, []);

  const [merkleTree, setMerkleTree] = useState<MerkleTreeData | null>(null);
  const [anonymity, setAnonymity] = useState({ active: 0, nullified: 0, total: 0 });
  const [eventCounts, setEventCounts] = useState<Record<string, number>>({});
  const [recentEvents, setRecentEvents] = useState<EventEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [dataSource, setDataSource] = useState<'subgraph' | 'indexer'>(
    subgraphClient ? 'subgraph' : 'indexer',
  );
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      let result: IndexerResult;

      if (subgraphClient) {
        try {
          result = await fetchFromSubgraph(subgraphClient);
          setDataSource('subgraph');
        } catch {
          // Fallback to Python indexer
          result = await fetchFromIndexer();
          setDataSource('indexer');
        }
      } else {
        result = await fetchFromIndexer();
        setDataSource('indexer');
      }

      setMerkleTree(result.merkleTree);
      setAnonymity(result.anonymity);
      setEventCounts(result.eventCounts);
      setRecentEvents(result.recentEvents);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load explorer data');
    } finally {
      setIsLoading(false);
    }
  }, [subgraphClient]);

  const refresh = useCallback(() => {
    setIsLoading(true);
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchData();
    intervalRef.current = setInterval(fetchData, 30_000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [fetchData]);

  const lookupCommitment = useCallback(async (hash: string): Promise<CommitmentResult | null> => {
    // Subgraph can look up encrypted notes
    if (subgraphClient) {
      try {
        const note = await subgraphClient.getEncryptedNote(hash);
        if (note) {
          return {
            commitment: note.commitment,
            status: 'found',
            blockNumber: parseInt(note.blockNumber, 10),
            txHash: '',
            hasEncryptedData: note.encryptedData !== null,
            storageMode: note.storageMode,
            keyVersion: 0,
          };
        }
      } catch {
        // Fallback below
      }
    }

    // Fallback to Python indexer
    try {
      const data = await queryIndexer<{ encryptedNote: { commitment: string; blockNumber: number; txHash: string; hasData: boolean; storageMode: string; keyVersion: number; isNullified: boolean } | null }>(
        `{ encryptedNote(commitment: "${hash}") { commitment blockNumber txHash hasData storageMode keyVersion isNullified } }`,
      );
      if (!data.encryptedNote) return null;
      return {
        commitment: data.encryptedNote.commitment,
        status: data.encryptedNote.isNullified ? 'nullified' : 'active',
        blockNumber: data.encryptedNote.blockNumber,
        txHash: data.encryptedNote.txHash,
        hasEncryptedData: data.encryptedNote.hasData,
        storageMode: data.encryptedNote.storageMode,
        keyVersion: data.encryptedNote.keyVersion,
      };
    } catch {
      return null;
    }
  }, [subgraphClient]);

  return {
    merkleTree,
    anonymity,
    eventCounts,
    recentEvents,
    isLoading,
    error,
    lastUpdated,
    dataSource,
    refresh,
    lookupCommitment,
  };
}
