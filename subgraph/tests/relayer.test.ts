import { assert, describe, test, clearStore, beforeEach, newMockEvent } from "matchstick-as";
import { BigInt, Bytes, Address, ethereum } from "@graphprotocol/graph-ts";
import { handleRelayed, handleRelayerAdded, handleRelayerRemoved } from "../src/relayer";
import {
  Relayed as RelayedEvent,
  RelayerAdded as RelayerAddedEvent,
  RelayerRemoved as RelayerRemovedEvent,
} from "../generated/Relayer/Relayer";

const RELAYER = Address.fromString("0x0000000000000000000000000000000000000099");
const NONCE = Bytes.fromHexString("0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef");

describe("Relayer Handlers", () => {
  beforeEach(() => {
    clearStore();
  });

  test("handleRelayed creates RelayOperation and increments stats", () => {
    let event = changetype<RelayedEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("relayer", ethereum.Value.fromAddress(RELAYER)));
    event.parameters.push(new ethereum.EventParam("opType", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(0))));
    event.parameters.push(new ethereum.EventParam("relayNonce", ethereum.Value.fromFixedBytes(NONCE)));
    handleRelayed(event);

    let id = event.transaction.hash.toHexString() + "-" + event.logIndex.toString();
    assert.entityCount("RelayOperation", 1);
    assert.fieldEquals("RelayOperation", id, "relayer", RELAYER.toHexString());
    assert.fieldEquals("RelayOperation", id, "opType", "0");
    assert.fieldEquals("ProtocolStats", "global", "totalRelayOperations", "1");
  });

  test("handleRelayerAdded creates AuthorizedRelayer", () => {
    let event = changetype<RelayerAddedEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("relayer", ethereum.Value.fromAddress(RELAYER)));
    handleRelayerAdded(event);

    let id = RELAYER.toHexString();
    assert.entityCount("AuthorizedRelayer", 1);
    assert.fieldEquals("AuthorizedRelayer", id, "active", "true");
  });

  test("handleRelayerRemoved deactivates AuthorizedRelayer", () => {
    // Add first
    let addEvent = changetype<RelayerAddedEvent>(newMockEvent());
    addEvent.parameters = new Array();
    addEvent.parameters.push(new ethereum.EventParam("relayer", ethereum.Value.fromAddress(RELAYER)));
    handleRelayerAdded(addEvent);

    // Remove
    let rmEvent = changetype<RelayerRemovedEvent>(newMockEvent());
    rmEvent.parameters = new Array();
    rmEvent.parameters.push(new ethereum.EventParam("relayer", ethereum.Value.fromAddress(RELAYER)));
    handleRelayerRemoved(rmEvent);

    assert.fieldEquals("AuthorizedRelayer", RELAYER.toHexString(), "active", "false");
  });
});
