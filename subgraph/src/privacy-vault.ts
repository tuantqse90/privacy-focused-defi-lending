import { BigInt } from "@graphprotocol/graph-ts";
import {
  Deposit as DepositEvent,
  Borrow as BorrowEvent,
  Repay as RepayEvent,
  Withdrawal as WithdrawalEvent,
  Liquidation as LiquidationEvent,
  NoteCreated as NoteCreatedEvent,
  NoteNullified as NoteNullifiedEvent,
  EncryptedNoteData as EncryptedNoteDataEvent,
  EncryptedNoteDataHash as EncryptedNoteDataHashEvent,
  AdapterRegistered as AdapterRegisteredEvent,
  AdapterRemoved as AdapterRemovedEvent,
  DenominationUpdated as DenominationUpdatedEvent,
  EncryptedDataModeUpdated as EncryptedDataModeUpdatedEvent,
} from "../generated/PrivacyVault/PrivacyVault";
import {
  ProtocolEvent,
  MerkleLeaf,
  Nullifier,
  EncryptedNote,
  ProtocolAdapter,
  Denomination,
} from "../generated/schema";
import { eventId, getOrCreateStats } from "./utils";

// --- Operation events ---

export function handleDeposit(event: DepositEvent): void {
  let entity = new ProtocolEvent(eventId(event));
  entity.txHash = event.transaction.hash;
  entity.logIndex = event.logIndex;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.opType = "Deposit";
  entity.commitment = event.params.commitment;
  entity.asset = event.params.asset;
  entity.protocolId = event.params.protocolId;
  entity.save();

  let stats = getOrCreateStats();
  stats.totalDeposits = stats.totalDeposits.plus(BigInt.fromI32(1));
  stats.save();
}

export function handleBorrow(event: BorrowEvent): void {
  let entity = new ProtocolEvent(eventId(event));
  entity.txHash = event.transaction.hash;
  entity.logIndex = event.logIndex;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.opType = "Borrow";
  entity.nullifier = event.params.nullifier;
  entity.newCommitment = event.params.newCommitment;
  entity.protocolId = event.params.protocolId;
  entity.save();

  let stats = getOrCreateStats();
  stats.totalBorrows = stats.totalBorrows.plus(BigInt.fromI32(1));
  stats.save();
}

export function handleRepay(event: RepayEvent): void {
  let entity = new ProtocolEvent(eventId(event));
  entity.txHash = event.transaction.hash;
  entity.logIndex = event.logIndex;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.opType = "Repay";
  entity.nullifier = event.params.nullifier;
  entity.newCommitment = event.params.newCommitment;
  entity.protocolId = event.params.protocolId;
  entity.save();

  let stats = getOrCreateStats();
  stats.totalRepays = stats.totalRepays.plus(BigInt.fromI32(1));
  stats.save();
}

export function handleWithdrawal(event: WithdrawalEvent): void {
  let entity = new ProtocolEvent(eventId(event));
  entity.txHash = event.transaction.hash;
  entity.logIndex = event.logIndex;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.opType = "Withdrawal";
  entity.nullifier = event.params.nullifier;
  entity.newCommitment = event.params.newCommitment;
  entity.protocolId = event.params.protocolId;
  entity.save();

  let stats = getOrCreateStats();
  stats.totalWithdrawals = stats.totalWithdrawals.plus(BigInt.fromI32(1));
  stats.save();
}

export function handleLiquidation(event: LiquidationEvent): void {
  let entity = new ProtocolEvent(eventId(event));
  entity.txHash = event.transaction.hash;
  entity.logIndex = event.logIndex;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.opType = "Liquidation";
  entity.nullifier = event.params.nullifier;
  entity.newCommitment = event.params.newCommitment;
  entity.protocolId = event.params.protocolId;
  entity.save();

  let stats = getOrCreateStats();
  stats.totalLiquidations = stats.totalLiquidations.plus(BigInt.fromI32(1));
  stats.save();
}

// --- Note lifecycle events ---

export function handleNoteCreated(event: NoteCreatedEvent): void {
  let id = event.params.commitment.toHexString();
  let entity = MerkleLeaf.load(id);
  if (entity == null) {
    entity = new MerkleLeaf(id);
    entity.commitment = event.params.commitment;
    entity.leafIndex = event.params.leafIndex;
    entity.blockNumber = event.block.number;
    entity.blockTimestamp = event.block.timestamp;
    entity.save();
  }
}

export function handleNoteNullified(event: NoteNullifiedEvent): void {
  let id = event.params.nullifier.toHexString();
  let entity = Nullifier.load(id);
  if (entity == null) {
    entity = new Nullifier(id);
    entity.nullifierHash = event.params.nullifier;
    entity.blockNumber = event.block.number;
    entity.blockTimestamp = event.block.timestamp;
    entity.txHash = event.transaction.hash;
    entity.save();
  }
}

// --- Encrypted data events ---

export function handleEncryptedNoteData(event: EncryptedNoteDataEvent): void {
  let id = event.params.commitment.toHexString();
  let entity = EncryptedNote.load(id);
  if (entity == null) {
    entity = new EncryptedNote(id);
    entity.commitment = event.params.commitment;
    entity.blockNumber = event.block.number;
    entity.blockTimestamp = event.block.timestamp;
  }
  entity.encryptedData = event.params.encryptedData;
  entity.storageMode = "full";
  entity.save();
}

export function handleEncryptedNoteDataHash(event: EncryptedNoteDataHashEvent): void {
  let id = event.params.commitment.toHexString();
  let entity = EncryptedNote.load(id);
  if (entity == null) {
    entity = new EncryptedNote(id);
    entity.commitment = event.params.commitment;
    entity.blockNumber = event.block.number;
    entity.blockTimestamp = event.block.timestamp;
  }
  entity.dataHash = event.params.dataHash;
  entity.storageMode = "hash-only";
  entity.save();
}

// --- Admin events ---

export function handleAdapterRegistered(event: AdapterRegisteredEvent): void {
  let id = event.params.protocolId.toString();
  let entity = ProtocolAdapter.load(id);
  if (entity == null) {
    entity = new ProtocolAdapter(id);
    entity.protocolId = event.params.protocolId;
  }
  entity.adapter = event.params.adapter;
  entity.active = true;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.save();
}

export function handleAdapterRemoved(event: AdapterRemovedEvent): void {
  let id = event.params.protocolId.toString();
  let entity = ProtocolAdapter.load(id);
  if (entity != null) {
    entity.active = false;
    entity.blockNumber = event.block.number;
    entity.blockTimestamp = event.block.timestamp;
    entity.save();
  }
}

export function handleDenominationUpdated(event: DenominationUpdatedEvent): void {
  let id = event.params.asset.toHexString() + "-" + event.params.amount.toString();
  let entity = Denomination.load(id);
  if (entity == null) {
    entity = new Denomination(id);
    entity.asset = event.params.asset;
    entity.amount = event.params.amount;
  }
  entity.allowed = event.params.allowed;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.save();
}

export function handleEncryptedDataModeUpdated(event: EncryptedDataModeUpdatedEvent): void {
  let stats = getOrCreateStats();
  stats.encryptedDataMode = event.params.mode;
  stats.save();
}
