import { BigInt } from "@graphprotocol/graph-ts";
import {
  LeafInserted as LeafInsertedEvent,
  NullifierMarked as NullifierMarkedEvent,
} from "../generated/PositionManager/PositionManager";
import { MerkleLeaf, MerkleRoot, Nullifier } from "../generated/schema";
import { getOrCreateStats } from "./utils";

export function handleLeafInserted(event: LeafInsertedEvent): void {
  let commitmentHex = event.params.commitment.toHexString();
  let rootHex = event.params.newRoot.toHexString();

  // Create or update MerkleLeaf
  let leaf = MerkleLeaf.load(commitmentHex);
  if (leaf == null) {
    leaf = new MerkleLeaf(commitmentHex);
    leaf.commitment = event.params.commitment;
    leaf.blockNumber = event.block.number;
    leaf.blockTimestamp = event.block.timestamp;
  }
  leaf.leafIndex = event.params.index;
  leaf.root = rootHex;
  leaf.save();

  // Create MerkleRoot snapshot
  let root = new MerkleRoot(rootHex);
  root.rootHash = event.params.newRoot;
  root.leafIndex = event.params.index;
  root.blockNumber = event.block.number;
  root.blockTimestamp = event.block.timestamp;
  root.save();

  // Increment stats
  let stats = getOrCreateStats();
  stats.totalLeaves = stats.totalLeaves.plus(BigInt.fromI32(1));
  stats.save();
}

export function handleNullifierMarked(event: NullifierMarkedEvent): void {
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

  let stats = getOrCreateStats();
  stats.totalNullifiers = stats.totalNullifiers.plus(BigInt.fromI32(1));
  stats.save();
}
