import { describe, it, expect, beforeEach } from 'vitest';
import { ViewKeyManager } from '../src/view-key-manager.js';
import type { PositionMetadata } from '@privacy-defi/core';

const TEST_SEED = new Uint8Array(32);
for (let i = 0; i < 32; i++) TEST_SEED[i] = i;

const TEST_COMMITMENT = '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890' as `0x${string}`;

const TEST_METADATA: PositionMetadata = {
  owner: '0x1234567890abcdef1234567890abcdef12345678',
  asset: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  amount: '1000000000000000000',
  debt: '0',
  debtAsset: '0x0000000000000000000000000000000000000000',
  protocol: 0,
  nonce: '42',
};

describe('ViewKeyManager', () => {
  let manager: ViewKeyManager;

  beforeEach(() => {
    manager = new ViewKeyManager();
  });

  it('should throw if not initialized', () => {
    expect(manager.isInitialized).toBe(false);
    expect(() => manager.fullViewPublicKey).toThrow('not initialized');
  });

  it('should initialize from seed', () => {
    manager.init(TEST_SEED);
    expect(manager.isInitialized).toBe(true);
    expect(manager.fullViewPublicKey).toMatch(/^0x[0-9a-f]{64}$/);
    expect(manager.incomingViewPublicKey).toMatch(/^0x[0-9a-f]{64}$/);
    expect(manager.fullViewPublicKey).not.toBe(manager.incomingViewPublicKey);
  });

  it('should reject invalid seed length', () => {
    expect(() => manager.init(new Uint8Array(16))).toThrow('32 bytes');
  });

  it('should encrypt and decrypt position metadata', () => {
    manager.init(TEST_SEED);

    const encrypted = manager.encryptForViewKey(TEST_COMMITMENT, TEST_METADATA);
    expect(encrypted).toMatch(/^0x[0-9a-f]+$/);

    const decrypted = manager.decryptWithViewKey(TEST_COMMITMENT, encrypted);
    expect(decrypted.owner).toBe(TEST_METADATA.owner);
    expect(decrypted.amount).toBe(TEST_METADATA.amount);
    expect(decrypted.protocol).toBe(TEST_METADATA.protocol);
  });

  it('should export and restore from bundle', () => {
    manager.init(TEST_SEED);
    const bundle = manager.exportBundle();

    const restored = new ViewKeyManager();
    restored.initFromBundle(bundle);

    expect(restored.fullViewPublicKey).toBe(manager.fullViewPublicKey);
    expect(restored.incomingViewPublicKey).toBe(manager.incomingViewPublicKey);

    // Encrypt with original, decrypt with restored
    const encrypted = manager.encryptForViewKey(TEST_COMMITMENT, TEST_METADATA);
    const decrypted = restored.decryptWithViewKey(TEST_COMMITMENT, encrypted);
    expect(decrypted.amount).toBe(TEST_METADATA.amount);
  });

  it('should derive and use scoped view keys', () => {
    manager.init(TEST_SEED);

    const scopedKey = manager.deriveScopedKey({
      start: 1700000000,
      end: 1800000000,
      asset: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    });

    expect(scopedKey.publicKey.length).toBe(32);
    expect(scopedKey.privateKey.length).toBe(32);
  });

  it('should generate audit report from encrypted entries', () => {
    manager.init(TEST_SEED);

    const encrypted = manager.encryptForViewKey(TEST_COMMITMENT, TEST_METADATA);

    const report = manager.generateAuditReport([
      { commitment: TEST_COMMITMENT, ciphertextHex: encrypted },
    ]);

    expect(report).toHaveLength(1);
    expect(report[0].commitment).toBe(TEST_COMMITMENT);
    expect(report[0].owner).toBe(TEST_METADATA.owner);
    expect(report[0].amount).toBe(TEST_METADATA.amount);
    expect(report[0].decryptedAt).toBeGreaterThan(0);
  });

  it('should skip undecryptable entries in audit report', () => {
    manager.init(TEST_SEED);

    const badCiphertext = '0xdeadbeef' as `0x${string}`;
    const report = manager.generateAuditReport([
      { commitment: TEST_COMMITMENT, ciphertextHex: badCiphertext },
    ]);

    expect(report).toHaveLength(0);
  });
});
