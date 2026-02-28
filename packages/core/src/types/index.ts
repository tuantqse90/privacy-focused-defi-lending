export type { Note, NoteBackup, CreateNoteParams } from './note.js';
export { NoteStatus } from './note.js';
export type {
  DepositParams,
  BorrowParams,
  RepayParams,
  WithdrawParams,
  LiquidateParams,
  OperationResult,
} from './operations.js';
export type {
  PrivacyClientConfig,
  RelayerConfig,
  StorageAdapter,
} from './config.js';
export type {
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
} from './proof.js';
export type {
  RelayRequest,
  RelayResponse,
  TxStatus,
  FeeEstimate,
} from './relayer.js';
export { OperationType, Protocol } from './relayer.js';
