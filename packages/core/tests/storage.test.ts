import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryStorageAdapter } from '../src/storage.js';

describe('MemoryStorageAdapter', () => {
  let storage: MemoryStorageAdapter;

  beforeEach(() => {
    storage = new MemoryStorageAdapter();
  });

  it('should return null for missing keys', async () => {
    expect(await storage.get('nonexistent')).toBeNull();
  });

  it('should store and retrieve values', async () => {
    await storage.set('key1', 'value1');
    expect(await storage.get('key1')).toBe('value1');
  });

  it('should delete values', async () => {
    await storage.set('key1', 'value1');
    await storage.delete('key1');
    expect(await storage.get('key1')).toBeNull();
  });
});
