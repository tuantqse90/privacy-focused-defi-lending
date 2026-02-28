import { BigInt, ethereum } from "@graphprotocol/graph-ts";
import { ProtocolStats } from "../generated/schema";

export const GLOBAL_STATS_ID = "global";

export function getOrCreateStats(): ProtocolStats {
  let stats = ProtocolStats.load(GLOBAL_STATS_ID);
  if (stats == null) {
    stats = new ProtocolStats(GLOBAL_STATS_ID);
    stats.totalDeposits = BigInt.zero();
    stats.totalBorrows = BigInt.zero();
    stats.totalRepays = BigInt.zero();
    stats.totalWithdrawals = BigInt.zero();
    stats.totalLiquidations = BigInt.zero();
    stats.totalLeaves = BigInt.zero();
    stats.totalNullifiers = BigInt.zero();
    stats.totalRelayOperations = BigInt.zero();
    stats.encryptedDataMode = 0;
  }
  return stats;
}

export function eventId(event: ethereum.Event): string {
  return event.transaction.hash.toHexString()
    + "-"
    + event.logIndex.toString();
}
