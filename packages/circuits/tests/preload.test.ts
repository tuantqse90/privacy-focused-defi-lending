import { describe, it, expect } from 'vitest';
import { ProofGenerator } from '../src/proof-generator.js';

describe('ProofGenerator preload', () => {
  it('should initialize without errors (stub WASM)', async () => {
    const pg = new ProofGenerator();
    expect(pg.isInitialized).toBe(false);
    await pg.initialize();
    expect(pg.isInitialized).toBe(true);
  });
});
