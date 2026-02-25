import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PrivacyClient } from '../src/privacy-client.js';
import {
  ConfigError,
  InvalidDenominationError,
  AssetClass,
  MemoryStorageAdapter,
} from '@privacy-defi/core';
import type { PrivacyClientConfig, DepositParams } from '@privacy-defi/core';

const SECRET_KEY = '0x00000000000000000000000000000000000000000000000000000000000000ab' as `0x${string}`;
const ASSET = '0x000000000000000000000000aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as `0x${string}`;

const BASE_CONFIG: PrivacyClientConfig = {
  rpcUrl: 'https://rpc.example.com',
  vaultAddress: '0x0000000000000000000000000000000000000001' as `0x${string}`,
  positionManagerAddress: '0x0000000000000000000000000000000000000002' as `0x${string}`,
  relayerUrl: 'https://relayer.example.com',
  indexerUrl: 'https://indexer.example.com/graphql',
  storage: new MemoryStorageAdapter(),
};

describe('PrivacyClient.batchDeposit', () => {
  let client: PrivacyClient;

  beforeEach(async () => {
    client = new PrivacyClient(BASE_CONFIG);
    await client.connect();
  });

  it('should create notes for a batch of deposits', async () => {
    const params: DepositParams[] = [
      { asset: ASSET, amount: 1000n, protocolId: 0, secretKey: SECRET_KEY },
      { asset: ASSET, amount: 2000n, protocolId: 0, secretKey: SECRET_KEY },
      { asset: ASSET, amount: 3000n, protocolId: 0, secretKey: SECRET_KEY },
    ];

    const results = await client.batchDeposit(params);

    expect(results).toHaveLength(3);
    expect(results[0].newNote).toBeDefined();
    expect(results[0].newNote!.amount).toBe(1000n);
    expect(results[1].newNote!.amount).toBe(2000n);
    expect(results[2].newNote!.amount).toBe(3000n);
  });

  it('should create notes with unique commitments', async () => {
    const params: DepositParams[] = [
      { asset: ASSET, amount: 1000n, protocolId: 0, secretKey: SECRET_KEY },
      { asset: ASSET, amount: 1000n, protocolId: 0, secretKey: SECRET_KEY },
    ];

    const results = await client.batchDeposit(params);

    expect(results[0].newNote!.commitment).not.toBe(results[1].newNote!.commitment);
  });

  it('should validate denominations when enabled', async () => {
    const strictClient = new PrivacyClient({
      ...BASE_CONFIG,
      validateDenominations: true,
    });
    await strictClient.connect();

    const params: DepositParams[] = [
      { asset: ASSET, amount: 999n, protocolId: 0, secretKey: SECRET_KEY, assetClass: AssetClass.ETH },
    ];

    await expect(strictClient.batchDeposit(params)).rejects.toThrow(InvalidDenominationError);
  });

  it('should reject empty batch', async () => {
    await expect(client.batchDeposit([])).rejects.toThrow(ConfigError);
  });

  it('should reject oversized batch', async () => {
    const params: DepositParams[] = Array.from({ length: 11 }, () => ({
      asset: ASSET,
      amount: 1000n,
      protocolId: 0,
      secretKey: SECRET_KEY,
    }));

    await expect(client.batchDeposit(params)).rejects.toThrow(ConfigError);
  });

  it('should throw if not connected', async () => {
    const fresh = new PrivacyClient(BASE_CONFIG);
    await expect(
      fresh.batchDeposit([{ asset: ASSET, amount: 1000n, protocolId: 0, secretKey: SECRET_KEY }]),
    ).rejects.toThrow(ConfigError);
  });
});
