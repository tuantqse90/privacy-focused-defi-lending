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
const DEBT_ASSET = '0x000000000000000000000000bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' as `0x${string}`;
const RECIPIENT = '0x000000000000000000000000cccccccccccccccccccccccccccccccccccccccc' as `0x${string}`;

/**
 * Test public key: compressed secp256k1 public key for private key = 1 (generator point G).
 */
const TEST_PUBKEY = '0x0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798' as `0x${string}`;

const BASE_CONFIG: PrivacyClientConfig = {
  rpcUrl: 'https://rpc.example.com',
  vaultAddress: '0x0000000000000000000000000000000000000001' as `0x${string}`,
  positionManagerAddress: '0x0000000000000000000000000000000000000002' as `0x${string}`,
  relayerUrl: 'https://relayer.example.com',
  indexerUrl: 'https://indexer.example.com/graphql',
  storage: new MemoryStorageAdapter(),
};

describe('PrivacyClient ECIES encryption', () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('deposit returns encryptedData when liquidationPublicKey is configured', async () => {
    const client = new PrivacyClient({
      ...BASE_CONFIG,
      liquidationPublicKey: TEST_PUBKEY,
    });
    await client.connect();

    const result = await client.deposit({
      asset: ASSET,
      amount: 1000n,
      protocolId: 0,
      secretKey: SECRET_KEY,
    });

    expect(result.encryptedData).toBeDefined();
    expect(result.encryptedData!).toMatch(/^0x[0-9a-f]+$/);
    // Minimum hex length: (33 + 12 + 16) * 2 + 2 (0x prefix) = 124
    expect(result.encryptedData!.length).toBeGreaterThanOrEqual(124);
    expect(result.newNote).toBeDefined();
  });

  it('deposit has no encryptedData without liquidationPublicKey', async () => {
    const client = new PrivacyClient(BASE_CONFIG);
    await client.connect();

    const result = await client.deposit({
      asset: ASSET,
      amount: 1000n,
      protocolId: 0,
      secretKey: SECRET_KEY,
    });

    expect(result.encryptedData).toBeUndefined();
    expect(result.newNote).toBeDefined();
  });

  it('borrow returns encryptedData when liquidationPublicKey is configured', async () => {
    const merkleSiblings = Array(20).fill('0x0000000000000000000000000000000000000000000000000000000000000000');
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce({
        ok: true, status: 200,
        json: () => Promise.resolve({
          data: { merklePath: { siblings: merkleSiblings, pathIndices: Array(20).fill(0), root: '0xroot' } },
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true, status: 200,
        json: () => Promise.resolve({ tx_hash: 'task-borrow-enc', status: 'queued' }),
        text: () => Promise.resolve(''),
      } as Response);

    const client = new PrivacyClient({
      ...BASE_CONFIG,
      liquidationPublicKey: TEST_PUBKEY,
    });
    await client.connect();

    const depositResult = await client.deposit({
      asset: ASSET, amount: 1000n, protocolId: 0, secretKey: SECRET_KEY,
    });
    const note = depositResult.newNote!;
    note.status = NoteStatus.Active;
    note.leafIndex = 0;

    const result = await client.borrow({
      note,
      borrowAmount: 500n,
      recipient: RECIPIENT,
      secretKey: SECRET_KEY,
      maxRelayerFee: 100n,
    });

    expect(result.encryptedData).toBeDefined();
    expect(result.encryptedData!).toMatch(/^0x[0-9a-f]+$/);
    expect(result.newNote!.debt).toBe(500n);
  });
});
