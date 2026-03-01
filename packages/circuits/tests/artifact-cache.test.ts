import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ArtifactCache } from '../src/artifact-cache.js';
import { CIRCUIT_IDS } from '@privacy-defi/core';

// Mock fetch for artifact loading
const mockArtifact = { bytecode: '0xdead', abi: { parameters: [] } };

describe('ArtifactCache', () => {
  let cache: ArtifactCache;

  beforeEach(() => {
    cache = new ArtifactCache('/test-circuits');
    vi.restoreAllMocks();
  });

  it('should fetch artifact from network on first access', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockArtifact,
    });

    const result = await cache.get(CIRCUIT_IDS.DEPOSIT);
    expect(result).toEqual(mockArtifact);
    expect(fetch).toHaveBeenCalledWith('/test-circuits/deposit.json');
  });

  it('should return cached artifact on second access', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockArtifact,
    });

    await cache.get(CIRCUIT_IDS.DEPOSIT);
    await cache.get(CIRCUIT_IDS.DEPOSIT);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('should throw for unknown circuit ID', async () => {
    await expect(cache.get(999)).rejects.toThrow('Unknown circuit ID');
  });

  it('should throw on fetch failure', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
    });

    await expect(cache.get(CIRCUIT_IDS.DEPOSIT)).rejects.toThrow('Failed to fetch');
  });

  it('should clear memory cache', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockArtifact,
    });

    await cache.get(CIRCUIT_IDS.DEPOSIT);
    await cache.clear();
    await cache.get(CIRCUIT_IDS.DEPOSIT);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('should invalidate specific circuit', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockArtifact,
    });

    await cache.get(CIRCUIT_IDS.BORROW);
    await cache.invalidate(CIRCUIT_IDS.BORROW);
    await cache.get(CIRCUIT_IDS.BORROW);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('should preload multiple circuits', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockArtifact,
    });

    await cache.preload([CIRCUIT_IDS.DEPOSIT, CIRCUIT_IDS.BORROW]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
