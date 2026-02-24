import { describe, it, expect } from 'vitest';
import { ECIESEncryptor } from '../../src/crypto/ecies.js';
import type { PositionMetadata } from '../../src/crypto/ecies.js';

/**
 * Test public key: compressed secp256k1 public key for private key = 1.
 * Private key 1 yields generator point G:
 *   x = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798
 *   y = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8
 * y is even (last nibble 8), so compressed prefix = 0x02.
 */
const TEST_PUBKEY = '0x0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798' as `0x${string}`;

describe('ECIESEncryptor', () => {
  it('encrypts and produces correct blob format (>= 61 bytes, starts with 0x02 or 0x03)', async () => {
    const encryptor = new ECIESEncryptor(TEST_PUBKEY);
    const plaintext = new TextEncoder().encode('hello world');
    const blob = await encryptor.encrypt(plaintext);

    // Minimum size: 33 (pubkey) + 12 (iv) + 11 (ciphertext for "hello world") + 16 (tag) = 72
    expect(blob.length).toBeGreaterThanOrEqual(61);
    // First byte must be compressed key prefix
    expect(blob[0] === 0x02 || blob[0] === 0x03).toBe(true);
  });

  it('encryptPosition creates valid blob from metadata', async () => {
    const encryptor = new ECIESEncryptor(TEST_PUBKEY);
    const metadata: PositionMetadata = {
      owner: '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
      asset: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      amount: '1000000000000000000',
      debt: '0',
      debtAsset: '0x0000000000000000000000000000000000000000',
      protocol: 0,
      nonce: '12345',
    };
    const blob = await encryptor.encryptPosition(metadata);

    // Should be ephemeral pubkey (33) + iv (12) + ciphertext + tag (16)
    expect(blob.length).toBeGreaterThan(61);
    expect(blob[0] === 0x02 || blob[0] === 0x03).toBe(true);
  });

  it('different encryptions produce different blobs (random ephemeral key)', async () => {
    const encryptor = new ECIESEncryptor(TEST_PUBKEY);
    const plaintext = new TextEncoder().encode('same message');
    const blob1 = await encryptor.encrypt(plaintext);
    const blob2 = await encryptor.encrypt(plaintext);

    // Blobs should differ because ephemeral key and IV are random each time
    const hex1 = Array.from(blob1).map(b => b.toString(16).padStart(2, '0')).join('');
    const hex2 = Array.from(blob2).map(b => b.toString(16).padStart(2, '0')).join('');
    expect(hex1).not.toBe(hex2);
  });

  it('rejects invalid public key (wrong length)', () => {
    // 32 bytes instead of 33
    const badKey = '0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798' as `0x${string}`;
    expect(() => new ECIESEncryptor(badKey)).toThrow('Expected 33-byte compressed key');
  });

  it('encrypted blob has correct structure (pubkey 33 + iv 12 + ciphertext + tag 16)', async () => {
    const encryptor = new ECIESEncryptor(TEST_PUBKEY);
    const plaintext = new TextEncoder().encode('test data');
    const blob = await encryptor.encrypt(plaintext);

    // Parse structure
    const ephPubKey = blob.slice(0, 33);
    const iv = blob.slice(33, 45);
    const ciphertextWithTag = blob.slice(45);

    // Ephemeral public key: 33 bytes, valid prefix
    expect(ephPubKey.length).toBe(33);
    expect(ephPubKey[0] === 0x02 || ephPubKey[0] === 0x03).toBe(true);

    // IV: 12 bytes
    expect(iv.length).toBe(12);

    // Ciphertext + tag: at least 16 bytes (tag) + plaintext length
    // AES-GCM ciphertext is same length as plaintext, plus 16-byte tag
    expect(ciphertextWithTag.length).toBe(plaintext.length + 16);
  });
});
