import type { StorageAdapter } from './types/config.js';

/** In-memory storage adapter for testing and CLI usage. */
export class MemoryStorageAdapter implements StorageAdapter {
  private store = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}

/**
 * LocalStorage adapter for browser usage.
 * Falls back to MemoryStorageAdapter if localStorage is unavailable.
 */
export class LocalStorageAdapter implements StorageAdapter {
  private prefix: string;
  private fallback: MemoryStorageAdapter | null = null;

  constructor(prefix = 'privacy-defi:') {
    this.prefix = prefix;
    if (typeof globalThis.localStorage === 'undefined') {
      this.fallback = new MemoryStorageAdapter();
    }
  }

  async get(key: string): Promise<string | null> {
    if (this.fallback) return this.fallback.get(key);
    return globalThis.localStorage.getItem(this.prefix + key);
  }

  async set(key: string, value: string): Promise<void> {
    if (this.fallback) return this.fallback.set(key, value);
    globalThis.localStorage.setItem(this.prefix + key, value);
  }

  async delete(key: string): Promise<void> {
    if (this.fallback) return this.fallback.delete(key);
    globalThis.localStorage.removeItem(this.prefix + key);
  }
}
