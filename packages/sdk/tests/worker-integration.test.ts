import { describe, it, expect, vi } from 'vitest';
import { PrivacyClient } from '../src/privacy-client.js';
import type { ProofProgress } from '@privacy-defi/core';

const BASE_CONFIG = {
  rpcUrl: 'http://localhost:8545',
  vaultAddress: '0x1111111111111111111111111111111111111111' as `0x${string}`,
  positionManagerAddress: '0x2222222222222222222222222222222222222222' as `0x${string}`,
};

const DEPOSIT_PARAMS = {
  asset: '0x3333333333333333333333333333333333333333' as `0x${string}`,
  amount: 1000000000000000000n,
  protocolId: 0,
  secretKey: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as `0x${string}`,
};

describe('PrivacyClient worker integration', () => {
  it('uses WorkerProofGenerator with useWorker: true but falls back gracefully', async () => {
    // In Node.js/vitest, Worker is not available — should fall back to direct ProofGenerator
    const client = new PrivacyClient({ ...BASE_CONFIG, useWorker: true });
    await client.connect();
    expect(client.isConnected).toBe(true);

    const result = await client.deposit(DEPOSIT_PARAMS);
    expect(result.txHash).toBeDefined();
    expect(result.newNote).toBeDefined();
  });

  it('works normally with useWorker: false (default)', async () => {
    const client = new PrivacyClient(BASE_CONFIG);
    await client.connect();
    expect(client.isConnected).toBe(true);

    const result = await client.deposit(DEPOSIT_PARAMS);
    expect(result.txHash).toBeDefined();
  });

  it('fires onProofProgress during deposit', async () => {
    const client = new PrivacyClient({ ...BASE_CONFIG, useWorker: true });
    await client.connect();

    const progressEvents: ProofProgress[] = [];
    const result = await client.deposit({
      ...DEPOSIT_PARAMS,
      onProofProgress: (p) => progressEvents.push(p),
    });

    expect(result.txHash).toBeDefined();
    // In fallback mode, we get at least preparing + done
    expect(progressEvents.length).toBeGreaterThanOrEqual(2);
    expect(progressEvents[0].stage).toBe('preparing');
    expect(progressEvents[progressEvents.length - 1].stage).toBe('done');
  });

  it('destroy() is safe and can be called multiple times', async () => {
    const client = new PrivacyClient({ ...BASE_CONFIG, useWorker: true });
    await client.connect();
    expect(client.isConnected).toBe(true);

    client.destroy();
    expect(client.isConnected).toBe(false);

    // Safe to call again
    expect(() => client.destroy()).not.toThrow();
  });

  it('destroy() is safe without useWorker', async () => {
    const client = new PrivacyClient(BASE_CONFIG);
    await client.connect();
    client.destroy();
    expect(client.isConnected).toBe(false);
  });
});
