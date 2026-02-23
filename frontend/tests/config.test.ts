import { describe, it, expect, vi } from 'vitest';
import { getConfig } from '../src/config.js';

describe('getConfig', () => {
  it('returns default config values', () => {
    const config = getConfig();
    expect(config.privacyClient.rpcUrl).toBe('http://localhost:8545');
    expect(config.privacyClient.vaultAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(config.privacyClient.positionManagerAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
  });

  it('includes relayer and indexer URLs', () => {
    const config = getConfig();
    expect(config.privacyClient.relayerUrl).toBe('http://localhost:3001');
    expect(config.indexerUrl).toBe('http://localhost:4000/graphql');
  });

  it('returns valid address format', () => {
    const config = getConfig();
    expect(config.privacyClient.vaultAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(config.privacyClient.positionManagerAddress).toMatch(/^0x[0-9a-fA-F]{40}$/);
  });
});
