/**
 * 2-level cache for ACIR circuit JSON artifacts.
 *
 * Level 1: In-memory Map (instant access for same-session reuse).
 * Level 2: IndexedDB (persists across sessions, offline PWA support).
 *
 * Artifacts are lazily fetched from a configurable base URL and cached
 * with version-based invalidation.
 */

import { CIRCUIT_IDS, CIRCUIT_NAMES } from '@privacy-defi/core';

/** Compiled ACIR circuit artifact (JSON object from Noir compilation). */
export type CircuitArtifact = Record<string, unknown>;

/** Default base URL for circuit artifacts served from frontend public/. */
const DEFAULT_BASE_URL = '/circuits';

/** IndexedDB database name. */
const DB_NAME = 'shadowlend-circuits';
/** IndexedDB object store name. */
const STORE_NAME = 'artifacts';
/** Current cache version — bump when circuits are recompiled. */
const CACHE_VERSION = 1;

/** Map circuit ID → JSON filename (without extension). */
const CIRCUIT_FILE_NAMES: Record<number, string> = {
  [CIRCUIT_IDS.DEPOSIT]: 'deposit',
  [CIRCUIT_IDS.BORROW]: 'borrow',
  [CIRCUIT_IDS.REPAY]: 'repay',
  [CIRCUIT_IDS.WITHDRAW]: 'withdraw',
  [CIRCUIT_IDS.LIQUIDATE]: 'liquidate',
};

interface CacheEntry {
  version: number;
  artifact: CircuitArtifact;
}

export class ArtifactCache {
  private memoryCache = new Map<number, CircuitArtifact>();
  private baseUrl: string;

  constructor(baseUrl: string = DEFAULT_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  /**
   * Get a circuit artifact, checking memory → IndexedDB → network.
   */
  async get(circuitId: number): Promise<CircuitArtifact> {
    // L1: memory
    const mem = this.memoryCache.get(circuitId);
    if (mem) return mem;

    // L2: IndexedDB
    const idb = await this.getFromIndexedDB(circuitId);
    if (idb) {
      this.memoryCache.set(circuitId, idb);
      return idb;
    }

    // L3: network fetch
    const artifact = await this.fetchArtifact(circuitId);
    this.memoryCache.set(circuitId, artifact);
    await this.putToIndexedDB(circuitId, artifact);
    return artifact;
  }

  /** Preload multiple circuits in parallel. */
  async preload(circuitIds: number[]): Promise<void> {
    await Promise.all(circuitIds.map((id) => this.get(id)));
  }

  /** Clear all cached artifacts (memory + IndexedDB). */
  async clear(): Promise<void> {
    this.memoryCache.clear();
    await this.clearIndexedDB();
  }

  /** Invalidate a specific circuit (e.g., after recompilation). */
  async invalidate(circuitId: number): Promise<void> {
    this.memoryCache.delete(circuitId);
    await this.deleteFromIndexedDB(circuitId);
  }

  // ---- Private: Network ----

  private async fetchArtifact(circuitId: number): Promise<CircuitArtifact> {
    const fileName = CIRCUIT_FILE_NAMES[circuitId];
    if (!fileName) {
      throw new Error(
        `Unknown circuit ID: ${circuitId}. Known: ${Object.keys(CIRCUIT_FILE_NAMES).join(', ')}`,
      );
    }

    const url = `${this.baseUrl}/${fileName}.json`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(
        `Failed to fetch circuit artifact for ${(CIRCUIT_NAMES as Record<number, string>)[circuitId] ?? circuitId}: ${response.status} ${response.statusText}`,
      );
    }

    const artifact: CircuitArtifact = await response.json();
    return artifact;
  }

  // ---- Private: IndexedDB ----

  private openDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB not available'));
        return;
      }

      const request = indexedDB.open(DB_NAME, CACHE_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  private async getFromIndexedDB(circuitId: number): Promise<CircuitArtifact | null> {
    try {
      const db = await this.openDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const request = store.get(circuitId);
        request.onsuccess = () => {
          const entry = request.result as CacheEntry | undefined;
          if (entry && entry.version === CACHE_VERSION) {
            resolve(entry.artifact);
          } else {
            resolve(null);
          }
        };
        request.onerror = () => resolve(null);
        tx.oncomplete = () => db.close();
      });
    } catch {
      return null; // IndexedDB unavailable
    }
  }

  private async putToIndexedDB(circuitId: number, artifact: CircuitArtifact): Promise<void> {
    try {
      const db = await this.openDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const entry: CacheEntry = { version: CACHE_VERSION, artifact };
        store.put(entry, circuitId);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      });
    } catch {
      // IndexedDB unavailable — memory cache still works
    }
  }

  private async deleteFromIndexedDB(circuitId: number): Promise<void> {
    try {
      const db = await this.openDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(circuitId);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      });
    } catch {
      // ignore
    }
  }

  private async clearIndexedDB(): Promise<void> {
    try {
      const db = await this.openDB();
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.clear();
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      });
    } catch {
      // ignore
    }
  }
}
