/** Configuration for the PrivacyClient SDK. */
export interface PrivacyClientConfig {
  /** RPC URL for the Monad node. */
  rpcUrl: string;
  /** Chain ID (default: Monad). */
  chainId?: number;
  /** PrivacyVault contract address. */
  vaultAddress: `0x${string}`;
  /** PositionManager contract address. */
  positionManagerAddress: `0x${string}`;
  /** Relayer contract address. */
  relayerContractAddress?: `0x${string}`;
  /** Relayer HTTP API URL. */
  relayerUrl?: string;
  /** Indexer GraphQL endpoint URL. */
  indexerUrl?: string;
  /** Storage adapter for persisting notes. */
  storage?: StorageAdapter;
  /** Liquidation public key for encrypting position metadata (hex, 33 bytes compressed secp256k1). */
  liquidationPublicKey?: `0x${string}`;
  /** If true, deposit amounts are validated against the denomination set before proof generation.
   *  Defaults to false to preserve backward compatibility. */
  validateDenominations?: boolean;
  /** 32-byte seed for view key derivation. Enables voluntary compliance disclosure. */
  viewKeySeed?: Uint8Array;
  /** ViewKeyRegistry contract address (for on-chain key registration). */
  viewKeyRegistryAddress?: `0x${string}`;
  /** Encrypted data storage mode: 'onchain' (default) stores full blob in calldata,
   *  'offchain' stores only keccak256 hash on-chain and submits blob to indexer. */
  encryptedDataMode?: 'onchain' | 'offchain';
  /** If true, proof generation runs in a Web Worker to avoid blocking the UI. */
  useWorker?: boolean;
  /** URL for the proof worker script. Defaults to the bundled worker entry point. */
  proofWorkerUrl?: string | URL;
  /** Maximum number of concurrent proof generation workers (default: 1). */
  maxProofConcurrency?: number;
  /** Proving mode: 'mock' returns zero-byte stubs (default), 'real' uses Noir WASM. */
  proofMode?: 'mock' | 'real';
  /** Base URL for circuit artifact JSON files (used in 'real' mode). Defaults to '/circuits'. */
  circuitArtifactBaseUrl?: string;
}

/** Configuration for the relayer client. */
export interface RelayerConfig {
  /** Base URL of the relayer HTTP API. */
  baseUrl: string;
  /** Request timeout in milliseconds (default: 30000). */
  timeout?: number;
  /** Maximum number of retry attempts (default: 3). */
  maxRetries?: number;
  /** Base delay for exponential backoff in ms (default: 1000). */
  retryBaseDelay?: number;
}

/** Abstraction for note storage (memory, localStorage, etc.). */
export interface StorageAdapter {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}
