/** Note status in the UTXO model. */
export enum NoteStatus {
  /** Note exists in Merkle tree but hasn't been used yet. */
  Active = 'active',
  /** Note has been nullified (consumed by an operation). */
  Spent = 'spent',
  /** Note is pending insertion (proof submitted, not yet confirmed). */
  Pending = 'pending',
}

/** A private UTXO note representing a position in the lending protocol. */
export interface Note {
  /** The Pedersen commitment (leaf in Merkle tree). */
  commitment: `0x${string}`;
  /** Owner = hash(secretKey). Never reveals secretKey. */
  owner: `0x${string}`;
  /** Collateral asset address. */
  asset: `0x${string}`;
  /** Collateral amount in wei. */
  amount: bigint;
  /** Outstanding debt in wei. */
  debt: bigint;
  /** Debt asset address. */
  debtAsset: `0x${string}`;
  /** Protocol ID (0-based). */
  protocol: number;
  /** Random nonce for commitment uniqueness. */
  nonce: bigint;
  /** Current note status. */
  status: NoteStatus;
  /** Leaf index in the Merkle tree (set after insertion). */
  leafIndex?: number;
  /** Block number when note was created on-chain. */
  createdAtBlock?: number;
}

/** Parameters for creating a new note. */
export interface CreateNoteParams {
  secretKey: `0x${string}`;
  asset: `0x${string}`;
  amount: bigint;
  debt: bigint;
  debtAsset: `0x${string}`;
  protocol: number;
  nonce?: bigint;
}

/** Encrypted backup of a note for recovery. */
export interface NoteBackup {
  /** AES-256-GCM encrypted note data. */
  ciphertext: string;
  /** Initialization vector. */
  iv: string;
  /** Timestamp of backup creation. */
  createdAt: number;
}
