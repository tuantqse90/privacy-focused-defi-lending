import type { Note } from './note.js';
import type { AssetClass } from '../denominations.js';
import type { ProgressCallback } from './proof.js';

/** Parameters for a deposit operation. */
export interface DepositParams {
  /** Collateral asset address. */
  asset: `0x${string}`;
  /** Amount to deposit in wei. */
  amount: bigint;
  /** Target lending protocol ID. */
  protocolId: number;
  /** User's secret key for note ownership. */
  secretKey: `0x${string}`;
  /** Asset class for denomination validation (optional, defaults to ERC20). */
  assetClass?: AssetClass;
  /** Callback for proof generation progress updates. */
  onProofProgress?: ProgressCallback;
}

/** Parameters for a borrow operation. */
export interface BorrowParams {
  /** Note to borrow against (will be nullified). */
  note: Note;
  /** Amount to borrow in wei. */
  borrowAmount: bigint;
  /** Recipient address for borrowed funds. */
  recipient: `0x${string}`;
  /** User's secret key. */
  secretKey: `0x${string}`;
  /** Maximum relayer fee in wei. */
  maxRelayerFee: bigint;
  /** Callback for proof generation progress updates. */
  onProofProgress?: ProgressCallback;
}

/** Parameters for a repay operation. */
export interface RepayParams {
  /** Note with outstanding debt (will be nullified). */
  note: Note;
  /** Amount to repay in wei. */
  repayAmount: bigint;
  /** User's secret key. */
  secretKey: `0x${string}`;
  /** Maximum relayer fee in wei. */
  maxRelayerFee: bigint;
  /** Callback for proof generation progress updates. */
  onProofProgress?: ProgressCallback;
}

/** Parameters for a withdraw operation. */
export interface WithdrawParams {
  /** Note to withdraw from (will be nullified). */
  note: Note;
  /** Amount to withdraw in wei. */
  withdrawAmount: bigint;
  /** Recipient address for withdrawn funds. */
  recipient: `0x${string}`;
  /** User's secret key. */
  secretKey: `0x${string}`;
  /** Maximum relayer fee in wei. */
  maxRelayerFee: bigint;
  /** Callback for proof generation progress updates. */
  onProofProgress?: ProgressCallback;
}

/** Parameters for a liquidation operation. */
export interface LiquidateParams {
  /** Note to liquidate (must be unhealthy). */
  note: Note;
  /** Amount of collateral to seize. */
  liquidationAmount: bigint;
  /** Amount of debt to cover. */
  debtToCover: bigint;
  /** Address of the liquidator. */
  liquidatorAddress: `0x${string}`;
  /** Collateral asset price (oracle). */
  priceCollateral: bigint;
  /** Debt asset price (oracle). */
  priceDebt: bigint;
  /** Liquidation threshold in basis points. */
  liquidationThreshold: bigint;
  /** Liquidation bonus in basis points. */
  bonus: bigint;
  /** Close factor in basis points. */
  closeFactor: bigint;
  /** User's secret key. */
  secretKey: `0x${string}`;
  /** Maximum relayer fee in wei. */
  maxRelayerFee: bigint;
  /** Callback for proof generation progress updates. */
  onProofProgress?: ProgressCallback;
}

/** Result of any privacy operation. */
export interface OperationResult {
  /** Transaction hash (or Celery task ID if relayed). */
  txHash: `0x${string}`;
  /** The new note created by this operation (if any). */
  newNote?: Note;
  /** The nullified (spent) note commitment. */
  nullifiedCommitment?: `0x${string}`;
  /** ECIES-encrypted position metadata (hex-encoded, if liquidation public key was configured). */
  encryptedData?: `0x${string}`;
  /** keccak256 hash of encryptedData (set when encryptedDataMode is 'offchain'). */
  encryptedDataHash?: `0x${string}`;
  /** View-key-encrypted position metadata (hex-encoded, if view key seed was configured). */
  viewKeyEncryptedData?: `0x${string}`;
  /** ZK proof bytes (hex-encoded). Available after proof generation for client-side submission. */
  proof?: `0x${string}`;
  /** Public inputs for the ZK proof. Available after proof generation for client-side submission. */
  publicInputs?: `0x${string}`[];
  /** Note commitment (bytes32). Available after proof generation for client-side submission. */
  commitment?: `0x${string}`;
}
