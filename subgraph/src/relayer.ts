import { BigInt } from "@graphprotocol/graph-ts";
import {
  Relayed as RelayedEvent,
  RelayerAdded as RelayerAddedEvent,
  RelayerRemoved as RelayerRemovedEvent,
} from "../generated/Relayer/Relayer";
import { RelayOperation, AuthorizedRelayer } from "../generated/schema";
import { eventId, getOrCreateStats } from "./utils";

export function handleRelayed(event: RelayedEvent): void {
  let entity = new RelayOperation(eventId(event));
  entity.relayer = event.params.relayer;
  entity.opType = event.params.opType;
  entity.relayNonce = event.params.relayNonce;
  entity.txHash = event.transaction.hash;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.save();

  let stats = getOrCreateStats();
  stats.totalRelayOperations = stats.totalRelayOperations.plus(BigInt.fromI32(1));
  stats.save();
}

export function handleRelayerAdded(event: RelayerAddedEvent): void {
  let id = event.params.relayer.toHexString();
  let entity = AuthorizedRelayer.load(id);
  if (entity == null) {
    entity = new AuthorizedRelayer(id);
    entity.relayer = event.params.relayer;
  }
  entity.active = true;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.save();
}

export function handleRelayerRemoved(event: RelayerRemovedEvent): void {
  let id = event.params.relayer.toHexString();
  let entity = AuthorizedRelayer.load(id);
  if (entity != null) {
    entity.active = false;
    entity.blockNumber = event.block.number;
    entity.blockTimestamp = event.block.timestamp;
    entity.save();
  }
}
