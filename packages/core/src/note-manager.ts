/**
 * NoteManager — CRUD operations for UTXO notes with AES-256-GCM encryption.
 * Uses Web Crypto API for cross-platform compatibility (browser + Node 18+).
 */

import type { Note, NoteBackup, CreateNoteParams } from './types/note.js';
import { NoteStatus } from './types/note.js';
import type { StorageAdapter } from './types/config.js';
import { computeOwner, computeCommitment } from './crypto/commitment.js';
import { CryptoError, NoteNotFoundError, NoteAlreadySpentError } from './errors.js';
import { MemoryStorageAdapter } from './storage.js';

const NOTES_STORAGE_KEY = 'notes';

/** Serializable note (bigints → strings). */
interface SerializedNote {
  commitment: string;
  owner: string;
  asset: string;
  amount: string;
  debt: string;
  debtAsset: string;
  protocol: number;
  nonce: string;
  status: string;
  leafIndex?: number;
  createdAtBlock?: number;
}

export class NoteManager {
  private notes: Map<string, Note> = new Map();
  private storage: StorageAdapter;

  constructor(storage?: StorageAdapter) {
    this.storage = storage ?? new MemoryStorageAdapter();
  }

  /** Create a new note and store it. */
  createNote(params: CreateNoteParams): Note {
    const nonce = params.nonce ?? BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));
    const owner = computeOwner(params.secretKey);
    const commitment = computeCommitment({
      owner,
      asset: params.asset,
      amount: params.amount,
      debt: params.debt,
      debtAsset: params.debtAsset,
      protocol: params.protocol,
      nonce,
    });

    const note: Note = {
      commitment,
      owner,
      asset: params.asset,
      amount: params.amount,
      debt: params.debt,
      debtAsset: params.debtAsset,
      protocol: params.protocol,
      nonce,
      status: NoteStatus.Pending,
    };

    this.notes.set(commitment, note);
    return note;
  }

  /** Get a note by commitment. */
  getNote(commitment: `0x${string}`): Note {
    const note = this.notes.get(commitment);
    if (!note) throw new NoteNotFoundError(commitment);
    return note;
  }

  /** Get all notes, optionally filtered by status. */
  getNotes(status?: NoteStatus): Note[] {
    const all = Array.from(this.notes.values());
    if (status === undefined) return all;
    return all.filter((n) => n.status === status);
  }

  /** Mark a note as active (confirmed on-chain). */
  confirmNote(commitment: `0x${string}`, leafIndex: number, blockNumber: number): Note {
    const note = this.getNote(commitment);
    note.status = NoteStatus.Active;
    note.leafIndex = leafIndex;
    note.createdAtBlock = blockNumber;
    return note;
  }

  /** Mark a note as spent (nullified). */
  spendNote(commitment: `0x${string}`): Note {
    const note = this.getNote(commitment);
    if (note.status === NoteStatus.Spent) {
      throw new NoteAlreadySpentError(commitment);
    }
    note.status = NoteStatus.Spent;
    return note;
  }

  /** Delete a note from the manager. */
  deleteNote(commitment: `0x${string}`): void {
    if (!this.notes.has(commitment)) {
      throw new NoteNotFoundError(commitment);
    }
    this.notes.delete(commitment);
  }

  /** Persist all notes to storage (encrypted). */
  async save(password: string): Promise<void> {
    const serialized = Array.from(this.notes.values()).map(serializeNote);
    const plaintext = JSON.stringify(serialized);
    const encrypted = await encrypt(plaintext, password);
    await this.storage.set(NOTES_STORAGE_KEY, JSON.stringify(encrypted));
  }

  /** Load notes from storage (decrypted). */
  async load(password: string): Promise<void> {
    const raw = await this.storage.get(NOTES_STORAGE_KEY);
    if (!raw) return;

    const encrypted: NoteBackup = JSON.parse(raw);
    const plaintext = await decrypt(encrypted, password);
    const serialized: SerializedNote[] = JSON.parse(plaintext);
    this.notes.clear();
    for (const s of serialized) {
      const note = deserializeNote(s);
      this.notes.set(note.commitment, note);
    }
  }

  /** Export encrypted backup of all notes. */
  async backup(password: string): Promise<NoteBackup> {
    const serialized = Array.from(this.notes.values()).map(serializeNote);
    const plaintext = JSON.stringify(serialized);
    return encrypt(plaintext, password);
  }

  /** Restore notes from an encrypted backup. */
  async restore(backup: NoteBackup, password: string): Promise<void> {
    const plaintext = await decrypt(backup, password);
    const serialized: SerializedNote[] = JSON.parse(plaintext);
    this.notes.clear();
    for (const s of serialized) {
      const note = deserializeNote(s);
      this.notes.set(note.commitment, note);
    }
  }

  /** Get the count of notes. */
  get count(): number {
    return this.notes.size;
  }
}

function serializeNote(note: Note): SerializedNote {
  return {
    commitment: note.commitment,
    owner: note.owner,
    asset: note.asset,
    amount: note.amount.toString(),
    debt: note.debt.toString(),
    debtAsset: note.debtAsset,
    protocol: note.protocol,
    nonce: note.nonce.toString(),
    status: note.status,
    leafIndex: note.leafIndex,
    createdAtBlock: note.createdAtBlock,
  };
}

function deserializeNote(s: SerializedNote): Note {
  return {
    commitment: s.commitment as `0x${string}`,
    owner: s.owner as `0x${string}`,
    asset: s.asset as `0x${string}`,
    amount: BigInt(s.amount),
    debt: BigInt(s.debt),
    debtAsset: s.debtAsset as `0x${string}`,
    protocol: s.protocol,
    nonce: BigInt(s.nonce),
    status: s.status as NoteStatus,
    leafIndex: s.leafIndex,
    createdAtBlock: s.createdAtBlock,
  };
}

/** Derive an AES-256 key from a password using PBKDF2. */
async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as unknown as BufferSource, iterations: 100000 },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Encrypt plaintext with AES-256-GCM. */
async function encrypt(plaintext: string, password: string): Promise<NoteBackup> {
  try {
    const encoder = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      encoder.encode(plaintext) as unknown as BufferSource,
    );

    // Encode salt + ciphertext together
    const combined = new Uint8Array(salt.length + new Uint8Array(encrypted).length);
    combined.set(salt);
    combined.set(new Uint8Array(encrypted), salt.length);

    return {
      ciphertext: bufferToBase64(combined),
      iv: bufferToBase64(iv),
      createdAt: Date.now(),
    };
  } catch (e) {
    throw new CryptoError(`Encryption failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Decrypt ciphertext with AES-256-GCM. */
async function decrypt(backup: NoteBackup, password: string): Promise<string> {
  try {
    const combined = base64ToBuffer(backup.ciphertext);
    const iv = base64ToBuffer(backup.iv);
    const salt = combined.slice(0, 16);
    const ciphertext = combined.slice(16);
    const key = await deriveKey(password, salt);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      ciphertext as unknown as BufferSource,
    );
    return new TextDecoder().decode(decrypted);
  } catch (e) {
    throw new CryptoError(`Decryption failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

function bufferToBase64(buffer: Uint8Array): string {
  let binary = '';
  for (const byte of buffer) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function base64ToBuffer(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
