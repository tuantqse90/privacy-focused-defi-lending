import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PrivacyClient } from '../src/privacy-client.js';
import {
  NoteStatus,
  OperationType,
  ConfigError,
  InvalidDenominationError,
  AssetClass,
  MemoryStorageAdapter,
} from '@privacy-defi/core';
import type { Note, PrivacyClientConfig } from '@privacy-defi/core';

const SECRET_KEY = '0x00000000000000000000000000000000000000000000000000000000000000ab' as `0x${string}`;
const ASSET = '0x000000000000000000000000aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as `0x${string}`;
const DEBT_ASSET = '0x000000000000000000000000bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' as `0x${string}`;
const RECIPIENT = '0x000000000000000000000000cccccccccccccccccccccccccccccccccccccccc' as `0x${string}`;

const BASE_CONFIG: PrivacyClientConfig = {
  rpcUrl: 'https://rpc.example.com',
  vaultAddress: '0x0000000000000000000000000000000000000001' as `0x${string}`,
  positionManagerAddress: '0x0000000000000000000000000000000000000002' as `0x${string}`,
  relayerUrl: 'https://relayer.example.com',
  indexerUrl: 'https://indexer.example.com/graphql',
  storage: new MemoryStorageAdapter(),
};

// Mock fetch for relayer calls
function mockRelayerResponse(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as Response);
}

describe('PrivacyClient', () => {
  let client: PrivacyClient;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(async () => {
    originalFetch = globalThis.fetch;
    client = new PrivacyClient(BASE_CONFIG);
    await client.connect();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('connection', () => {
    it('should initialize and connect', () => {
      expect(client.isConnected).toBe(true);
    });

    it('should throw ConfigError if not connected', async () => {
      const fresh = new PrivacyClient(BASE_CONFIG);
      await expect(
        fresh.deposit({ asset: ASSET, amount: 100n, protocolId: 0, secretKey: SECRET_KEY }),
      ).rejects.toThrow(ConfigError);
    });

    it('should throw ConfigError without vault address', async () => {
      const bad = new PrivacyClient({ ...BASE_CONFIG, vaultAddress: '' as `0x${string}` });
      await expect(bad.connect()).rejects.toThrow(ConfigError);
    });
  });

  describe('deposit', () => {
    it('should create a new note with pending status', async () => {
      const result = await client.deposit({
        asset: ASSET,
        amount: 1000n,
        protocolId: 0,
        secretKey: SECRET_KEY,
      });

      expect(result.newNote).toBeDefined();
      expect(result.newNote!.amount).toBe(1000n);
      expect(result.newNote!.debt).toBe(0n);
      expect(result.newNote!.status).toBe(NoteStatus.Pending);
      expect(result.newNote!.commitment).toMatch(/^0x[0-9a-f]{64}$/);
    });

    it('should track deposit note in getNotes', async () => {
      await client.deposit({ asset: ASSET, amount: 100n, protocolId: 0, secretKey: SECRET_KEY });
      await client.deposit({ asset: ASSET, amount: 200n, protocolId: 1, secretKey: SECRET_KEY });

      const notes = client.getNotes();
      expect(notes).toHaveLength(2);
    });

    it('should produce unique commitments for different deposits', async () => {
      const r1 = await client.deposit({ asset: ASSET, amount: 100n, protocolId: 0, secretKey: SECRET_KEY });
      const r2 = await client.deposit({ asset: ASSET, amount: 100n, protocolId: 0, secretKey: SECRET_KEY });

      expect(r1.newNote!.commitment).not.toBe(r2.newNote!.commitment);
    });
  });

  describe('borrow', () => {
    it('should relay borrow and create new note with debt', async () => {
      // First: mock indexer for Merkle path
      const merkleSiblings = Array(20).fill('0x0000000000000000000000000000000000000000000000000000000000000000');
      const fetchMock = vi.fn()
        .mockResolvedValueOnce({
          // GraphQL call for Merkle path
          ok: true, status: 200,
          json: () => Promise.resolve({
            data: { merklePath: { siblings: merkleSiblings, pathIndices: Array(20).fill(0), root: '0xroot' } },
          }),
        } as Response)
        .mockResolvedValueOnce({
          // POST /relay
          ok: true, status: 200,
          json: () => Promise.resolve({ tx_hash: 'task-borrow-1', status: 'queued' }),
          text: () => Promise.resolve(''),
        } as Response);
      globalThis.fetch = fetchMock;

      // Create a note first (using deposit internals)
      const depositResult = await client.deposit({
        asset: ASSET, amount: 1000n, protocolId: 0, secretKey: SECRET_KEY,
      });
      const note = depositResult.newNote!;
      // Simulate confirmation
      note.status = NoteStatus.Active;
      note.leafIndex = 0;

      const result = await client.borrow({
        note,
        borrowAmount: 500n,
        recipient: RECIPIENT,
        secretKey: SECRET_KEY,
        maxRelayerFee: 100n,
      });

      expect(result.txHash).toBe('task-borrow-1');
      expect(result.newNote!.debt).toBe(500n);
      expect(result.nullifiedCommitment).toBe(note.commitment);
    });
  });

  describe('repay', () => {
    it('should relay repay and reduce debt', async () => {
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
          json: () => Promise.resolve({ tx_hash: 'task-repay-1', status: 'queued' }),
          text: () => Promise.resolve(''),
        } as Response);

      const depositResult = await client.deposit({
        asset: ASSET, amount: 1000n, protocolId: 0, secretKey: SECRET_KEY,
      });
      const note = depositResult.newNote!;
      note.status = NoteStatus.Active;
      note.leafIndex = 0;
      note.debt = 500n;
      note.debtAsset = DEBT_ASSET;

      const result = await client.repay({
        note,
        repayAmount: 200n,
        secretKey: SECRET_KEY,
        maxRelayerFee: 50n,
      });

      expect(result.txHash).toBe('task-repay-1');
      expect(result.newNote!.debt).toBe(300n);
    });
  });

  describe('withdraw', () => {
    it('should relay withdraw and reduce collateral', async () => {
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
          json: () => Promise.resolve({ tx_hash: 'task-withdraw-1', status: 'queued' }),
          text: () => Promise.resolve(''),
        } as Response);

      const depositResult = await client.deposit({
        asset: ASSET, amount: 1000n, protocolId: 0, secretKey: SECRET_KEY,
      });
      const note = depositResult.newNote!;
      note.status = NoteStatus.Active;
      note.leafIndex = 0;

      const result = await client.withdraw({
        note,
        withdrawAmount: 300n,
        recipient: RECIPIENT,
        secretKey: SECRET_KEY,
        maxRelayerFee: 50n,
      });

      expect(result.txHash).toBe('task-withdraw-1');
      expect(result.newNote!.amount).toBe(700n);
      expect(result.nullifiedCommitment).toBe(note.commitment);
    });

    it('should not create new note on full withdrawal', async () => {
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
          json: () => Promise.resolve({ tx_hash: 'task-withdraw-full', status: 'queued' }),
          text: () => Promise.resolve(''),
        } as Response);

      const depositResult = await client.deposit({
        asset: ASSET, amount: 1000n, protocolId: 0, secretKey: SECRET_KEY,
      });
      const note = depositResult.newNote!;
      note.status = NoteStatus.Active;
      note.leafIndex = 0;

      const result = await client.withdraw({
        note,
        withdrawAmount: 1000n, // Full
        recipient: RECIPIENT,
        secretKey: SECRET_KEY,
        maxRelayerFee: 50n,
      });

      expect(result.newNote).toBeUndefined();
    });
  });

  describe('getNotes', () => {
    it('should filter by status', async () => {
      await client.deposit({ asset: ASSET, amount: 100n, protocolId: 0, secretKey: SECRET_KEY });
      await client.deposit({ asset: ASSET, amount: 200n, protocolId: 0, secretKey: SECRET_KEY });

      const pending = client.getNotes(NoteStatus.Pending);
      const active = client.getNotes(NoteStatus.Active);
      expect(pending).toHaveLength(2);
      expect(active).toHaveLength(0);
    });
  });

  describe('estimateFee', () => {
    it('should proxy to relayer client', async () => {
      globalThis.fetch = mockRelayerResponse(200, {
        operation_type: 'borrow',
        estimated_gas: 300000,
        gas_price_wei: 50000000000,
        fee_wei: 15000000000000000,
      });

      const fee = await client.estimateFee(OperationType.Borrow);
      expect(fee.operationType).toBe('borrow');
      expect(fee.estimatedGas).toBe(300000);
    });

    it('should throw ConfigError without relayer', async () => {
      const noRelayer = new PrivacyClient({ ...BASE_CONFIG, relayerUrl: undefined });
      await noRelayer.connect();
      await expect(noRelayer.estimateFee(OperationType.Borrow)).rejects.toThrow(ConfigError);
    });
  });

  describe('getHealthFactor', () => {
    it('should compute health factor for a note', async () => {
      const depositResult = await client.deposit({
        asset: ASSET, amount: 100n * 10n ** 18n, protocolId: 0, secretKey: SECRET_KEY,
      });
      const note = depositResult.newNote!;
      // Simulate debt
      (note as any).debt = 50n * 10n ** 18n;

      const hf = client.getHealthFactor(
        note,
        2000n * 10n ** 18n,  // priceCollateral
        1n * 10n ** 18n,     // priceDebt
        (10n ** 18n * 80n) / 100n,  // 80% LT
      );
      expect(hf.isHealthy).toBe(true);
      expect(hf.healthFactor).toBeGreaterThan(1);
    });
  });

  describe('view key integration', () => {
    const viewKeySeed = new Uint8Array(32);
    for (let i = 0; i < 32; i++) viewKeySeed[i] = i + 1;

    it('should initialize ViewKeyManager when seed is provided', async () => {
      const vkClient = new PrivacyClient({ ...BASE_CONFIG, viewKeySeed });
      await vkClient.connect();
      expect(vkClient.viewKeyManager).not.toBeNull();
      expect(vkClient.viewKeyManager!.isInitialized).toBe(true);
    });

    it('should not initialize ViewKeyManager without seed', async () => {
      expect(client.viewKeyManager).toBeNull();
    });

    it('should produce viewKeyEncryptedData on deposit', async () => {
      const vkClient = new PrivacyClient({ ...BASE_CONFIG, viewKeySeed });
      await vkClient.connect();

      const result = await vkClient.deposit({
        asset: ASSET,
        amount: 1000n,
        protocolId: 0,
        secretKey: SECRET_KEY,
      });

      expect(result.viewKeyEncryptedData).toBeDefined();
      expect(result.viewKeyEncryptedData).toMatch(/^0x[0-9a-f]+$/);
    });

    it('should decrypt viewKeyEncryptedData with ViewKeyManager', async () => {
      const vkClient = new PrivacyClient({ ...BASE_CONFIG, viewKeySeed });
      await vkClient.connect();

      const result = await vkClient.deposit({
        asset: ASSET,
        amount: 1000n,
        protocolId: 0,
        secretKey: SECRET_KEY,
      });

      const decrypted = vkClient.viewKeyManager!.decryptWithViewKey(
        result.newNote!.commitment,
        result.viewKeyEncryptedData!,
      );
      expect(decrypted.amount).toBe('1000');
      expect(decrypted.debt).toBe('0');
    });

    it('should not produce viewKeyEncryptedData without seed', async () => {
      const result = await client.deposit({
        asset: ASSET,
        amount: 1000n,
        protocolId: 0,
        secretKey: SECRET_KEY,
      });

      expect(result.viewKeyEncryptedData).toBeUndefined();
    });
  });

  describe('denomination validation', () => {
    it('should reject invalid denomination when validateDenominations is enabled', async () => {
      const validatingClient = new PrivacyClient({
        ...BASE_CONFIG,
        validateDenominations: true,
      });
      await validatingClient.connect();

      await expect(
        validatingClient.deposit({
          asset: ASSET,
          amount: 1337000000000000000n, // 1.337 ETH — not a valid denomination
          protocolId: 0,
          secretKey: SECRET_KEY,
          assetClass: AssetClass.ETH,
        }),
      ).rejects.toThrow(InvalidDenominationError);
    });

    it('should accept valid denomination when validateDenominations is enabled', async () => {
      const validatingClient = new PrivacyClient({
        ...BASE_CONFIG,
        validateDenominations: true,
      });
      await validatingClient.connect();

      const result = await validatingClient.deposit({
        asset: ASSET,
        amount: 1000000000000000000n, // 1 ETH — valid
        protocolId: 0,
        secretKey: SECRET_KEY,
        assetClass: AssetClass.ETH,
      });

      expect(result.newNote).toBeDefined();
      expect(result.newNote!.amount).toBe(1000000000000000000n);
    });

    it('should skip validation when validateDenominations is false (default)', async () => {
      // Default client has no validateDenominations flag
      const result = await client.deposit({
        asset: ASSET,
        amount: 1337n, // Arbitrary amount — no validation
        protocolId: 0,
        secretKey: SECRET_KEY,
      });

      expect(result.newNote).toBeDefined();
      expect(result.newNote!.amount).toBe(1337n);
    });
  });
});
