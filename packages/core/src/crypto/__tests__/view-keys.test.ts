import { describe, it, expect } from 'vitest';
import {
  ViewKeyType,
  deriveViewKeySet,
  deriveScopedViewKey,
  deriveMasterKey,
  computeScopeHash,
  encryptNoteData,
  decryptNoteData,
  exportViewKeyBundle,
  importViewKeyBundle,
  generateViewKeySeed,
} from '../view-keys.js';
import type { ViewKeySet, ScopedViewKeyParams } from '../view-keys.js';

// Deterministic seed for reproducible tests
const TEST_SEED = new Uint8Array(32);
for (let i = 0; i < 32; i++) TEST_SEED[i] = i;

// Fake commitment (32 bytes)
const TEST_COMMITMENT = new Uint8Array(32);
for (let i = 0; i < 32; i++) TEST_COMMITMENT[i] = 0xAB + i;

describe('View Key Derivation', () => {
  let keySet: ViewKeySet;

  it('should derive master key from seed (HKDF-SHA256)', () => {
    const masterKey = deriveMasterKey(TEST_SEED);
    expect(masterKey).toBeInstanceOf(Uint8Array);
    expect(masterKey.length).toBe(32);
    // Deterministic: same seed → same master key
    const masterKey2 = deriveMasterKey(TEST_SEED);
    expect(masterKey).toEqual(masterKey2);
  });

  it('should derive full view key set', () => {
    keySet = deriveViewKeySet(TEST_SEED);

    expect(keySet.masterKey.length).toBe(32);
    expect(keySet.fullViewKey.privateKey.length).toBe(32);
    expect(keySet.fullViewKey.publicKey.length).toBe(32);
    expect(keySet.incomingViewKey.privateKey.length).toBe(32);
    expect(keySet.incomingViewKey.publicKey.length).toBe(32);
    expect(keySet.deriveKey.length).toBe(32);
  });

  it('should produce different keys for full vs incoming view keys', () => {
    keySet = deriveViewKeySet(TEST_SEED);
    expect(keySet.fullViewKey.publicKey).not.toEqual(keySet.incomingViewKey.publicKey);
    expect(keySet.fullViewKey.privateKey).not.toEqual(keySet.incomingViewKey.privateKey);
  });

  it('should derive different keys from different seeds', () => {
    const seed2 = new Uint8Array(32).fill(0xFF);
    const keySet1 = deriveViewKeySet(TEST_SEED);
    const keySet2 = deriveViewKeySet(seed2);
    expect(keySet1.masterKey).not.toEqual(keySet2.masterKey);
    expect(keySet1.fullViewKey.publicKey).not.toEqual(keySet2.fullViewKey.publicKey);
  });

  it('should derive deterministic scoped view keys', () => {
    keySet = deriveViewKeySet(TEST_SEED);
    const params: ScopedViewKeyParams = {
      start: 1700000000,
      end: 1800000000,
      asset: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    };

    const scoped1 = deriveScopedViewKey(keySet.deriveKey, params);
    const scoped2 = deriveScopedViewKey(keySet.deriveKey, params);
    expect(scoped1.privateKey).toEqual(scoped2.privateKey);
    expect(scoped1.publicKey).toEqual(scoped2.publicKey);
    expect(scoped1.publicKey.length).toBe(32);
  });

  it('should derive different scoped keys for different scopes', () => {
    keySet = deriveViewKeySet(TEST_SEED);
    const params1: ScopedViewKeyParams = {
      start: 1700000000, end: 1800000000,
      asset: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    };
    const params2: ScopedViewKeyParams = {
      start: 1700000000, end: 1900000000,
      asset: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    };

    const scoped1 = deriveScopedViewKey(keySet.deriveKey, params1);
    const scoped2 = deriveScopedViewKey(keySet.deriveKey, params2);
    expect(scoped1.publicKey).not.toEqual(scoped2.publicKey);
  });

  it('should compute scope hash deterministically', () => {
    const params: ScopedViewKeyParams = {
      start: 1700000000,
      end: 1800000000,
      asset: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    };
    const hash1 = computeScopeHash(params);
    const hash2 = computeScopeHash(params);
    expect(hash1).toBe(hash2);
    expect(hash1).toMatch(/^0x[0-9a-f]{64}$/);
  });
});

describe('View Key Encryption (ChaCha20-Poly1305)', () => {
  it('should encrypt and decrypt note data', () => {
    const keySet = deriveViewKeySet(TEST_SEED);
    const noteData = JSON.stringify({
      owner: '0x1234',
      asset: '0xaaaa',
      amount: '1000000000000000000',
      debt: '0',
      protocol: 0,
      nonce: '42',
    });
    const plaintext = new TextEncoder().encode(noteData);

    const ciphertext = encryptNoteData(
      keySet.fullViewKey.privateKey,
      TEST_COMMITMENT,
      plaintext,
    );

    expect(ciphertext.length).toBe(plaintext.length + 16); // +16 Poly1305 tag

    const decrypted = decryptNoteData(
      keySet.fullViewKey.privateKey,
      TEST_COMMITMENT,
      ciphertext,
    );

    expect(new TextDecoder().decode(decrypted)).toBe(noteData);
  });

  it('should fail to decrypt with wrong key', () => {
    const keySet1 = deriveViewKeySet(TEST_SEED);
    const keySet2 = deriveViewKeySet(new Uint8Array(32).fill(0xFF));

    const plaintext = new TextEncoder().encode('secret data');
    const ciphertext = encryptNoteData(
      keySet1.fullViewKey.privateKey,
      TEST_COMMITMENT,
      plaintext,
    );

    expect(() => {
      decryptNoteData(keySet2.fullViewKey.privateKey, TEST_COMMITMENT, ciphertext);
    }).toThrow();
  });

  it('should fail to decrypt with wrong commitment (AAD mismatch)', () => {
    const keySet = deriveViewKeySet(TEST_SEED);
    const plaintext = new TextEncoder().encode('secret data');
    const ciphertext = encryptNoteData(
      keySet.fullViewKey.privateKey,
      TEST_COMMITMENT,
      plaintext,
    );

    const wrongCommitment = new Uint8Array(32).fill(0x00);
    expect(() => {
      decryptNoteData(keySet.fullViewKey.privateKey, wrongCommitment, ciphertext);
    }).toThrow();
  });

  it('should produce different ciphertexts for different commitments (nonce varies)', () => {
    const keySet = deriveViewKeySet(TEST_SEED);
    const plaintext = new TextEncoder().encode('same data');

    const commitment1 = new Uint8Array(32).fill(0x01);
    const commitment2 = new Uint8Array(32).fill(0x02);

    const ct1 = encryptNoteData(keySet.fullViewKey.privateKey, commitment1, plaintext);
    const ct2 = encryptNoteData(keySet.fullViewKey.privateKey, commitment2, plaintext);

    expect(ct1).not.toEqual(ct2);
  });
});

describe('View Key Export/Import', () => {
  it('should export and import a view key bundle', () => {
    const keySet = deriveViewKeySet(TEST_SEED);
    const bundle = exportViewKeyBundle(keySet);

    expect(bundle.version).toBe(1);
    expect(bundle.masterKeyHex).toMatch(/^0x[0-9a-f]+$/);
    expect(bundle.fullViewPublicKeyHex).toMatch(/^0x[0-9a-f]+$/);

    const restored = importViewKeyBundle(bundle);
    expect(restored.masterKey).toEqual(keySet.masterKey);
    expect(restored.fullViewKey.publicKey).toEqual(keySet.fullViewKey.publicKey);
    expect(restored.incomingViewKey.publicKey).toEqual(keySet.incomingViewKey.publicKey);
    expect(restored.deriveKey).toEqual(keySet.deriveKey);
  });
});

describe('View Key Seed Generation', () => {
  it('should generate a random 32-byte seed', () => {
    const seed = generateViewKeySeed();
    expect(seed).toBeInstanceOf(Uint8Array);
    expect(seed.length).toBe(32);
    // Should not be all zeros
    const isAllZero = seed.every(b => b === 0);
    expect(isAllZero).toBe(false);
  });

  it('should generate different seeds each time', () => {
    const seed1 = generateViewKeySeed();
    const seed2 = generateViewKeySeed();
    expect(seed1).not.toEqual(seed2);
  });
});
