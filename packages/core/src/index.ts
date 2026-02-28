// Types
export type {
  Note,
  NoteBackup,
  CreateNoteParams,
  DepositParams,
  BorrowParams,
  RepayParams,
  WithdrawParams,
  LiquidateParams,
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
  ProofProgress,
  ProgressCallback,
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
  InvalidDenominationError,
  ValidationError,
  TimeoutError,
} from './errors.js';

// Crypto
export {
  poseidonHash,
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

export type {
  HealthFactorResult,
  PositionMetadata,
  ViewKeyPair,
  ViewKeySet,
  ScopedViewKeyParams,
  ViewKeyEncryptedNote,
  AuditReportEntry,
  ViewKeyBundle,
} from './crypto/index.js';
export {
  ViewKeyType,
  deriveViewKeySet,
  deriveScopedViewKey,
  deriveMasterKey,
  deriveEd25519KeyPair,
  computeScopeHash,
  encryptNoteData,
  decryptNoteData,
  exportViewKeyBundle,
  importViewKeyBundle,
  generateViewKeySeed,
} from './crypto/index.js';

// Denominations
export {
  AssetClass,
  ETH_DENOMINATIONS,
  STABLECOIN_DENOMINATIONS,
  ERC20_DENOMINATIONS,
  DENOMINATION_SETS,
  isValidDenomination,
  closestDenomination,
  decomposeDenominations,
} from './denominations.js';

// Storage
export { MemoryStorageAdapter, LocalStorageAdapter } from './storage.js';

// NoteManager
export { NoteManager } from './note-manager.js';
