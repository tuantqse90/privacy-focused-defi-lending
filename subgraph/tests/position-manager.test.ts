import { assert, describe, test, clearStore, beforeEach, newMockEvent } from "matchstick-as";
import { BigInt, Bytes, ethereum } from "@graphprotocol/graph-ts";
import { handleLeafInserted, handleNullifierMarked } from "../src/position-manager";
import {
  LeafInserted as LeafInsertedEvent,
  NullifierMarked as NullifierMarkedEvent,
} from "../generated/PositionManager/PositionManager";

const COMMITMENT = Bytes.fromHexString("0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef");
const ROOT = Bytes.fromHexString("0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890");
const NULLIFIER = Bytes.fromHexString("0xfedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321");

describe("PositionManager Handlers", () => {
  beforeEach(() => {
    clearStore();
  });

  test("handleLeafInserted creates MerkleLeaf and MerkleRoot", () => {
    let event = changetype<LeafInsertedEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("commitment", ethereum.Value.fromFixedBytes(COMMITMENT)));
    event.parameters.push(new ethereum.EventParam("index", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(5))));
    event.parameters.push(new ethereum.EventParam("newRoot", ethereum.Value.fromFixedBytes(ROOT)));
    handleLeafInserted(event);

    // MerkleLeaf
    let leafId = COMMITMENT.toHexString();
    assert.entityCount("MerkleLeaf", 1);
    assert.fieldEquals("MerkleLeaf", leafId, "leafIndex", "5");
    assert.fieldEquals("MerkleLeaf", leafId, "root", ROOT.toHexString());

    // MerkleRoot
    let rootId = ROOT.toHexString();
    assert.entityCount("MerkleRoot", 1);
    assert.fieldEquals("MerkleRoot", rootId, "leafIndex", "5");

    // Stats
    assert.fieldEquals("ProtocolStats", "global", "totalLeaves", "1");
  });

  test("handleLeafInserted increments totalLeaves on multiple inserts", () => {
    for (let i = 0; i < 3; i++) {
      let commitment = Bytes.fromI32(i + 100);
      let root = Bytes.fromI32(i + 200);
      let event = changetype<LeafInsertedEvent>(newMockEvent());
      event.parameters = new Array();
      event.parameters.push(new ethereum.EventParam("commitment", ethereum.Value.fromFixedBytes(commitment)));
      event.parameters.push(new ethereum.EventParam("index", ethereum.Value.fromUnsignedBigInt(BigInt.fromI32(i))));
      event.parameters.push(new ethereum.EventParam("newRoot", ethereum.Value.fromFixedBytes(root)));
      handleLeafInserted(event);
    }

    assert.fieldEquals("ProtocolStats", "global", "totalLeaves", "3");
  });

  test("handleNullifierMarked creates Nullifier and increments stats", () => {
    let event = changetype<NullifierMarkedEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("nullifier", ethereum.Value.fromFixedBytes(NULLIFIER)));
    handleNullifierMarked(event);

    let id = NULLIFIER.toHexString();
    assert.entityCount("Nullifier", 1);
    assert.fieldEquals("Nullifier", id, "nullifierHash", NULLIFIER.toHexString());
    assert.fieldEquals("ProtocolStats", "global", "totalNullifiers", "1");
  });

  test("handleNullifierMarked is idempotent for same nullifier", () => {
    let event = changetype<NullifierMarkedEvent>(newMockEvent());
    event.parameters = new Array();
    event.parameters.push(new ethereum.EventParam("nullifier", ethereum.Value.fromFixedBytes(NULLIFIER)));

    handleNullifierMarked(event);
    handleNullifierMarked(event);

    assert.entityCount("Nullifier", 1);
    // Stats still increments both times (matches contract behavior)
    assert.fieldEquals("ProtocolStats", "global", "totalNullifiers", "2");
  });
});
