/** Merkle tree depth (matches PositionManager.sol TREE_DEPTH). */
export const TREE_DEPTH = 20;

/** Maximum number of leaves in the Merkle tree (2^20). */
export const MAX_LEAVES = 2 ** TREE_DEPTH;

/** Number of cached roots for concurrent proof validation. */
export const ROOTS_HISTORY_SIZE = 100;

/** Scale factor for fixed-point arithmetic (1e18). */
export const SCALE_FACTOR = 1000000000000000000n;

/** Basis points denominator (10000). */
export const BPS = 10000n;

/** Action constants matching circuits/lib/src/lib.nr */
export const ACTION_BORROW = 1n;
export const ACTION_REPAY = 2n;
export const ACTION_WITHDRAW = 3n;
export const ACTION_LIQUIDATE = 4n;

/** Circuit IDs matching ZKVerifier.sol constants. */
export const CIRCUIT_IDS = {
  DEPOSIT: 0,
  BORROW: 1,
  REPAY: 2,
  WITHDRAW: 3,
  LIQUIDATE: 4,
} as const;

/** Number of circuits. */
export const NUM_CIRCUITS = 5;

/** Expected public input counts per circuit (matches ZKVerifier.sol). */
export const PI_COUNTS = {
  [CIRCUIT_IDS.DEPOSIT]: 4,
  [CIRCUIT_IDS.BORROW]: 11,
  [CIRCUIT_IDS.REPAY]: 7,
  [CIRCUIT_IDS.WITHDRAW]: 12,
  [CIRCUIT_IDS.LIQUIDATE]: 12,
} as const;

/** Circuit names for display. */
export const CIRCUIT_NAMES = {
  [CIRCUIT_IDS.DEPOSIT]: 'deposit',
  [CIRCUIT_IDS.BORROW]: 'borrow',
  [CIRCUIT_IDS.REPAY]: 'repay',
  [CIRCUIT_IDS.WITHDRAW]: 'withdraw',
  [CIRCUIT_IDS.LIQUIDATE]: 'liquidate',
} as const;

/** Relayer operation type constants matching Relayer.sol. */
export const OP_TYPES = {
  BORROW: 1,
  REPAY: 2,
  WITHDRAW: 3,
  LIQUIDATE: 4,
} as const;

/** Zero hash (32 zero bytes). */
export const ZERO_HASH = '0x0000000000000000000000000000000000000000000000000000000000000000' as `0x${string}`;
