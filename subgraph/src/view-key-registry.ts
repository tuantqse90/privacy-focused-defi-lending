import {
  ViewKeyRegistered as ViewKeyRegisteredEvent,
  ViewKeyRevoked as ViewKeyRevokedEvent,
  ViewKeyDelegated as ViewKeyDelegatedEvent,
  DepositorRegistered as DepositorRegisteredEvent,
} from "../generated/ViewKeyRegistry/ViewKeyRegistry";
import {
  ViewKeyRegistration,
  ViewKeyDelegation,
  DepositorRegistration,
} from "../generated/schema";

export function handleViewKeyRegistered(event: ViewKeyRegisteredEvent): void {
  let id = event.params.depositor.toHexString()
    + "-"
    + event.params.keyIndex.toString();
  let entity = ViewKeyRegistration.load(id);
  if (entity == null) {
    entity = new ViewKeyRegistration(id);
    entity.depositor = event.params.depositor;
    entity.keyIndex = event.params.keyIndex;
  }
  entity.viewKeyPublicKey = event.params.viewKeyPublicKey;
  entity.keyType = event.params.keyType;
  entity.revoked = false;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.save();
}

export function handleViewKeyRevoked(event: ViewKeyRevokedEvent): void {
  let id = event.params.depositor.toHexString()
    + "-"
    + event.params.keyIndex.toString();
  let entity = ViewKeyRegistration.load(id);
  if (entity != null) {
    entity.revoked = true;
    entity.blockNumber = event.block.number;
    entity.blockTimestamp = event.block.timestamp;
    entity.save();
  }
}

export function handleViewKeyDelegated(event: ViewKeyDelegatedEvent): void {
  let id = event.params.depositor.toHexString()
    + "-"
    + event.params.delegationIndex.toString();
  let entity = new ViewKeyDelegation(id);
  entity.depositor = event.params.depositor;
  entity.auditor = event.params.auditor;
  entity.viewKeyPublicKey = event.params.viewKeyPublicKey;
  entity.delegationIndex = event.params.delegationIndex;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.save();
}

export function handleDepositorRegistered(event: DepositorRegisteredEvent): void {
  let id = event.params.commitment.toHexString();
  let entity = new DepositorRegistration(id);
  entity.commitment = event.params.commitment;
  entity.depositor = event.params.depositor;
  entity.blockNumber = event.block.number;
  entity.blockTimestamp = event.block.timestamp;
  entity.save();
}
