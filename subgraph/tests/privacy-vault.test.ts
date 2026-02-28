import { assert, describe, test, clearStore, beforeEach, newMockEvent } from "matchstick-as";
import { BigInt, Bytes, Address, ethereum } from "@graphprotocol/graph-ts";
import {
  handleDeposit,
  handleBorrow,
  handleRepay,
  handleWithdrawal,
  handleLiquidation,
  handleNoteCreated,
  handleNoteNullified,
  handleEncryptedNoteData,
  handleEncryptedNoteDataHash,
  handleAdapterRegistered,
  handleAdapterRemoved,
  handleDenominationUpdated,
  handleEncryptedDataModeUpdated,
} from "../src/privacy-vault";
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

const COMMITMENT = Bytes.fromHexString("0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef");
const NULLIFIER = Bytes.fromHexString("0xfedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321");
const NEW_COMMITMENT = Bytes.fromHexString("0xaaaa567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef");
const ASSET = Address.fromString("0x0000000000000000000000000000000000000001");
const ADAPTER = Address.fromString("0x0000000000000000000000000000000000000002");

function createDepositEvent(): DepositEvent {
  let event = changetype<DepositEvent>(newMockEvent());
  event.parameters = new Array();
  event.parameters.push(new ethereum.EventParam("commitment", ethereum.Value.fromFixedBytes(COMMITMENT)));
  event.parameters.push(new ethereum.EventParam("asset", ethereum.Value.fromAddress(ASSET)));
  event.parameters.push(new ethereum.EventParam("protocolId", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(1))));
  return event;
}

function createBorrowEvent(): BorrowEvent {
  let event = changetype<BorrowEvent>(newMockEvent());
  event.parameters = new Array();
  event.parameters.push(new ethereum.EventParam("nullifier", ethereum.Value.fromFixedBytes(NULLIFIER)));
  event.parameters.push(new ethereum.EventParam("newCommitment", ethereum.Value.fromFixedBytes(NEW_COMMITMENT)));
  event.parameters.push(new ethereum.EventParam("protocolId", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(1))));
  return event;
}

describe("PrivacyVault Handlers", () => {
  beforeEach(() => {
    clearStore();
  });

  test("handleDeposit creates ProtocolEvent and increments stats", () => {
    let event = createDepositEvent();
    handleDeposit(event);

    let id = event.transaction.hash.toHexString() + "-" + event.logIndex.toString();
    assert.entityCount("ProtocolEvent", 1);
    assert.fieldEquals("ProtocolEvent", id, "opType", "Deposit");
    assert.fieldEquals("ProtocolEvent", id, "commitment", COMMITMENT.toHexString());
    assert.fieldEquals("ProtocolStats", "global", "totalDeposits", "1");
  });

  test("handleBorrow creates ProtocolEvent and increments stats", () => {
    let event = createBorrowEvent();
    handleBorrow(event);

    let id = event.transaction.hash.toHexString() + "-" + event.logIndex.toString();
    assert.entityCount("ProtocolEvent", 1);
    assert.fieldEquals("ProtocolEvent", id, "opType", "Borrow");
    assert.fieldEquals("ProtocolEvent", id, "nullifier", NULLIFIER.toHexString());
    assert.fieldEquals("ProtocolStats", "global", "totalBorrows", "1");
  });

  test("handleRepay creates ProtocolEvent and increments stats", () => {
    let event = changetype<RepayEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("nullifier", ethereum.Value.fromFixedBytes(NULLIFIER)));
    event.parameters.push(new ethereum.EventParam("newCommitment", ethereum.Value.fromFixedBytes(NEW_COMMITMENT)));
    event.parameters.push(new ethereum.EventParam("protocolId", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(1))));
    handleRepay(event);

    assert.fieldEquals("ProtocolStats", "global", "totalRepays", "1");
  });

  test("handleWithdrawal creates ProtocolEvent and increments stats", () => {
    let event = changetype<WithdrawalEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("nullifier", ethereum.Value.fromFixedBytes(NULLIFIER)));
    event.parameters.push(new ethereum.EventParam("newCommitment", ethereum.Value.fromFixedBytes(NEW_COMMITMENT)));
    event.parameters.push(new ethereum.EventParam("protocolId", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(1))));
    handleWithdrawal(event);

    assert.fieldEquals("ProtocolStats", "global", "totalWithdrawals", "1");
  });

  test("handleLiquidation creates ProtocolEvent and increments stats", () => {
    let event = changetype<LiquidationEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("nullifier", ethereum.Value.fromFixedBytes(NULLIFIER)));
    event.parameters.push(new ethereum.EventParam("newCommitment", ethereum.Value.fromFixedBytes(NEW_COMMITMENT)));
    event.parameters.push(new ethereum.EventParam("protocolId", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(1))));
    handleLiquidation(event);

    assert.fieldEquals("ProtocolStats", "global", "totalLiquidations", "1");
  });

  test("multiple operations increment stats correctly", () => {
    handleDeposit(createDepositEvent());
    handleDeposit(createDepositEvent());
    handleBorrow(createBorrowEvent());

    assert.fieldEquals("ProtocolStats", "global", "totalDeposits", "2");
    assert.fieldEquals("ProtocolStats", "global", "totalBorrows", "1");
  });

  test("handleNoteCreated creates MerkleLeaf", () => {
    let event = changetype<NoteCreatedEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("commitment", ethereum.Value.fromFixedBytes(COMMITMENT)));
    event.parameters.push(new ethereum.EventParam("leafIndex", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(42))));
    handleNoteCreated(event);

    let id = COMMITMENT.toHexString();
    assert.entityCount("MerkleLeaf", 1);
    assert.fieldEquals("MerkleLeaf", id, "leafIndex", "42");
  });

  test("handleNoteNullified creates Nullifier", () => {
    let event = changetype<NoteNullifiedEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("nullifier", ethereum.Value.fromFixedBytes(NULLIFIER)));
    handleNoteNullified(event);

    let id = NULLIFIER.toHexString();
    assert.entityCount("Nullifier", 1);
    assert.fieldEquals("Nullifier", id, "nullifierHash", NULLIFIER.toHexString());
  });

  test("handleEncryptedNoteData creates EncryptedNote with full mode", () => {
    let data = Bytes.fromHexString("0xdeadbeef");
    let event = changetype<EncryptedNoteDataEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("commitment", ethereum.Value.fromFixedBytes(COMMITMENT)));
    event.parameters.push(new ethereum.EventParam("encryptedData", ethereum.Value.fromBytes(data)));
    handleEncryptedNoteData(event);

    let id = COMMITMENT.toHexString();
    assert.fieldEquals("EncryptedNote", id, "storageMode", "full");
    assert.fieldEquals("EncryptedNote", id, "encryptedData", data.toHexString());
  });

  test("handleEncryptedNoteDataHash creates EncryptedNote with hash-only mode", () => {
    let hash = Bytes.fromHexString("0xaaaa567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef");
    let event = changetype<EncryptedNoteDataHashEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("commitment", ethereum.Value.fromFixedBytes(COMMITMENT)));
    event.parameters.push(new ethereum.EventParam("dataHash", ethereum.Value.fromFixedBytes(hash)));
    handleEncryptedNoteDataHash(event);

    let id = COMMITMENT.toHexString();
    assert.fieldEquals("EncryptedNote", id, "storageMode", "hash-only");
    assert.fieldEquals("EncryptedNote", id, "dataHash", hash.toHexString());
  });

  test("handleAdapterRegistered creates ProtocolAdapter", () => {
    let event = changetype<AdapterRegisteredEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("protocolId", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(1))));
    event.parameters.push(new ethereum.EventParam("adapter", ethereum.Value.fromAddress(ADAPTER)));
    handleAdapterRegistered(event);

    assert.fieldEquals("ProtocolAdapter", "1", "active", "true");
    assert.fieldEquals("ProtocolAdapter", "1", "adapter", ADAPTER.toHexString());
  });

  test("handleAdapterRemoved deactivates ProtocolAdapter", () => {
    // Register first
    let regEvent = changetype<AdapterRegisteredEvent>(newMockEvent());
    regEvent.parameters = new Array();
    regEvent.parameters.push(new ethereum.EventParam("protocolId", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(1))));
    regEvent.parameters.push(new ethereum.EventParam("adapter", ethereum.Value.fromAddress(ADAPTER)));
    handleAdapterRegistered(regEvent);

    // Remove
    let rmEvent = changetype<AdapterRemovedEvent>(newMockEvent());
    rmEvent.parameters = new Array();
    rmEvent.parameters.push(new ethereum.EventParam("protocolId", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(1))));
    handleAdapterRemoved(rmEvent);

    assert.fieldEquals("ProtocolAdapter", "1", "active", "false");
  });

  test("handleDenominationUpdated creates Denomination", () => {
    let event = changetype<DenominationUpdatedEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("asset", ethereum.Value.fromAddress(ASSET)));
    event.parameters.push(new ethereum.EventParam("amount", ethereum.Value.fromUnsignedBigInt(BigInt.fromString("100000000000000000"))));
    event.parameters.push(new ethereum.EventParam("allowed", ethereum.Value.fromBoolean(true)));
    handleDenominationUpdated(event);

    let id = ASSET.toHexString() + "-" + "100000000000000000";
    assert.fieldEquals("Denomination", id, "allowed", "true");
  });

  test("handleEncryptedDataModeUpdated updates stats", () => {
    let event = changetype<EncryptedDataModeUpdatedEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("mode", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(1))));
    handleEncryptedDataModeUpdated(event);

    assert.fieldEquals("ProtocolStats", "global", "encryptedDataMode", "1");
  });
});
