// Types
export type {
  Note,
  NoteBackup,
  CreateNoteParams,
  DepositParams,
  BorrowParams,
  RepayParams,
  WithdrawParams,
  OperationResult,
  PrivacyClientConfig,
  RelayerConfig,
  StorageAdapter,
  ProofResult,
  MerklePath,
  DepositProofInput,
  BorrowProofInput,
  RepayProofInput,
  WithdrawProofInput,
  LiquidateProofInput,
  CircuitInfo,
  RelayRequest,
  RelayResponse,
  TxStatus,
  FeeEstimate,
} from './types/index.js';

export { NoteStatus, OperationType, Protocol } from './types/index.js';

// Constants
export {
  TREE_DEPTH,
  MAX_LEAVES,
  ROOTS_HISTORY_SIZE,
  SCALE_FACTOR,
  BPS,
  ACTION_BORROW,
  ACTION_REPAY,
  ACTION_WITHDRAW,
  ACTION_LIQUIDATE,
  CIRCUIT_IDS,
  NUM_CIRCUITS,
  PI_COUNTS,
  CIRCUIT_NAMES,
  OP_TYPES,
  ZERO_HASH,
} from './constants.js';

// Errors
export {
  PrivacySDKError,
  ProofError,
  NoteNotFoundError,
  NoteAlreadySpentError,
  InsufficientCollateralError,
  UnhealthyPositionError,
  RelayerError,
  MerkleTreeError,
  ContractError,
  ConfigError,
  StorageError,
  CryptoError,
  ValidationError,
  TimeoutError,
} from './errors.js';

// Crypto
export {
  pedersenHash,
  hashLeftRight,
  keccak256Raw,
  hexToBytes,
  bytesToHex,
  computeCommitment,
  computeOwner,
  computeNullifier,
  bigintToBytes32,
  addressToBytes32,
  numberToBytes32,
  computeHealthFactor,
  isHealthy,
  ECIESEncryptor,
} from './crypto/index.js';

export type { HealthFactorResult, PositionMetadata } from './crypto/index.js';

// Storage
export { MemoryStorageAdapter, LocalStorageAdapter } from './storage.js';

// NoteManager
export { NoteManager } from './note-manager.js';
