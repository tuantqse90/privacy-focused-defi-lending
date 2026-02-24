import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PrivacyClient } from '../src/privacy-client.js';
import {
  NoteStatus,
  ConfigError,
  MemoryStorageAdapter,
} from '@privacy-defi/core';
import type { PrivacyClientConfig } from '@privacy-defi/core';

const SECRET_KEY = '0x00000000000000000000000000000000000000000000000000000000000000ab' as `0x${string}`;
const ASSET = '0x000000000000000000000000aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as `0x${string}`;
const TEST_PUBKEY = '0x0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798' as `0x${string}`;

const BASE_CONFIG: PrivacyClientConfig = {
  rpcUrl: 'https://rpc.example.com',
  vaultAddress: '0x0000000000000000000000000000000000000001' as `0x${string}`,
  positionManagerAddress: '0x0000000000000000000000000000000000000002' as `0x${string}`,
  relayerUrl: 'https://relayer.example.com',
  indexerUrl: 'https://indexer.example.com/graphql',
  storage: new MemoryStorageAdapter(),
};

describe('PrivacyClient encrypted data storage mode', () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('offchain mode submits encrypted data to indexer', async () => {
    let submittedBody: any = null;

    globalThis.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (typeof url === 'string' && url.includes('/api/v1/encrypted-notes')) {
        submittedBody = JSON.parse(init?.body as string);
        return {
          ok: true, status: 200,
          json: () => Promise.resolve({ status: 'ok' }),
          text: () => Promise.resolve(''),
        } as Response;
      }
      // Default mock for other fetches
      return {
        ok: true, status: 200,
        json: () => Promise.resolve({}),
        text: () => Promise.resolve(''),
      } as Response;
    });

    const client = new PrivacyClient({
      ...BASE_CONFIG,
      liquidationPublicKey: TEST_PUBKEY,
      encryptedDataMode: 'offchain',
    });
    await client.connect();

    const result = await client.deposit({
      asset: ASSET,
      amount: 1000n,
      protocolId: 0,
      secretKey: SECRET_KEY,
    });

    expect(result.encryptedData).toBeDefined();
    expect(submittedBody).not.toBeNull();
    expect(submittedBody.commitment).toBeDefined();
    expect(submittedBody.encrypted_data).toBe(result.encryptedData);
  });

  it('offchain mode returns encryptedDataHash', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      return {
        ok: true, status: 200,
        json: () => Promise.resolve({ status: 'ok' }),
        text: () => Promise.resolve(''),
      } as Response;
    });

    const client = new PrivacyClient({
      ...BASE_CONFIG,
      liquidationPublicKey: TEST_PUBKEY,
      encryptedDataMode: 'offchain',
    });
    await client.connect();

    const result = await client.deposit({
      asset: ASSET,
      amount: 1000n,
      protocolId: 0,
      secretKey: SECRET_KEY,
    });

    expect(result.encryptedDataHash).toBeDefined();
    expect(result.encryptedDataHash!).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('onchain mode does not submit to indexer or set hash', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy;

    const client = new PrivacyClient({
      ...BASE_CONFIG,
      liquidationPublicKey: TEST_PUBKEY,
      // encryptedDataMode defaults to undefined (onchain)
    });
    await client.connect();

    const result = await client.deposit({
      asset: ASSET,
      amount: 1000n,
      protocolId: 0,
      secretKey: SECRET_KEY,
    });

    expect(result.encryptedData).toBeDefined();
    expect(result.encryptedDataHash).toBeUndefined();
    // fetch should NOT have been called for encrypted-notes endpoint
    const calls = fetchSpy.mock.calls;
    const indexerCalls = calls.filter((c: any[]) =>
      typeof c[0] === 'string' && c[0].includes('/api/v1/encrypted-notes'),
    );
    expect(indexerCalls).toHaveLength(0);
  });

  it('offchain mode requires indexerUrl', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true, status: 200,
      json: () => Promise.resolve({ status: 'ok' }),
      text: () => Promise.resolve(''),
    } as Response);

    const client = new PrivacyClient({
      ...BASE_CONFIG,
      indexerUrl: undefined, // no indexer URL
      liquidationPublicKey: TEST_PUBKEY,
      encryptedDataMode: 'offchain',
    });
    await client.connect();

    await expect(
      client.deposit({
        asset: ASSET,
        amount: 1000n,
        protocolId: 0,
        secretKey: SECRET_KEY,
      }),
    ).rejects.toThrow('indexerUrl is required');
  });
});
