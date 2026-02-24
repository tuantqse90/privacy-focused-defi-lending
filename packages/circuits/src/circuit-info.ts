import { CIRCUIT_IDS, PI_COUNTS, CIRCUIT_NAMES } from '@privacy-defi/core';
import type { CircuitInfo } from '@privacy-defi/core';

/**
 * Metadata for each circuit including estimated proving times and gate counts.
 *
 * Gate counts are estimates after optimization (branchless Merkle swap,
 * redundant owner removal). Actual counts require nargo compilation.
 *
 * Proving times are estimates for mid-range devices (M1 MacBook / modern desktop).
 */
export const CIRCUIT_METADATA: Record<number, CircuitInfo> = {
  [CIRCUIT_IDS.DEPOSIT]: {
    id: CIRCUIT_IDS.DEPOSIT,
    name: CIRCUIT_NAMES[CIRCUIT_IDS.DEPOSIT],
    publicInputCount: PI_COUNTS[CIRCUIT_IDS.DEPOSIT],
    estimatedProvingTimeMs: 2000,
    estimatedGateCount: 1000,
  },
  [CIRCUIT_IDS.BORROW]: {
    id: CIRCUIT_IDS.BORROW,
    name: CIRCUIT_NAMES[CIRCUIT_IDS.BORROW],
    publicInputCount: PI_COUNTS[CIRCUIT_IDS.BORROW],
    estimatedProvingTimeMs: 5000,
    estimatedGateCount: 6500,
  },
  [CIRCUIT_IDS.REPAY]: {
    id: CIRCUIT_IDS.REPAY,
    name: CIRCUIT_NAMES[CIRCUIT_IDS.REPAY],
    publicInputCount: PI_COUNTS[CIRCUIT_IDS.REPAY],
    estimatedProvingTimeMs: 4000,
    estimatedGateCount: 6400,
  },
  [CIRCUIT_IDS.WITHDRAW]: {
    id: CIRCUIT_IDS.WITHDRAW,
    name: CIRCUIT_NAMES[CIRCUIT_IDS.WITHDRAW],
    publicInputCount: PI_COUNTS[CIRCUIT_IDS.WITHDRAW],
    estimatedProvingTimeMs: 5500,
    estimatedGateCount: 6700,
  },
  [CIRCUIT_IDS.LIQUIDATE]: {
    id: CIRCUIT_IDS.LIQUIDATE,
    name: CIRCUIT_NAMES[CIRCUIT_IDS.LIQUIDATE],
    publicInputCount: PI_COUNTS[CIRCUIT_IDS.LIQUIDATE],
    estimatedProvingTimeMs: 6000,
    estimatedGateCount: 6200,
  },
};

/** Get circuit metadata by ID. */
export function getCircuitInfo(circuitId: number): CircuitInfo {
  const info = CIRCUIT_METADATA[circuitId];
  if (!info) throw new Error(`Unknown circuit ID: ${circuitId}`);
  return info;
}
