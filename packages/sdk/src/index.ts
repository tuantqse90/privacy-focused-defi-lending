// Re-export everything from internal packages for convenience
export * from '@privacy-defi/core';
export { ProofGenerator, WorkerProofGenerator, CIRCUIT_METADATA, getCircuitInfo, bigintToHex, hexToBigint, formatPublicInputs, serializeProofInput, deserializeProofInput } from '@privacy-defi/circuits';
export type { WorkerProofGeneratorOptions } from '@privacy-defi/circuits';
export { RelayerClient, withRetry } from '@privacy-defi/relayer-client';

// SDK-specific exports
export { PrivacyClient } from './privacy-client.js';
export { MerkleTreeClient } from './merkle-tree-client.js';
export type { MerkleTreeInfo, NoteEvent } from './merkle-tree-client.js';
export { VaultClient, PositionManagerClient } from './contracts/index.js';
export { PRIVACY_VAULT_ABI, PRIVACY_VAULT_DEPOSIT_WITH_ENCRYPTED_ABI, POSITION_MANAGER_ABI, RELAYER_ABI, ERC20_ABI } from './contracts/index.js';
export { SubgraphClient } from './subgraph-client.js';
export type { ProtocolEvent as SubgraphProtocolEvent, ProtocolStats as SubgraphProtocolStats, MerkleLeafEntry, NullifierEntry, EncryptedNoteEntry, SubgraphClientOptions } from './subgraph-client.js';
export { monad, monadMainnet } from './chains.js';
