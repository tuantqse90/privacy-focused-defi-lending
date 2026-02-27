import { useState, useEffect, useCallback, useRef } from 'react';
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
  refresh: () => void;
  lookupCommitment: (hash: string) => Promise<CommitmentResult | null>;
}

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
  merkleTree { root leafCount depth }
  activeNotes: encryptedNotes(onlyActive: true) { commitment }
  allNotes: encryptedNotes(onlyActive: false) { commitment nullifier }
  events(limit: 50) { id eventType commitment nullifier blockNumber txHash }
}`;

const COUNTS_QUERY = `{
  events(limit: 1000) { eventType }
}`;

export function useExplorerData(): ExplorerData {
  const [merkleTree, setMerkleTree] = useState<MerkleTreeData | null>(null);
  const [anonymity, setAnonymity] = useState({ active: 0, nullified: 0, total: 0 });
  const [eventCounts, setEventCounts] = useState<Record<string, number>>({});
  const [recentEvents, setRecentEvents] = useState<EventEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const [stats, counts] = await Promise.all([
        queryIndexer<{
          merkleTree: MerkleTreeData;
          activeNotes: { commitment: string }[];
          allNotes: { commitment: string; nullifier: string | null }[];
          events: EventEntry[];
        }>(STATS_QUERY),
        queryIndexer<{ events: { eventType: string }[] }>(COUNTS_QUERY),
      ]);

      setMerkleTree(stats.merkleTree);

      const activeCount = stats.activeNotes.length;
      const totalCount = stats.allNotes.length;
      const nullifiedCount = stats.allNotes.filter((n) => n.nullifier != null).length;
      setAnonymity({ active: activeCount, nullified: nullifiedCount, total: totalCount });

      const cMap: Record<string, number> = {};
      for (const e of counts.events) {
        cMap[e.eventType] = (cMap[e.eventType] ?? 0) + 1;
      }
      setEventCounts(cMap);
      setRecentEvents(stats.events);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load explorer data');
    } finally {
      setIsLoading(false);
    }
  }, []);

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
    try {
      const data = await queryIndexer<{ encryptedNote: CommitmentResult | null }>(
        `{ encryptedNote(commitment: "${hash}") { commitment status blockNumber txHash hasEncryptedData storageMode keyVersion } }`,
      );
      return data.encryptedNote;
    } catch {
      return null;
    }
  }, []);

  return {
    merkleTree,
    anonymity,
    eventCounts,
    recentEvents,
    isLoading,
    error,
    lastUpdated,
    refresh,
    lookupCommitment,
  };
}
