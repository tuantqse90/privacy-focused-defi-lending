import { assert, describe, test, clearStore, beforeEach, newMockEvent } from "matchstick-as";
import { BigInt, Bytes, Address, ethereum } from "@graphprotocol/graph-ts";
import {
  handleViewKeyRegistered,
  handleViewKeyRevoked,
  handleViewKeyDelegated,
  handleDepositorRegistered,
} from "../src/view-key-registry";
import {
  ViewKeyRegistered as ViewKeyRegisteredEvent,
  ViewKeyRevoked as ViewKeyRevokedEvent,
  ViewKeyDelegated as ViewKeyDelegatedEvent,
  DepositorRegistered as DepositorRegisteredEvent,
} from "../generated/ViewKeyRegistry/ViewKeyRegistry";

const DEPOSITOR = Address.fromString("0x0000000000000000000000000000000000000011");
const AUDITOR = Address.fromString("0x0000000000000000000000000000000000000022");
const VIEW_KEY = Bytes.fromHexString("0xaabbccddaabbccddaabbccddaabbccddaabbccddaabbccddaabbccddaabbccdd");
const COMMITMENT = Bytes.fromHexString("0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef");

describe("ViewKeyRegistry Handlers", () => {
  beforeEach(() => {
    clearStore();
  });

  test("handleViewKeyRegistered creates ViewKeyRegistration", () => {
    let event = changetype<ViewKeyRegisteredEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("depositor", ethereum.Value.fromAddress(DEPOSITOR)));
    event.parameters.push(new ethereum.EventParam("viewKeyPublicKey", ethereum.Value.fromFixedBytes(VIEW_KEY)));
    event.parameters.push(new ethereum.EventParam("keyType", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(0))));
    event.parameters.push(new ethereum.EventParam("keyIndex", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(0))));
    handleViewKeyRegistered(event);

    let id = DEPOSITOR.toHexString() + "-0";
    assert.entityCount("ViewKeyRegistration", 1);
    assert.fieldEquals("ViewKeyRegistration", id, "depositor", DEPOSITOR.toHexString());
    assert.fieldEquals("ViewKeyRegistration", id, "keyType", "0");
    assert.fieldEquals("ViewKeyRegistration", id, "revoked", "false");
  });

  test("handleViewKeyRevoked sets revoked to true", () => {
    // Register first
    let regEvent = changetype<ViewKeyRegisteredEvent>(newMockEvent());
    regEvent.parameters = new Array();
    regEvent.parameters.push(new ethereum.EventParam("depositor", ethereum.Value.fromAddress(DEPOSITOR)));
    regEvent.parameters.push(new ethereum.EventParam("viewKeyPublicKey", ethereum.Value.fromFixedBytes(VIEW_KEY)));
    regEvent.parameters.push(new ethereum.EventParam("keyType", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(0))));
    regEvent.parameters.push(new ethereum.EventParam("keyIndex", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(0))));
    handleViewKeyRegistered(regEvent);

    // Revoke
    let revokeEvent = changetype<ViewKeyRevokedEvent>(newMockEvent());
    revokeEvent.parameters = new Array();
    revokeEvent.parameters.push(new ethereum.EventParam("depositor", ethereum.Value.fromAddress(DEPOSITOR)));
    revokeEvent.parameters.push(new ethereum.EventParam("keyIndex", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(0))));
    handleViewKeyRevoked(revokeEvent);

    let id = DEPOSITOR.toHexString() + "-0";
    assert.fieldEquals("ViewKeyRegistration", id, "revoked", "true");
  });

  test("handleViewKeyDelegated creates ViewKeyDelegation", () => {
    let event = changetype<ViewKeyDelegatedEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("depositor", ethereum.Value.fromAddress(DEPOSITOR)));
    event.parameters.push(new ethereum.EventParam("auditor", ethereum.Value.fromAddress(AUDITOR)));
    event.parameters.push(new ethereum.EventParam("viewKeyPublicKey", ethereum.Value.fromFixedBytes(VIEW_KEY)));
    event.parameters.push(new ethereum.EventParam("delegationIndex", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(0))));
    handleViewKeyDelegated(event);

    let id = DEPOSITOR.toHexString() + "-0";
    assert.entityCount("ViewKeyDelegation", 1);
    assert.fieldEquals("ViewKeyDelegation", id, "auditor", AUDITOR.toHexString());
  });

  test("handleDepositorRegistered creates DepositorRegistration", () => {
    let event = changetype<DepositorRegisteredEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("commitment", ethereum.Value.fromFixedBytes(COMMITMENT)));
    event.parameters.push(new ethereum.EventParam("depositor", ethereum.Value.fromAddress(DEPOSITOR)));
    handleDepositorRegistered(event);

    let id = COMMITMENT.toHexString();
    assert.entityCount("DepositorRegistration", 1);
    assert.fieldEquals("DepositorRegistration", id, "depositor", DEPOSITOR.toHexString());
  });
});
