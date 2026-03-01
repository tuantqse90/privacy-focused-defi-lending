/** Result of generating a ZK proof. */
export interface ProofResult {
  /** Hex-encoded proof bytes. */
  proof: `0x${string}`;
  /** Public inputs as hex-encoded bytes32 values. */
  publicInputs: `0x${string}`[];
}

/** Merkle path for proving membership. */
export interface MerklePath {
  /** Sibling hashes along the path (depth elements). */
  siblings: `0x${string}`[];
  /** Bit indices: 0 = left child, 1 = right child. */
  pathIndices: number[];
  /** Merkle root this path leads to. */
  root: `0x${string}`;
}

/** Inputs for deposit proof generation. */
export interface DepositProofInput {
  commitment: `0x${string}`;
  amount: bigint;
  asset: `0x${string}`;
  protocol: number;
  /** Owner address (needed for real proving to compute commitment). */
  owner?: `0x${string}`;
  /** Nonce value (needed for real proving). */
  nonce?: bigint;
  /** Secret key (needed for real proving to derive owner). */
  secretKey?: `0x${string}`;
}

/** Inputs for borrow proof generation. */
export interface BorrowProofInput {
  /** Private inputs */
  secretKey: `0x${string}`;
  note: {
    owner: `0x${string}`;
    asset: `0x${string}`;
    amount: bigint;
    debt: bigint;
    debtAsset: `0x${string}`;
    protocol: number;
    nonce: bigint;
  };
  newNonce: bigint;
  actionNonce: bigint;
  merklePath: MerklePath;
  leafIndex: number;
  /** Public inputs */
  borrowAmount: bigint;
  recipient: `0x${string}`;
  priceCollateral: bigint;
  priceDebt: bigint;
  liquidationThreshold: bigint;
  relayerFee: bigint;
  maxRelayerFee: bigint;
}

/** Inputs for repay proof generation. */
export interface RepayProofInput {
  secretKey: `0x${string}`;
  note: {
    owner: `0x${string}`;
    asset: `0x${string}`;
    amount: bigint;
    debt: bigint;
    debtAsset: `0x${string}`;
    protocol: number;
    nonce: bigint;
  };
  newNonce: bigint;
  actionNonce: bigint;
  merklePath: MerklePath;
  leafIndex: number;
  repayAmount: bigint;
  relayerFee: bigint;
  maxRelayerFee: bigint;
}

/** Inputs for withdraw proof generation. */
export interface WithdrawProofInput {
  secretKey: `0x${string}`;
  note: {
    owner: `0x${string}`;
    asset: `0x${string}`;
    amount: bigint;
    debt: bigint;
    debtAsset: `0x${string}`;
    protocol: number;
    nonce: bigint;
  };
  newNonce: bigint;
  actionNonce: bigint;
  merklePath: MerklePath;
  leafIndex: number;
  withdrawAmount: bigint;
  recipient: `0x${string}`;
  priceCollateral: bigint;
  priceDebt: bigint;
  liquidationThreshold: bigint;
  relayerFee: bigint;
  maxRelayerFee: bigint;
  isFullWithdrawal: boolean;
}

/** Inputs for liquidation proof generation. */
export interface LiquidateProofInput {
  secretKey: `0x${string}`;
  note: {
    owner: `0x${string}`;
    asset: `0x${string}`;
    amount: bigint;
    debt: bigint;
    debtAsset: `0x${string}`;
    protocol: number;
    nonce: bigint;
  };
  newNonce: bigint;
  actionNonce: bigint;
  merklePath: MerklePath;
  leafIndex: number;
  liquidationAmount: bigint;
  debtToCover: bigint;
  liquidatorAddress: `0x${string}`;
  priceCollateral: bigint;
  priceDebt: bigint;
  liquidationThreshold: bigint;
  bonus: bigint;
  closeFactor: bigint;
}

/** Progress update during proof generation. */
export interface ProofProgress {
  /** Current stage of proof generation. */
  stage: 'preparing' | 'loading' | 'witness' | 'proving' | 'done';
  /** Progress percentage (0-100). */
  percent: number;
  /** Circuit ID being proved (if known). */
  circuitId?: number;
  /** Estimated remaining time in milliseconds. */
  estimatedTimeMs?: number;
  /** Human-readable detail about current operation. */
  detail?: string;
}

/** Callback for proof generation progress updates. */
export type ProgressCallback = (progress: ProofProgress) => void;

/** Metadata about a circuit. */
export interface CircuitInfo {
  /** Circuit identifier. */
  id: number;
  /** Human-readable name. */
  name: string;
  /** Number of public inputs. */
  publicInputCount: number;
  /** Estimated proving time in milliseconds. */
  estimatedProvingTimeMs: number;
  /** Estimated gate count (constraint count) for the compiled circuit. */
  estimatedGateCount?: number;
}
