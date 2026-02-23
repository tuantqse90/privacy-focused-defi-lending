import { describe, it, expect, beforeEach } from 'vitest';
import { NoteManager } from '../src/note-manager.js';
import { NoteStatus } from '../src/types/note.js';
import { NoteNotFoundError, NoteAlreadySpentError } from '../src/errors.js';
import { MemoryStorageAdapter } from '../src/storage.js';

const SECRET_KEY = '0x00000000000000000000000000000000000000000000000000000000000000ab' as `0x${string}`;
const ASSET = '0x000000000000000000000000aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' as `0x${string}`;
const DEBT_ASSET = '0x000000000000000000000000bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' as `0x${string}`;

describe('NoteManager', () => {
  let manager: NoteManager;

  beforeEach(() => {
    manager = new NoteManager(new MemoryStorageAdapter());
  });

  it('should create a note with computed commitment and owner', () => {
    const note = manager.createNote({
      secretKey: SECRET_KEY,
      asset: ASSET,
      amount: 1000n,
      debt: 0n,
      debtAsset: DEBT_ASSET,
      protocol: 0,
      nonce: 42n,
    });

    expect(note.commitment).toMatch(/^0x[0-9a-f]{64}$/);
    expect(note.owner).toMatch(/^0x[0-9a-f]{64}$/);
    expect(note.amount).toBe(1000n);
    expect(note.status).toBe(NoteStatus.Pending);
  });

  it('should retrieve a note by commitment', () => {
    const note = manager.createNote({
      secretKey: SECRET_KEY,
      asset: ASSET,
      amount: 1000n,
      debt: 0n,
      debtAsset: DEBT_ASSET,
      protocol: 0,
      nonce: 42n,
    });

    const retrieved = manager.getNote(note.commitment);
    expect(retrieved.commitment).toBe(note.commitment);
    expect(retrieved.amount).toBe(1000n);
  });

  it('should throw NoteNotFoundError for unknown commitment', () => {
    const fakeCommitment = '0x0000000000000000000000000000000000000000000000000000000000000000' as `0x${string}`;
    expect(() => manager.getNote(fakeCommitment)).toThrow(NoteNotFoundError);
  });

  it('should filter notes by status', () => {
    const note1 = manager.createNote({ secretKey: SECRET_KEY, asset: ASSET, amount: 100n, debt: 0n, debtAsset: DEBT_ASSET, protocol: 0, nonce: 1n });
    const note2 = manager.createNote({ secretKey: SECRET_KEY, asset: ASSET, amount: 200n, debt: 0n, debtAsset: DEBT_ASSET, protocol: 0, nonce: 2n });

    manager.confirmNote(note1.commitment, 0, 100);

    const active = manager.getNotes(NoteStatus.Active);
    const pending = manager.getNotes(NoteStatus.Pending);
    expect(active).toHaveLength(1);
    expect(pending).toHaveLength(1);
    expect(active[0].commitment).toBe(note1.commitment);
    expect(pending[0].commitment).toBe(note2.commitment);
  });

  it('should confirm and spend notes', () => {
    const note = manager.createNote({ secretKey: SECRET_KEY, asset: ASSET, amount: 100n, debt: 0n, debtAsset: DEBT_ASSET, protocol: 0, nonce: 1n });

    manager.confirmNote(note.commitment, 5, 1000);
    expect(manager.getNote(note.commitment).status).toBe(NoteStatus.Active);
    expect(manager.getNote(note.commitment).leafIndex).toBe(5);

    manager.spendNote(note.commitment);
    expect(manager.getNote(note.commitment).status).toBe(NoteStatus.Spent);
  });

  it('should throw NoteAlreadySpentError on double-spend', () => {
    const note = manager.createNote({ secretKey: SECRET_KEY, asset: ASSET, amount: 100n, debt: 0n, debtAsset: DEBT_ASSET, protocol: 0, nonce: 1n });
    manager.spendNote(note.commitment);
    expect(() => manager.spendNote(note.commitment)).toThrow(NoteAlreadySpentError);
  });

  it('should delete notes', () => {
    const note = manager.createNote({ secretKey: SECRET_KEY, asset: ASSET, amount: 100n, debt: 0n, debtAsset: DEBT_ASSET, protocol: 0, nonce: 1n });
    expect(manager.count).toBe(1);
    manager.deleteNote(note.commitment);
    expect(manager.count).toBe(0);
    expect(() => manager.getNote(note.commitment)).toThrow(NoteNotFoundError);
  });

  it('should encrypt/decrypt via backup and restore', async () => {
    manager.createNote({ secretKey: SECRET_KEY, asset: ASSET, amount: 500n, debt: 100n, debtAsset: DEBT_ASSET, protocol: 1, nonce: 99n });
    manager.createNote({ secretKey: SECRET_KEY, asset: ASSET, amount: 1000n, debt: 200n, debtAsset: DEBT_ASSET, protocol: 0, nonce: 100n });

    const password = 'test-password-123';
    const backup = await manager.backup(password);

    expect(backup.ciphertext).toBeTruthy();
    expect(backup.iv).toBeTruthy();
    expect(backup.createdAt).toBeGreaterThan(0);

    // Restore into a new manager
    const newManager = new NoteManager(new MemoryStorageAdapter());
    await newManager.restore(backup, password);

    expect(newManager.count).toBe(2);
    const notes = newManager.getNotes();
    expect(notes.some((n) => n.amount === 500n && n.debt === 100n)).toBe(true);
    expect(notes.some((n) => n.amount === 1000n && n.debt === 200n)).toBe(true);
  });
});
