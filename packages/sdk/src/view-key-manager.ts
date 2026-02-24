/**
 * ViewKeyManager — manages view key lifecycle for voluntary compliance disclosure.
 *
 * Wraps the crypto primitives from @privacy-defi/core to provide a high-level API:
 *   - init (derive key set from seed)
 *   - derive scoped keys
 *   - encrypt/decrypt note data
 *   - export/import key bundles
 *   - generate audit reports
 */

import type {
  ViewKeySet,
  ViewKeyPair,
  ScopedViewKeyParams,
  ViewKeyBundle,
  AuditReportEntry,
  PositionMetadata,
} from '@privacy-defi/core';
import {
  deriveViewKeySet,
  deriveScopedViewKey,
  encryptNoteData,
  decryptNoteData,
  exportViewKeyBundle,
  importViewKeyBundle,
  bytesToHex,
  hexToBytes,
} from '@privacy-defi/core';

export class ViewKeyManager {
  private keySet: ViewKeySet | null = null;

  /**
   * Initialize the view key manager from a seed.
   * @param seed 32-byte seed for key derivation.
   */
  init(seed: Uint8Array): void {
    if (seed.length !== 32) {
      throw new Error('View key seed must be exactly 32 bytes');
    }
    this.keySet = deriveViewKeySet(seed);
  }

  /**
   * Initialize from an exported bundle (restore from backup).
   */
  initFromBundle(bundle: ViewKeyBundle): void {
    this.keySet = importViewKeyBundle(bundle);
  }

  /** Check if the manager is initialized. */
  get isInitialized(): boolean {
    return this.keySet !== null;
  }

  /** Get the full view key public key (32 bytes, hex). */
  get fullViewPublicKey(): `0x${string}` {
    this.ensureInitialized();
    return bytesToHex(this.keySet!.fullViewKey.publicKey) as `0x${string}`;
  }

  /** Get the full view key public key as bytes32 (for Solidity registration). */
  get fullViewPublicKeyBytes32(): `0x${string}` {
    this.ensureInitialized();
    return bytesToHex(this.keySet!.fullViewKey.publicKey) as `0x${string}`;
  }

  /** Get the incoming view key public key (32 bytes, hex). */
  get incomingViewPublicKey(): `0x${string}` {
    this.ensureInitialized();
    return bytesToHex(this.keySet!.incomingViewKey.publicKey) as `0x${string}`;
  }

  /**
   * Derive a scoped view key for a specific time range and asset.
   */
  deriveScopedKey(params: ScopedViewKeyParams): ViewKeyPair {
    this.ensureInitialized();
    return deriveScopedViewKey(this.keySet!.deriveKey, params);
  }

  /**
   * Encrypt position metadata using the full view key.
   * @param commitment The note commitment (hex, 32 bytes).
   * @param metadata Position metadata to encrypt.
   * @returns Hex-encoded ciphertext.
   */
  encryptForViewKey(commitment: `0x${string}`, metadata: PositionMetadata): `0x${string}` {
    this.ensureInitialized();
    const commitmentBytes = hexToBytes(commitment);
    const plaintext = new TextEncoder().encode(JSON.stringify(metadata));
    const ciphertext = encryptNoteData(
      this.keySet!.fullViewKey.privateKey,
      commitmentBytes,
      plaintext,
    );
    return bytesToHex(ciphertext) as `0x${string}`;
  }

  /**
   * Decrypt position metadata using the full view key.
   * @param commitment The note commitment (hex, 32 bytes).
   * @param ciphertextHex Hex-encoded ciphertext.
   * @returns Decrypted position metadata.
   */
  decryptWithViewKey(commitment: `0x${string}`, ciphertextHex: `0x${string}`): PositionMetadata {
    this.ensureInitialized();
    const commitmentBytes = hexToBytes(commitment);
    const ciphertext = hexToBytes(ciphertextHex);
    const plaintext = decryptNoteData(
      this.keySet!.fullViewKey.privateKey,
      commitmentBytes,
      ciphertext,
    );
    return JSON.parse(new TextDecoder().decode(plaintext));
  }

  /**
   * Decrypt position metadata using a scoped view key.
   */
  decryptWithScopedKey(
    scopedKey: ViewKeyPair,
    commitment: `0x${string}`,
    ciphertextHex: `0x${string}`,
  ): PositionMetadata {
    const commitmentBytes = hexToBytes(commitment);
    const ciphertext = hexToBytes(ciphertextHex);
    const plaintext = decryptNoteData(scopedKey.privateKey, commitmentBytes, ciphertext);
    return JSON.parse(new TextDecoder().decode(plaintext));
  }

  /**
   * Export the view key set as a serializable bundle for backup.
   */
  exportBundle(): ViewKeyBundle {
    this.ensureInitialized();
    return exportViewKeyBundle(this.keySet!);
  }

  /**
   * Generate an audit report from encrypted note data.
   * @param entries Array of { commitment, ciphertextHex } pairs.
   * @returns Array of decrypted audit report entries.
   */
  generateAuditReport(
    entries: Array<{ commitment: `0x${string}`; ciphertextHex: `0x${string}` }>,
  ): AuditReportEntry[] {
    this.ensureInitialized();
    const report: AuditReportEntry[] = [];
    const now = Date.now();

    for (const entry of entries) {
      try {
        const metadata = this.decryptWithViewKey(entry.commitment, entry.ciphertextHex);
        report.push({
          commitment: entry.commitment,
          owner: metadata.owner,
          asset: metadata.asset,
          amount: metadata.amount,
          debt: metadata.debt,
          protocol: metadata.protocol,
          nonce: metadata.nonce,
          decryptedAt: now,
        });
      } catch {
        // Skip entries that can't be decrypted (different key, corrupted, etc.)
        continue;
      }
    }

    return report;
  }

  private ensureInitialized(): void {
    if (!this.keySet) {
      throw new Error('ViewKeyManager not initialized. Call init() or initFromBundle() first.');
    }
  }
}
