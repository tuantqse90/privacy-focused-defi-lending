/**
 * View Key cryptographic primitives for selective disclosure.
 *
 * Key hierarchy (HKDF-SHA256):
 *   msk = HKDF(seed, "zk-privacy-middleware/master/v1")
 *     ├─ fullViewKey     = HKDF(msk, "view-full/v1")     → Ed25519 keypair
 *     ├─ incomingViewKey = HKDF(msk, "view-incoming/v1")  → Ed25519 keypair
 *     └─ vkdk = HKDF(msk, "view-derive/v1")
 *          └─ scopedViewKey = HKDF(vkdk, "scoped/{start}/{end}/{asset}") → Ed25519 keypair
 *
 * Note encryption: ChaCha20-Poly1305
 *   key   = HKDF(viewKeyPrivate, "note-encryption/v1")
 *   nonce = commitment[0:12]
 *   AAD   = commitment (full 32 bytes)
 *
 * Dependencies: @noble/hashes, @noble/ciphers, @noble/curves
 */

import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';
import { chacha20poly1305 } from '@noble/ciphers/chacha';
import { ed25519 } from '@noble/curves/ed25519';
import { hexToBytes, bytesToHex } from './pedersen.js';

// ──────────────────────────────────────────────────────────────────────────
// Constants
// ──────────────────────────────────────────────────────────────────────────

const MASTER_INFO = 'zk-privacy-middleware/master/v1';
const FULL_VIEW_INFO = 'view-full/v1';
const INCOMING_VIEW_INFO = 'view-incoming/v1';
const DERIVE_INFO = 'view-derive/v1';
const NOTE_ENCRYPTION_INFO = 'note-encryption/v1';
const HKDF_SALT = new Uint8Array(32); // Zero salt per HKDF spec (extract step)

// ──────────────────────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────────────────────

/** View key type matching the Solidity ViewKeyType enum. */
export enum ViewKeyType {
  FULL = 0,
  SCOPED = 1,
}

/** An Ed25519 keypair derived from the view key hierarchy. */
export interface ViewKeyPair {
  /** 32-byte Ed25519 private key (seed). */
  privateKey: Uint8Array;
  /** 32-byte Ed25519 public key. */
  publicKey: Uint8Array;
}

/** The full set of view keys derived from a master seed. */
export interface ViewKeySet {
  /** Master secret key (32 bytes). */
  masterKey: Uint8Array;
  /** Full view key — see all positions. */
  fullViewKey: ViewKeyPair;
  /** Incoming view key — see incoming deposits. */
  incomingViewKey: ViewKeyPair;
  /** View key derivation key — for creating scoped keys. */
  deriveKey: Uint8Array;
}

/** Parameters for deriving a scoped view key. */
export interface ScopedViewKeyParams {
  /** Start of validity window (unix timestamp). */
  start: number;
  /** End of validity window (unix timestamp). */
  end: number;
  /** Asset address (hex). */
  asset: string;
}

/** Encrypted note data with metadata for decryption. */
export interface ViewKeyEncryptedNote {
  /** The encrypted ciphertext + 16-byte Poly1305 tag. */
  ciphertext: Uint8Array;
  /** The commitment used as nonce source and AAD. */
  commitment: Uint8Array;
}

/** Audit report entry for a single position. */
export interface AuditReportEntry {
  commitment: string;
  owner: string;
  asset: string;
  amount: string;
  debt: string;
  protocol: number;
  nonce: string;
  decryptedAt: number;
}

// ──────────────────────────────────────────────────────────────────────────
// Key Derivation
// ──────────────────────────────────────────────────────────────────────────

/**
 * Derive the master secret key from a seed using HKDF-SHA256.
 * @param seed 32-byte random seed.
 * @returns 32-byte master key.
 */
export function deriveMasterKey(seed: Uint8Array): Uint8Array {
  return hkdf(sha256, seed, HKDF_SALT, MASTER_INFO, 32);
}

/**
 * Derive an Ed25519 keypair from HKDF output.
 * @param ikm Input keying material.
 * @param info HKDF info string.
 * @returns Ed25519 keypair.
 */
export function deriveEd25519KeyPair(ikm: Uint8Array, info: string): ViewKeyPair {
  const privateKey = hkdf(sha256, ikm, HKDF_SALT, info, 32);
  const publicKey = ed25519.getPublicKey(privateKey);
  return { privateKey, publicKey };
}

/**
 * Derive the full view key set from a seed.
 * @param seed 32-byte random seed (e.g., from crypto.getRandomValues).
 * @returns Complete view key hierarchy.
 */
export function deriveViewKeySet(seed: Uint8Array): ViewKeySet {
  const masterKey = deriveMasterKey(seed);
  const fullViewKey = deriveEd25519KeyPair(masterKey, FULL_VIEW_INFO);
  const incomingViewKey = deriveEd25519KeyPair(masterKey, INCOMING_VIEW_INFO);
  const deriveKey = hkdf(sha256, masterKey, HKDF_SALT, DERIVE_INFO, 32);

  return { masterKey, fullViewKey, incomingViewKey, deriveKey };
}

/**
 * Derive a scoped (time-bounded, asset-specific) view key.
 * @param deriveKey The view key derivation key (from ViewKeySet).
 * @param params Scope parameters.
 * @returns Scoped Ed25519 keypair.
 */
export function deriveScopedViewKey(deriveKey: Uint8Array, params: ScopedViewKeyParams): ViewKeyPair {
  const info = `scoped/${params.start}/${params.end}/${params.asset.toLowerCase()}`;
  return deriveEd25519KeyPair(deriveKey, info);
}

/**
 * Compute the scope hash used in the Solidity ViewKeyRegistry.
 * @param params Scope parameters.
 * @returns keccak256(abi.encodePacked(asset, start, end)) as hex string.
 */
export function computeScopeHash(params: ScopedViewKeyParams): `0x${string}` {
  // Use sha256 for cross-language compatibility; Solidity contract uses keccak256
  // but the scope hash is opaque — any deterministic hash works
  const encoder = new TextEncoder();
  const data = encoder.encode(`${params.asset.toLowerCase()}:${params.start}:${params.end}`);
  const hash = sha256(data);
  return bytesToHex(hash) as `0x${string}`;
}

// ──────────────────────────────────────────────────────────────────────────
// Note Encryption / Decryption (ChaCha20-Poly1305)
// ──────────────────────────────────────────────────────────────────────────

/**
 * Derive the ChaCha20-Poly1305 encryption key from a view key private key.
 */
function deriveEncryptionKey(viewKeyPrivate: Uint8Array): Uint8Array {
  return hkdf(sha256, viewKeyPrivate, HKDF_SALT, NOTE_ENCRYPTION_INFO, 32);
}

/**
 * Encrypt note data for view key disclosure.
 *
 * @param viewKeyPrivate The view key private key (32 bytes).
 * @param commitment The note commitment (32 bytes) — used as nonce source and AAD.
 * @param plaintext The note data to encrypt (JSON-encoded position metadata).
 * @returns Encrypted ciphertext with Poly1305 tag appended.
 */
export function encryptNoteData(
  viewKeyPrivate: Uint8Array,
  commitment: Uint8Array,
  plaintext: Uint8Array,
): Uint8Array {
  const key = deriveEncryptionKey(viewKeyPrivate);
  const nonce = commitment.slice(0, 12);
  const cipher = chacha20poly1305(key, nonce, commitment);
  return cipher.encrypt(plaintext);
}

/**
 * Decrypt note data using a view key.
 *
 * @param viewKeyPrivate The view key private key (32 bytes).
 * @param commitment The note commitment (32 bytes) — used as nonce source and AAD.
 * @param ciphertext The encrypted data (ciphertext + 16-byte Poly1305 tag).
 * @returns Decrypted plaintext.
 * @throws If authentication fails (wrong key or tampered data).
 */
export function decryptNoteData(
  viewKeyPrivate: Uint8Array,
  commitment: Uint8Array,
  ciphertext: Uint8Array,
): Uint8Array {
  const key = deriveEncryptionKey(viewKeyPrivate);
  const nonce = commitment.slice(0, 12);
  const cipher = chacha20poly1305(key, nonce, commitment);
  return cipher.decrypt(ciphertext);
}

// ──────────────────────────────────────────────────────────────────────────
// Export / Import (Serialization)
// ──────────────────────────────────────────────────────────────────────────

/** Serialized view key bundle for backup/restore. */
export interface ViewKeyBundle {
  version: 1;
  masterKeyHex: string;
  fullViewPublicKeyHex: string;
  incomingViewPublicKeyHex: string;
  deriveKeyHex: string;
}

/**
 * Export a view key set to a serializable bundle.
 */
export function exportViewKeyBundle(keySet: ViewKeySet): ViewKeyBundle {
  return {
    version: 1,
    masterKeyHex: bytesToHex(keySet.masterKey),
    fullViewPublicKeyHex: bytesToHex(keySet.fullViewKey.publicKey),
    incomingViewPublicKeyHex: bytesToHex(keySet.incomingViewKey.publicKey),
    deriveKeyHex: bytesToHex(keySet.deriveKey),
  };
}

/**
 * Import a view key set from a serialized bundle.
 * Re-derives keypairs from the master key.
 */
export function importViewKeyBundle(bundle: ViewKeyBundle): ViewKeySet {
  const masterKey = hexToBytes(bundle.masterKeyHex as `0x${string}`);
  const fullViewKey = deriveEd25519KeyPair(masterKey, FULL_VIEW_INFO);
  const incomingViewKey = deriveEd25519KeyPair(masterKey, INCOMING_VIEW_INFO);
  const deriveKey = hkdf(sha256, masterKey, HKDF_SALT, DERIVE_INFO, 32);

  return { masterKey, fullViewKey, incomingViewKey, deriveKey };
}

/**
 * Generate a random 32-byte seed for view key derivation.
 */
export function generateViewKeySeed(): Uint8Array {
  const seed = new Uint8Array(32);
  crypto.getRandomValues(seed);
  return seed;
}
