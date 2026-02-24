/** Base error for all Privacy SDK errors. */
export class PrivacySDKError extends Error {
  public readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'PrivacySDKError';
    this.code = code;
  }
}

/** Proof generation or verification failed. */
export class ProofError extends PrivacySDKError {
  constructor(message: string) {
    super(message, 'PROOF_ERROR');
    this.name = 'ProofError';
  }
}

/** Note not found or invalid state. */
export class NoteNotFoundError extends PrivacySDKError {
  constructor(commitment: string) {
    super(`Note not found: ${commitment}`, 'NOTE_NOT_FOUND');
    this.name = 'NoteNotFoundError';
  }
}

/** Note has already been spent (nullified). */
export class NoteAlreadySpentError extends PrivacySDKError {
  constructor(commitment: string) {
    super(`Note already spent: ${commitment}`, 'NOTE_ALREADY_SPENT');
    this.name = 'NoteAlreadySpentError';
  }
}

/** Insufficient collateral for the requested operation. */
export class InsufficientCollateralError extends PrivacySDKError {
  constructor(message: string) {
    super(message, 'INSUFFICIENT_COLLATERAL');
    this.name = 'InsufficientCollateralError';
  }
}

/** Health factor would drop below safe threshold. */
export class UnhealthyPositionError extends PrivacySDKError {
  constructor(healthFactor: string) {
    super(`Position would be unhealthy: HF=${healthFactor}`, 'UNHEALTHY_POSITION');
    this.name = 'UnhealthyPositionError';
  }
}

/** Relayer communication error. */
export class RelayerError extends PrivacySDKError {
  public readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message, 'RELAYER_ERROR');
    this.name = 'RelayerError';
    this.statusCode = statusCode;
  }
}

/** Merkle tree or indexer error. */
export class MerkleTreeError extends PrivacySDKError {
  constructor(message: string) {
    super(message, 'MERKLE_TREE_ERROR');
    this.name = 'MerkleTreeError';
  }
}

/** Contract interaction error. */
export class ContractError extends PrivacySDKError {
  constructor(message: string) {
    super(message, 'CONTRACT_ERROR');
    this.name = 'ContractError';
  }
}

/** Invalid configuration error. */
export class ConfigError extends PrivacySDKError {
  constructor(message: string) {
    super(message, 'CONFIG_ERROR');
    this.name = 'ConfigError';
  }
}

/** Storage read/write error. */
export class StorageError extends PrivacySDKError {
  constructor(message: string) {
    super(message, 'STORAGE_ERROR');
    this.name = 'StorageError';
  }
}

/** Encryption or decryption error. */
export class CryptoError extends PrivacySDKError {
  constructor(message: string) {
    super(message, 'CRYPTO_ERROR');
    this.name = 'CryptoError';
  }
}

/** Deposit amount is not an allowed denomination for the asset class. */
export class InvalidDenominationError extends PrivacySDKError {
  public readonly amount: bigint;
  public readonly allowedDenominations: readonly bigint[];

  constructor(amount: bigint, allowedDenominations: readonly bigint[]) {
    const denomStrs = allowedDenominations.map((d) => d.toString()).join(', ');
    super(
      `Invalid denomination: ${amount.toString()}. Allowed: [${denomStrs}]`,
      'INVALID_DENOMINATION',
    );
    this.name = 'InvalidDenominationError';
    this.amount = amount;
    this.allowedDenominations = allowedDenominations;
  }
}

/** Invalid input parameters. */
export class ValidationError extends PrivacySDKError {
  constructor(message: string) {
    super(message, 'VALIDATION_ERROR');
    this.name = 'ValidationError';
  }
}

/** Timeout waiting for transaction confirmation. */
export class TimeoutError extends PrivacySDKError {
  constructor(message: string) {
    super(message, 'TIMEOUT_ERROR');
    this.name = 'TimeoutError';
  }
}
