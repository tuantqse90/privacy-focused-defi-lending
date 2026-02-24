/**
 * ECIES encryption for position metadata using secp256k1.
 *
 * Encrypted blob format:
 *   ephemeral_pubkey (33 bytes, compressed) || iv (12 bytes) || ciphertext || tag (16 bytes)
 *
 * Key derivation: ECDH x-coordinate -> SHA-256 -> AES-256-GCM key
 *
 * Uses pure TypeScript secp256k1 math (no external deps) + Web Crypto for AES-GCM.
 */

import { hexToBytes, bytesToHex } from './pedersen.js';

// secp256k1 curve parameters
const P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const Gx = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n;
const Gy = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n;
const B = 7n;

type Point = { x: bigint; y: bigint } | null;

function modInverse(a: bigint, m: bigint): bigint {
  let [old_r, r] = [a % m, m];
  let [old_s, s] = [1n, 0n];
  while (r !== 0n) {
    const q = old_r / r;
    [old_r, r] = [r, old_r - q * r];
    [old_s, s] = [s, old_s - q * s];
  }
  return ((old_s % m) + m) % m;
}

function pointAdd(p1: Point, p2: Point): Point {
  if (p1 === null) return p2;
  if (p2 === null) return p1;
  if (p1.x === p2.x && p1.y !== p2.y) return null;
  let lam: bigint;
  if (p1.x === p2.x) {
    lam = (3n * p1.x * p1.x * modInverse(2n * p1.y, P)) % P;
  } else {
    lam = ((p2.y - p1.y + P) * modInverse((p2.x - p1.x + P) % P, P)) % P;
  }
  const x3 = (lam * lam - p1.x - p2.x + 3n * P) % P;
  const y3 = (lam * (p1.x - x3 + P) - p1.y + 2n * P) % P;
  return { x: x3, y: y3 };
}

function scalarMult(k: bigint, point: Point): Point {
  let result: Point = null;
  let addend = point;
  let scalar = k;
  while (scalar > 0n) {
    if (scalar & 1n) {
      result = pointAdd(result, addend);
    }
    addend = pointAdd(addend, addend);
    scalar >>= 1n;
  }
  return result;
}

function bigintToBytes(n: bigint, len: number): Uint8Array {
  const hex = n.toString(16).padStart(len * 2, '0');
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToBigint(bytes: Uint8Array): bigint {
  let result = 0n;
  for (const b of bytes) {
    result = (result << 8n) | BigInt(b);
  }
  return result;
}

function compressPoint(point: { x: bigint; y: bigint }): Uint8Array {
  const prefix = point.y % 2n === 0n ? 0x02 : 0x03;
  const result = new Uint8Array(33);
  result[0] = prefix;
  result.set(bigintToBytes(point.x, 32), 1);
  return result;
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  base = base % mod;
  while (exp > 0n) {
    if (exp % 2n === 1n) {
      result = (result * base) % mod;
    }
    exp = exp / 2n;
    base = (base * base) % mod;
  }
  return result;
}

function decompressPoint(compressed: Uint8Array): { x: bigint; y: bigint } {
  if (compressed.length !== 33) throw new Error('Expected 33-byte compressed key');
  const prefix = compressed[0];
  if (prefix !== 0x02 && prefix !== 0x03) throw new Error('Invalid compressed key prefix');
  const x = bytesToBigint(compressed.slice(1));
  const ySq = (modPow(x, 3n, P) + B) % P;
  let y = modPow(ySq, (P + 1n) / 4n, P);
  if (y * y % P !== ySq) throw new Error('Invalid point: not on curve');
  if ((prefix === 0x02 && y % 2n !== 0n) || (prefix === 0x03 && y % 2n === 0n)) {
    y = P - y;
  }
  return { x, y };
}

/** SHA-256 hash using Web Crypto API (async). */
async function sha256(data: Uint8Array): Promise<Uint8Array> {
  const hash = await crypto.subtle.digest('SHA-256', data as unknown as BufferSource);
  return new Uint8Array(hash);
}

/** Generate cryptographically secure random bytes. */
function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

/** Position metadata to encrypt for the liquidation service. */
export interface PositionMetadata {
  owner: string;
  asset: string;
  amount: string;
  debt: string;
  debtAsset: string;
  protocol: number;
  nonce: string;
  leafIndex?: number;
}

/**
 * ECIES encryptor using secp256k1 + AES-256-GCM.
 *
 * Produces encrypted blobs compatible with the Python ECIESDecryptor:
 *   ephemeral_pubkey(33) || iv(12) || ciphertext || tag(16)
 */
export class ECIESEncryptor {
  private publicKeyBytes: Uint8Array;
  private publicKeyPoint: { x: bigint; y: bigint };

  /**
   * Initialize with the liquidation public key.
   * @param publicKeyHex Hex-encoded compressed secp256k1 public key (33 bytes).
   */
  constructor(publicKeyHex: `0x${string}`) {
    this.publicKeyBytes = hexToBytes(publicKeyHex);
    this.publicKeyPoint = decompressPoint(this.publicKeyBytes);
  }

  /**
   * Encrypt arbitrary data.
   * @returns ephemeral_pubkey(33) || iv(12) || ciphertext || tag(16)
   */
  async encrypt(plaintext: Uint8Array): Promise<Uint8Array> {
    // Generate ephemeral keypair
    let ephPriv: bigint;
    do {
      ephPriv = bytesToBigint(randomBytes(32)) % N;
    } while (ephPriv === 0n);

    const ephPub = scalarMult(ephPriv, { x: Gx, y: Gy });
    if (ephPub === null) throw new Error('Failed to generate ephemeral key');
    const ephPubCompressed = compressPoint(ephPub);

    // ECDH: shared = ephPriv * recipientPubkey
    const shared = scalarMult(ephPriv, this.publicKeyPoint);
    if (shared === null) throw new Error('ECDH failed');

    // Derive AES key from shared secret x-coordinate
    const sharedX = bigintToBytes(shared.x, 32);
    const aesKey = await sha256(sharedX);

    // Encrypt with AES-256-GCM
    const iv = randomBytes(12);
    const cryptoKey = await crypto.subtle.importKey(
      'raw', aesKey as unknown as BufferSource, { name: 'AES-GCM' }, false, ['encrypt'],
    );
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource, tagLength: 128 },
      cryptoKey,
      plaintext as unknown as BufferSource,
    );
    const encryptedBytes = new Uint8Array(encrypted);

    // Concatenate: ephemeral_pubkey || iv || ciphertext_with_tag
    const result = new Uint8Array(33 + 12 + encryptedBytes.length);
    result.set(ephPubCompressed, 0);
    result.set(iv, 33);
    result.set(encryptedBytes, 45);
    return result;
  }

  /**
   * Encrypt position metadata as JSON.
   */
  async encryptPosition(metadata: PositionMetadata): Promise<Uint8Array> {
    const json = JSON.stringify(metadata);
    const plaintext = new TextEncoder().encode(json);
    return this.encrypt(plaintext);
  }
}
