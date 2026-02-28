# ZK Privacy Middleware SDK Documentation

## Client Library for Monad DeFi Lending Privacy Layer

**Version:** 0.1.0
**Last Updated:** 2026-02-23
**Status:** Draft
**Target Runtime:** Browser (WASM) and Node.js (v18+)

---

## Table of Contents

1. [Overview & Quick Start](#1-overview--quick-start)
2. [SDK Architecture](#2-sdk-architecture)
3. [Core Classes & Interfaces](#3-core-classes--interfaces)
4. [Type Definitions](#4-type-definitions)
5. [Usage Examples (Cookbook)](#5-usage-examples-cookbook)
6. [Advanced Topics](#6-advanced-topics)
7. [Error Handling](#7-error-handling)
8. [Migration & Versioning](#8-migration--versioning)
9. [API Reference Summary](#9-api-reference-summary)
10. [SubgraphClient](#10-subgraphclient)
11. [Liquidation](#11-liquidation)
12. [React Hooks](#12-react-hooks)

---

## 1. Overview & Quick Start

### 1.1 What the SDK Does

The `@privacy-defi/sdk` is a TypeScript client library that allows frontend developers and protocol integrators to interact with the ZK Privacy Middleware Layer on Monad. It abstracts the full lifecycle of private lending operations:

- **Proof generation**: Compiles and runs Noir ZK circuits client-side via WASM to produce Ultraplonk proofs.
- **Note management**: Creates, encrypts, backs up, and restores private note state locally.
- **Relayer communication**: Submits proofs to the gasless Relayer service for on-chain execution, or enables direct on-chain self-relay.
- **On-chain interaction**: Reads Merkle tree state, oracle prices, and contract data from Monad.

Users deposit tokens into the shared `PrivacyVault`, receive a ZK-committed private note, and then perform borrow, repay, and withdraw operations entirely through zero-knowledge proofs --- without ever revealing their identity or position details on-chain.

### 1.2 Installation

```bash
# npm
npm install @privacy-defi/sdk

# yarn
yarn add @privacy-defi/sdk

# pnpm
pnpm add @privacy-defi/sdk
```

The SDK is distributed as a single meta-package. If you need fine-grained control over bundle size, install the sub-packages individually:

```bash
npm install @privacy-defi/core @privacy-defi/circuits @privacy-defi/relayer-client
```

Peer dependencies (install alongside the SDK):

```bash
npm install viem@^2.0.0
```

### 1.3 Quick Start (30 Seconds)

```typescript
import { PrivacyClient } from '@privacy-defi/sdk';
import { createWalletClient, http } from 'viem';
import { monad } from '@privacy-defi/sdk/chains';

// 1. Initialize the client
const client = new PrivacyClient({
  chainId: 10143,                // Monad chain ID
  rpcUrl: 'https://rpc.monad.xyz',
  relayerUrl: 'https://relayer.privacy-defi.example.com/v1',
  indexerUrl: 'https://indexer.privacy-defi.example.com/graphql',
  contracts: {
    privacyVault: '0x...vault',
    positionManager: '0x...pm',
    zkVerifier: '0x...verifier',
  },
});

// 2. Connect a wallet (for deposits / self-relay)
const signer = createWalletClient({
  chain: monad,
  transport: http('https://rpc.monad.xyz'),
  account: '0x...yourAddress',
});
await client.connect(signer);

// 3. Deposit 10 ETH into Morpho as private collateral
const deposit = await client.deposit({
  asset: '0x...WETH',
  amount: 10n * 10n ** 18n,       // 10 ETH in wei
  protocol: 'morpho',
});
console.log('Note created:', deposit.note.commitment);

// 4. Borrow 5,000 USDC against the private collateral
const borrow = await client.borrow({
  note: deposit.note,
  borrowAsset: '0x...USDC',
  borrowAmount: 5000n * 10n ** 6n, // 5,000 USDC
  recipient: '0x...freshWallet',    // Unlinkable recipient
});
console.log('Borrow tx:', borrow.txHash);

// 5. Full withdrawal after repaying debt
const withdraw = await client.withdraw({
  note: borrow.updatedNote,
  withdrawAmount: 'max',
  recipient: '0x...anotherWallet',
});
console.log('Withdrawal tx:', withdraw.txHash);
```

### 1.4 Browser vs Node.js Support

| Environment | Status | Notes |
|---|---|---|
| Modern browsers (Chrome 90+, Firefox 90+, Safari 15+) | Fully supported | Proof generation via WASM; local storage for notes |
| Node.js 18+ | Fully supported | Uses native WASM runtime; file-system note storage |
| React Native | Experimental | Requires a WASM polyfill (e.g., `react-native-wasm`) |
| Deno | Not tested | Should work with `--allow-ffi` flag |

### 1.5 Bundle Size Considerations

The SDK includes a WASM binary for Noir proof generation (via Barretenberg). This has a significant impact on bundle size:

| Package | Size (gzipped) | Notes |
|---|---|---|
| `@privacy-defi/core` | ~15 KB | Pure TypeScript -- note management, types |
| `@privacy-defi/relayer-client` | ~8 KB | HTTP client for relayer communication |
| `@privacy-defi/circuits` | ~4.2 MB | WASM binary for Noir/Barretenberg proof generation |
| `@privacy-defi/sdk` (full) | ~4.3 MB | All-in-one package |

**Recommendations for production builds:**

- Use dynamic `import()` for `@privacy-defi/circuits` so the WASM binary is loaded on demand, not at page load.
- Call `proofGenerator.preloadCircuits()` as early as possible (e.g., after login) to warm the WASM runtime before the user initiates an operation.
- Consider hosting the WASM binary on a CDN and using the `wasmUrl` config option to load it from there.

```typescript
// Lazy-load the circuits package to reduce initial bundle size
const client = new PrivacyClient({
  // ...config
  circuitLoader: () => import('@privacy-defi/circuits'),
});
```

---

## 2. SDK Architecture

### 2.1 Package Structure

```
@privacy-defi/sdk              # Meta-package (re-exports all sub-packages)
  |
  +-- @privacy-defi/core        # Note management, types, crypto utilities
  |     +-- NoteManager         # Create, encrypt, decrypt, backup/restore notes
  |     +-- types/              # All TypeScript interfaces and types
  |     +-- crypto/             # Pedersen hash, key derivation, field arithmetic
  |
  +-- @privacy-defi/circuits    # ZK proof generation (Noir WASM)
  |     +-- ProofGenerator      # Generate and verify ZK proofs client-side
  |     +-- wasm/               # Compiled Noir circuits (deposit, borrow, repay, withdraw)
  |     +-- artifacts/          # Circuit JSON artifacts
  |
  +-- @privacy-defi/relayer-client  # HTTP client for the Relayer service
  |     +-- RelayerClient       # Submit proofs, check status, estimate fees
  |
  +-- MerkleTreeClient          # Reads Merkle tree state from Indexer + on-chain
  +-- PrivacyClient             # Main entry point -- orchestrates all sub-modules
```

### 2.2 Dependency Diagram

```
                    +---------------------+
                    |   PrivacyClient     |   <-- Main entry point
                    | (orchestrator)      |
                    +-----+------+--------+
                          |      |        |
             +------------+      |        +----------------+
             |                   |                         |
    +--------v--------+  +------v--------+   +------------v-----------+
    |   NoteManager   |  | ProofGenerator|   |   RelayerClient        |
    | (note CRUD,     |  | (Noir WASM,   |   |   (HTTP to relayer,    |
    |  encryption,    |  |  proof gen)   |   |    fee estimation)     |
    |  backup)        |  +------+--------+   +------------------------+
    +-----------------+         |
                                |
                       +--------v--------+
                       | MerkleTreeClient|
                       | (Indexer GraphQL,|
                       |  on-chain reads) |
                       +-----------------+
                                |
                       +--------v--------+
                       |   viem          |
                       | (Monad RPC,     |
                       |  contract calls)|
                       +-----------------+
```

### 2.3 How Proof Generation Works Client-Side

1. **Circuit compilation**: Noir circuits (`deposit.nr`, `borrow.nr`, `repay.nr`, `withdraw.nr`) are pre-compiled to JSON artifacts at build time using `nargo compile`.
2. **WASM backend**: The `@noir-lang/backend_barretenberg` package provides a WASM build of the Barretenberg proving library. This runs entirely in the user's browser or Node.js process.
3. **Proof generation flow**:
   - The SDK loads the compiled circuit artifact (JSON).
   - It initializes the `BarretenbergBackend` with the circuit.
   - Private inputs (secret key, note contents, Merkle path) and public inputs (Merkle root, nullifier, oracle prices) are fed into the prover.
   - The prover generates an Ultraplonk proof (~2-6 seconds depending on circuit complexity).
   - The proof and public inputs are returned as byte arrays ready for on-chain submission.

4. **No trusted setup**: Ultraplonk uses a universal Structured Reference String (SRS) from the Aztec Ignition ceremony. No per-circuit ceremony is needed.

### 2.4 How Note State Is Managed Locally

Notes are the user's private position records. They exist only on the client side -- the blockchain stores only opaque commitments (hashes). The `NoteManager` handles:

- **Creation**: Generates a random nonce, computes the Pedersen commitment, and stores the full note locally.
- **Encryption**: Notes are encrypted with a user-supplied password (AES-256-GCM) before persisting to `localStorage` (browser) or a JSON file (Node.js).
- **Synchronization**: On each `syncNotes()` call, the SDK checks on-chain nullifier state to mark spent notes as consumed.
- **Backup/Restore**: Notes can be exported as an encrypted blob or derived from a BIP-39 mnemonic for deterministic recovery.

**Storage locations:**

| Environment | Default Storage | Override |
|---|---|---|
| Browser | `window.localStorage` under key `privacy-defi-notes` | Pass custom `storage` adapter in config |
| Node.js | `~/.privacy-defi/notes.enc` | Pass custom `storagePath` in config |

### 2.5 Transport Layer

The SDK supports two transport modes for submitting proofs on-chain:

| Mode | How It Works | Privacy | Gas |
|---|---|---|---|
| **Relayer** (default) | Proof is sent to the Relayer HTTP service, which submits the transaction on-chain. Fee is deducted from the user's note. | Strong -- user's wallet never touches the chain for post-deposit operations | Paid by relayer; user pays fee in deposited tokens |
| **Self-relay** | User submits the transaction directly from a funded wallet (e.g., a fresh address funded via bridge or CEX). | Moderate -- the submitting wallet is visible on-chain, but is not linked to the deposit or note | Paid by user's wallet directly |

```typescript
// Using relayer (default)
const result = await client.borrow({ ...params });

// Using self-relay
const result = await client.borrow({
  ...params,
  transport: 'self-relay', // Override transport for this call
});
```

---

## 3. Core Classes & Interfaces

### 3.1 PrivacyClient

The `PrivacyClient` is the main entry point for all SDK operations. It orchestrates note management, proof generation, relayer communication, and on-chain interaction into a unified API.

#### Constructor

```typescript
/**
 * Creates a new PrivacyClient instance.
 *
 * @param config - Client configuration including chain, RPC, relayer, and contract addresses.
 *
 * @example
 * ```typescript
 * const client = new PrivacyClient({
 *   chainId: 10143,
 *   rpcUrl: 'https://rpc.monad.xyz',
 *   relayerUrl: 'https://relayer.privacy-defi.example.com/v1',
 *   indexerUrl: 'https://indexer.privacy-defi.example.com/graphql',
 *   contracts: {
 *     privacyVault: '0x1234...abcd',
 *     positionManager: '0x5678...ef01',
 *     zkVerifier: '0x9abc...def0',
 *   },
 * });
 * ```
 */
constructor(config: PrivacyClientConfig)
```

#### connect

```typescript
/**
 * Connects a wallet signer to the client. Required for deposit and self-relay operations.
 * The signer is used to sign token approval transactions and (in self-relay mode) to
 * submit proofs directly on-chain.
 *
 * @param signer - A viem WalletClient instance with an account attached.
 * @returns A promise that resolves when the connection is established.
 * @throws {PrivacySDKError} If the signer's chain ID does not match the configured chain.
 *
 * @example
 * ```typescript
 * import { createWalletClient, custom } from 'viem';
 * import { monad } from '@privacy-defi/sdk/chains';
 *
 * // Browser wallet (e.g., MetaMask)
 * const signer = createWalletClient({
 *   chain: monad,
 *   transport: custom(window.ethereum),
 * });
 *
 * await client.connect(signer);
 * ```
 */
connect(signer: WalletClient): Promise<void>
```

#### deposit

```typescript
/**
 * Deposits tokens into the PrivacyVault, creating a new private note with collateral
 * supplied to the specified lending protocol. This is the entry point into the privacy system.
 *
 * The deposit operation is partially public: the depositor's address and amount are visible
 * on-chain (the token transfer is observable). Privacy begins after deposit.
 *
 * Steps performed internally:
 * 1. Approves the PrivacyVault to spend the specified token amount.
 * 2. Generates a random nonce and computes the note commitment.
 * 3. Generates a ZK deposit proof (proves the commitment is well-formed).
 * 4. Submits the deposit transaction on-chain (from the connected signer).
 * 5. Stores the new note locally in the NoteManager.
 *
 * @param params - Deposit parameters including asset, amount, and target protocol.
 * @returns A promise resolving to the deposit result including the created note and tx hash.
 * @throws {InsufficientBalanceError} If the connected wallet lacks sufficient token balance.
 * @throws {InvalidDenominationError} If the amount is not in the allowed denomination set.
 * @throws {ProofGenerationError} If the ZK proof fails to generate.
 * @throws {TransactionError} If the on-chain transaction reverts.
 *
 * @example
 * ```typescript
 * const result = await client.deposit({
 *   asset: '0x...WETH',
 *   amount: 10n * 10n ** 18n,  // 10 WETH
 *   protocol: 'morpho',
 * });
 *
 * console.log('Created note:', result.note.commitment);
 * console.log('Merkle index:', result.merkleIndex);
 * console.log('Tx hash:', result.txHash);
 *
 * // PRIVACY TIP: Wait a random time (15-60 minutes) before performing
 * // further operations to increase your anonymity set.
 * ```
 */
deposit(params: DepositParams): Promise<DepositResult>
```

#### borrow

```typescript
/**
 * Borrows tokens against an existing private note's collateral. The borrowed tokens
 * are sent to a specified recipient address (which should be an unlinkable fresh wallet).
 *
 * A ZK proof is generated that proves:
 * - Ownership of the note in the Merkle tree
 * - The position's health factor remains >= 1.0 after borrowing
 * - The nullifier is correctly derived (prevents double-spend)
 * - The new note commitment correctly reflects the updated debt
 *
 * By default, the proof is submitted via the Relayer (gasless). Set
 * `transport: 'self-relay'` to submit directly from a funded wallet.
 *
 * @param params - Borrow parameters including the note, borrow asset/amount, and recipient.
 * @returns A promise resolving to the borrow result including the updated note and tx hash.
 * @throws {NoteNotFoundError} If the specified note is not in local storage.
 * @throws {HealthFactorError} If the borrow would reduce the health factor below 1.0.
 * @throws {ProofGenerationError} If the ZK proof fails to generate.
 * @throws {RelayerError} If the Relayer rejects or fails to submit the transaction.
 *
 * @example
 * ```typescript
 * // Borrow via relayer (gasless, default)
 * const result = await client.borrow({
 *   note: myNote,
 *   borrowAsset: '0x...USDC',
 *   borrowAmount: 5000n * 10n ** 6n,
 *   recipient: '0x...freshWallet',
 * });
 *
 * console.log('Borrow tx:', result.txHash);
 * console.log('Updated note:', result.updatedNote.commitment);
 * console.log('New health factor:', result.healthFactor);
 * ```
 */
borrow(params: BorrowParams): Promise<BorrowResult>
```

#### repay

```typescript
/**
 * Repays outstanding debt on a private note. The repayment tokens can come from
 * any wallet (not necessarily the original depositor), further enhancing privacy.
 *
 * A ZK proof is generated that proves:
 * - Ownership of the note
 * - The new note's debt equals old debt minus the repay amount
 * - The repay amount does not exceed the outstanding debt
 *
 * @param params - Repay parameters including the note, repay amount, and optionally a
 *                 different repay wallet.
 * @returns A promise resolving to the repay result including the updated note and tx hash.
 * @throws {NoteNotFoundError} If the specified note is not in local storage.
 * @throws {ExcessRepaymentError} If the repay amount exceeds the outstanding debt.
 * @throws {ProofGenerationError} If the ZK proof fails to generate.
 *
 * @example
 * ```typescript
 * // Partial repayment of 2,000 USDC
 * const result = await client.repay({
 *   note: myNote,
 *   repayAsset: '0x...USDC',
 *   repayAmount: 2000n * 10n ** 6n,
 * });
 *
 * console.log('Remaining debt:', result.updatedNote.debt);
 * console.log('Tx hash:', result.txHash);
 * ```
 */
repay(params: RepayParams): Promise<RepayResult>
```

#### withdraw

```typescript
/**
 * Withdraws collateral from the private note. Supports both full and partial withdrawals.
 *
 * **Full withdrawal** (`withdrawAmount: 'max'` or equal to note amount):
 * - Requires that the note has zero debt.
 * - The note is nullified and no new note is created.
 * - All collateral (minus relayer fee) is sent to the recipient.
 *
 * **Partial withdrawal** (amount less than note total):
 * - A new note with reduced collateral is created.
 * - The health factor must remain >= 1.0 after withdrawal.
 *
 * @param params - Withdrawal parameters including note, amount, and recipient.
 * @returns A promise resolving to the withdrawal result.
 * @throws {NoteNotFoundError} If the note is not found locally.
 * @throws {DebtOutstandingError} If attempting full withdrawal with nonzero debt.
 * @throws {HealthFactorError} If partial withdrawal would reduce HF below 1.0.
 * @throws {ProofGenerationError} If the ZK proof fails to generate.
 *
 * @example
 * ```typescript
 * // Full withdrawal (debt must be zero)
 * const result = await client.withdraw({
 *   note: myNote,
 *   withdrawAmount: 'max',
 *   recipient: '0x...destination',
 * });
 *
 * console.log('Withdrawn amount:', result.withdrawnAmount);
 * console.log('Tx hash:', result.txHash);
 * ```
 */
withdraw(params: WithdrawParams): Promise<WithdrawResult>
```

#### getNotes

```typescript
/**
 * Returns all notes stored locally in the NoteManager. This includes active notes
 * (unspent commitments) and spent notes (nullified). Use `note.status` to filter.
 *
 * @returns A promise resolving to an array of all local notes.
 *
 * @example
 * ```typescript
 * const notes = await client.getNotes();
 *
 * const activeNotes = notes.filter(n => n.status === 'active');
 * const spentNotes = notes.filter(n => n.status === 'spent');
 *
 * console.log(`Active: ${activeNotes.length}, Spent: ${spentNotes.length}`);
 * ```
 */
getNotes(): Promise<Note[]>
```

#### getNote

```typescript
/**
 * Retrieves a specific note by its commitment hash.
 *
 * @param commitment - The hex-encoded commitment hash of the note.
 * @returns The note if found, or null if no note exists with that commitment.
 *
 * @example
 * ```typescript
 * const note = await client.getNote('0xabc123...def456');
 * if (note) {
 *   console.log('Amount:', note.amount);
 *   console.log('Debt:', note.debt);
 *   console.log('Protocol:', note.protocol);
 * }
 * ```
 */
getNote(commitment: string): Promise<Note | null>
```

#### syncNotes

```typescript
/**
 * Synchronizes local note state with on-chain data. This checks which notes have been
 * nullified on-chain and updates their local status to 'spent'. Also fetches the latest
 * Merkle tree state from the Indexer.
 *
 * Call this periodically or before performing operations to ensure note state is current.
 *
 * @returns A promise that resolves when synchronization is complete.
 *
 * @example
 * ```typescript
 * // Sync before checking positions
 * await client.syncNotes();
 * const activeNotes = (await client.getNotes()).filter(n => n.status === 'active');
 * ```
 */
syncNotes(): Promise<void>
```

#### getAnonymitySetSize

```typescript
/**
 * Returns the current anonymity set size for a given protocol. The anonymity set is the
 * number of active (unspent) notes in the Merkle tree for that protocol. A larger set
 * means stronger privacy guarantees.
 *
 * A minimum of ~100 active notes is recommended before the system provides meaningful privacy.
 *
 * @param protocol - The protocol identifier ('morpho', 'curvance', or 'townsquare').
 * @returns The number of active notes for the protocol.
 *
 * @example
 * ```typescript
 * const anonSet = await client.getAnonymitySetSize('morpho');
 * if (anonSet < 100) {
 *   console.warn('Low anonymity set -- consider waiting for more deposits.');
 * }
 * ```
 */
getAnonymitySetSize(protocol: Protocol): Promise<number>
```

#### getHealthFactor

```typescript
/**
 * Computes the health factor for a given note at specified oracle prices. This is a
 * local computation (no on-chain call required).
 *
 * Health Factor = (collateralAmount * collateralPrice * liquidationThreshold)
 *                / (debtAmount * debtPrice)
 *
 * - HF >= 1.0: Position is healthy.
 * - HF < 1.0: Position is liquidatable.
 * - HF = Infinity: No debt (fully collateralized, no borrow).
 *
 * @param note - The note to evaluate.
 * @param oraclePrices - Current oracle prices for collateral and debt assets.
 * @returns The health factor as a floating-point number.
 *
 * @example
 * ```typescript
 * const hf = client.getHealthFactor(myNote, {
 *   collateralPriceUsd: 2500.0,  // ETH = $2,500
 *   debtPriceUsd: 1.0,           // USDC = $1.00
 *   liquidationThreshold: 0.825, // 82.5% LTV
 * });
 *
 * console.log('Health factor:', hf.toFixed(2));
 * if (hf < 1.2) {
 *   console.warn('Position is close to liquidation threshold.');
 * }
 * ```
 */
getHealthFactor(note: Note, oraclePrices: OraclePrices): number
```

#### estimateFee

```typescript
/**
 * Estimates the Relayer fee for a given operation type. Fetches current gas prices
 * from the Relayer and returns the estimated fee in wei and USD.
 *
 * @param operation - The operation type to estimate fees for.
 * @returns A promise resolving to the fee estimate.
 *
 * @example
 * ```typescript
 * const fee = await client.estimateFee('borrow');
 *
 * console.log('Estimated fee:', fee.feeWei, 'wei');
 * console.log('Estimated fee:', fee.feeUsd, 'USD');
 * console.log('Estimated gas:', fee.estimatedGas);
 * ```
 */
estimateFee(operation: OperationType): Promise<FeeEstimate>
```

---

### 3.2 NoteManager

The `NoteManager` handles all client-side note lifecycle operations: creation, encryption, backup, and recovery. Notes are the user's private position records and must be carefully protected.

#### createNote

```typescript
/**
 * Creates a new note with the specified parameters. Generates a random nonce and
 * computes the Pedersen commitment. The note is stored in local state.
 *
 * @param params - Note creation parameters.
 * @returns The created note with commitment and all fields populated.
 *
 * @example
 * ```typescript
 * import { NoteManager } from '@privacy-defi/core';
 *
 * const noteManager = new NoteManager();
 *
 * const note = noteManager.createNote({
 *   owner: ownerHash,
 *   asset: '0x...WETH',
 *   amount: 10n * 10n ** 18n,
 *   debt: 0n,
 *   debtAsset: '0x0000000000000000000000000000000000000000',
 *   protocol: 'morpho',
 * });
 *
 * console.log('Commitment:', note.commitment);
 * console.log('Nonce:', note.nonce);
 * ```
 */
createNote(params: CreateNoteParams): Note
```

#### encryptNotes

```typescript
/**
 * Encrypts all locally stored notes using AES-256-GCM with a user-supplied password.
 * Returns a hex-encoded encrypted blob suitable for safe storage (clipboard, file, cloud).
 *
 * @param password - The encryption password. Should be strong (16+ characters).
 * @returns A hex-encoded encrypted string containing all notes.
 *
 * @example
 * ```typescript
 * const encrypted = noteManager.encryptNotes('my-secure-password-2024');
 *
 * // Store in a safe location
 * localStorage.setItem('privacy-defi-backup', encrypted);
 * // Or copy to clipboard for manual backup
 * navigator.clipboard.writeText(encrypted);
 * ```
 */
encryptNotes(password: string): string
```

#### decryptNotes

```typescript
/**
 * Decrypts a previously encrypted notes blob and returns the note array.
 *
 * @param encrypted - The hex-encoded encrypted blob from `encryptNotes`.
 * @param password - The same password used during encryption.
 * @returns An array of decrypted notes.
 * @throws {DecryptionError} If the password is incorrect or the data is corrupted.
 *
 * @example
 * ```typescript
 * const encrypted = localStorage.getItem('privacy-defi-backup');
 * if (encrypted) {
 *   try {
 *     const notes = noteManager.decryptNotes(encrypted, 'my-secure-password-2024');
 *     console.log(`Restored ${notes.length} notes`);
 *   } catch (err) {
 *     console.error('Decryption failed -- wrong password?');
 *   }
 * }
 * ```
 */
decryptNotes(encrypted: string, password: string): Note[]
```

#### exportMnemonic

```typescript
/**
 * Exports a BIP-39 mnemonic phrase that deterministically derives all note secret keys.
 * This is the ultimate backup mechanism: with the mnemonic, all notes can be regenerated.
 *
 * WARNING: Anyone with this mnemonic can reconstruct your notes and steal your funds.
 * Store it offline in a secure location.
 *
 * @returns A 24-word BIP-39 mnemonic phrase.
 *
 * @example
 * ```typescript
 * const mnemonic = noteManager.exportMnemonic();
 * console.log('Write this down and store securely:');
 * console.log(mnemonic);
 * // Output: "abandon ability able about above absent absorb abstract ..."
 * ```
 */
exportMnemonic(): string
```

#### importFromMnemonic

```typescript
/**
 * Imports note secret keys from a BIP-39 mnemonic phrase and scans the on-chain
 * Merkle tree to find all notes belonging to the derived keys. This is the recovery
 * mechanism for when local note data is lost.
 *
 * The recovery process:
 * 1. Derives secret keys from the mnemonic (up to a configurable scan depth).
 * 2. Computes the corresponding owner hashes.
 * 3. Scans all commitments in the Merkle tree.
 * 4. Attempts to identify notes that match the derived owner hashes.
 *
 * NOTE: This process requires brute-force scanning and may take several minutes
 * for large Merkle trees.
 *
 * @param mnemonic - A 24-word BIP-39 mnemonic phrase.
 * @returns A promise that resolves when import and scanning are complete.
 * @throws {InvalidMnemonicError} If the mnemonic is not a valid BIP-39 phrase.
 *
 * @example
 * ```typescript
 * await noteManager.importFromMnemonic(
 *   'abandon ability able about above absent absorb abstract ...'
 * );
 *
 * const recovered = noteManager.getNotes();
 * console.log(`Recovered ${recovered.length} notes from mnemonic`);
 * ```
 */
importFromMnemonic(mnemonic: string): Promise<void>
```

#### deriveSecretKey

```typescript
/**
 * Derives a deterministic secret key from a mnemonic and index. Each note uses a
 * unique secret key derived at a sequential index.
 *
 * Derivation path: m/44'/privacy-defi'/0'/0/{index}
 *
 * @param mnemonic - A valid BIP-39 mnemonic phrase.
 * @param index - The derivation index (0, 1, 2, ...).
 * @returns The derived secret key as a bigint field element.
 *
 * @example
 * ```typescript
 * const sk0 = noteManager.deriveSecretKey(mnemonic, 0);
 * const sk1 = noteManager.deriveSecretKey(mnemonic, 1);
 *
 * // Each key is unique
 * console.log(sk0 !== sk1); // true
 * ```
 */
deriveSecretKey(mnemonic: string, index: number): bigint
```

#### backup

```typescript
/**
 * Creates a complete backup of all note state, including secret keys, note data,
 * and metadata. The backup is returned as a structured object (not encrypted --
 * use `encryptNotes` for encrypted storage).
 *
 * @returns A NoteBackup object containing all recoverable note data.
 *
 * @example
 * ```typescript
 * const backup = noteManager.backup();
 *
 * console.log('Backup version:', backup.version);
 * console.log('Notes count:', backup.notes.length);
 * console.log('Created at:', backup.timestamp);
 *
 * // Encrypt and store
 * const encrypted = JSON.stringify(backup);
 * // ... store encrypted somewhere safe
 * ```
 */
backup(): NoteBackup
```

#### restore

```typescript
/**
 * Restores note state from a NoteBackup object. Replaces all current local notes
 * with the backup data.
 *
 * WARNING: This overwrites any existing local notes. Call `backup()` first if you
 * want to preserve current state.
 *
 * @param backup - A NoteBackup object from a previous `backup()` call.
 * @throws {BackupVersionError} If the backup version is incompatible.
 *
 * @example
 * ```typescript
 * const backupData = JSON.parse(storedBackupString) as NoteBackup;
 * noteManager.restore(backupData);
 *
 * const notes = noteManager.getNotes();
 * console.log(`Restored ${notes.length} notes`);
 * ```
 */
restore(backup: NoteBackup): void
```

---

### 3.3 ProofGenerator

The `ProofGenerator` handles all ZK proof generation using Noir's WASM backend. Proofs are generated entirely client-side -- no private data leaves the user's device.

#### generateDepositProof

```typescript
/**
 * Generates a ZK proof for the deposit circuit. This proves that the commitment is
 * well-formed (i.e., the committed amount matches the deposit amount, debt is zero,
 * and the commitment is correctly computed from the note fields).
 *
 * Estimated proving time: ~2 seconds.
 *
 * @param input - The deposit proof inputs (private: owner, nonce; public: commitment,
 *                amount, asset, protocol).
 * @returns A promise resolving to the proof and public inputs.
 * @throws {ProofGenerationError} If proof generation fails.
 * @throws {CircuitNotLoadedError} If the deposit circuit WASM has not been loaded.
 *
 * @example
 * ```typescript
 * import { ProofGenerator } from '@privacy-defi/circuits';
 *
 * const prover = new ProofGenerator();
 * await prover.preloadCircuits(); // Load WASM -- do this early
 *
 * const result = await prover.generateDepositProof({
 *   // Private inputs
 *   owner: 0x123n,
 *   nonce: 0xabc123n,
 *
 *   // Public inputs
 *   commitment: 0xdef456n,
 *   amount: 10000000000000000000n,       // 10 ETH
 *   asset: 0x742d35Cc6634C0532925a3b844Bcn, // WETH address as field
 *   protocol: 0n,                         // Morpho
 * });
 *
 * console.log('Proof size:', result.proof.length, 'bytes');
 * console.log('Public inputs:', result.publicInputs);
 * ```
 */
generateDepositProof(input: DepositProofInput): Promise<ProofResult>
```

#### generateBorrowProof

```typescript
/**
 * Generates a ZK proof for the borrow circuit. This is the most complex proof,
 * verifying note ownership, Merkle membership, correct state transition, health
 * factor validity, and relayer fee bounds.
 *
 * Estimated proving time: ~5 seconds.
 *
 * @param input - The borrow proof inputs including note contents, Merkle path,
 *                oracle prices, and relayer parameters.
 * @returns A promise resolving to the proof and public inputs.
 * @throws {ProofGenerationError} If proof generation fails (e.g., health factor too low).
 *
 * @example
 * ```typescript
 * const result = await prover.generateBorrowProof({
 *   // Private inputs
 *   secretKey: mySecretKey,
 *   owner: ownerHash,
 *   asset: assetField,
 *   amount: 10000000000000000000n,
 *   debt: 0n,
 *   debtAsset: usdcField,
 *   protocol: 0n,
 *   nonce: oldNonce,
 *   merklePath: merklePathSiblings,
 *   merkleIndex: 42n,
 *   newNonce: newRandomNonce,
 *
 *   // Public inputs
 *   merkleRoot: currentRoot,
 *   borrowAmount: 5000000000n,        // 5,000 USDC
 *   recipient: recipientField,
 *   oraclePriceCollateral: 2500n * 10n ** 18n,
 *   oraclePriceDebt: 1n * 10n ** 18n,
 *   liquidationThreshold: 825n * 10n ** 15n,  // 0.825
 *   relayerAddress: relayerField,
 *   relayerFee: 100000000000000n,     // 0.0001 ETH
 *   maxRelayerFee: 500000000000000n,  // 0.0005 ETH
 * });
 * ```
 */
generateBorrowProof(input: BorrowProofInput): Promise<ProofResult>
```

#### generateRepayProof

```typescript
/**
 * Generates a ZK proof for the repay circuit. Proves note ownership, correct debt
 * reduction, and that the repay amount does not exceed outstanding debt.
 *
 * Estimated proving time: ~4 seconds.
 *
 * @param input - The repay proof inputs.
 * @returns A promise resolving to the proof and public inputs.
 *
 * @example
 * ```typescript
 * const result = await prover.generateRepayProof({
 *   // Private inputs (note contents + Merkle path)
 *   secretKey: mySecretKey,
 *   owner: ownerHash,
 *   asset: assetField,
 *   amount: 10000000000000000000n,
 *   debt: 5000000000n,               // Current debt: 5,000 USDC
 *   debtAsset: usdcField,
 *   protocol: 0n,
 *   nonce: oldNonce,
 *   merklePath: merklePathSiblings,
 *   merkleIndex: 42n,
 *   newNonce: newRandomNonce,
 *
 *   // Public inputs
 *   merkleRoot: currentRoot,
 *   repayAmount: 2000000000n,         // Repay 2,000 USDC
 *   relayerAddress: relayerField,
 *   relayerFee: 100000000000000n,
 *   maxRelayerFee: 500000000000000n,
 * });
 * ```
 */
generateRepayProof(input: RepayProofInput): Promise<ProofResult>
```

#### generateWithdrawProof

```typescript
/**
 * Generates a ZK proof for the withdraw circuit. Supports both full withdrawal
 * (debt must be zero) and partial withdrawal (health factor must remain valid).
 *
 * Estimated proving time: ~5 seconds.
 *
 * @param input - The withdrawal proof inputs.
 * @returns A promise resolving to the proof and public inputs.
 *
 * @example
 * ```typescript
 * // Full withdrawal (no debt)
 * const result = await prover.generateWithdrawProof({
 *   secretKey: mySecretKey,
 *   owner: ownerHash,
 *   asset: assetField,
 *   amount: 10000000000000000000n,
 *   debt: 0n,
 *   debtAsset: 0n,
 *   protocol: 0n,
 *   nonce: oldNonce,
 *   merklePath: merklePathSiblings,
 *   merkleIndex: 42n,
 *   newNonce: 0n,                     // Not used for full withdrawal
 *
 *   merkleRoot: currentRoot,
 *   withdrawAmount: 10000000000000000000n,  // Full amount
 *   recipient: recipientField,
 *   oraclePriceCollateral: 2500n * 10n ** 18n,
 *   oraclePriceDebt: 1n * 10n ** 18n,
 *   liquidationThreshold: 825n * 10n ** 15n,
 *   isFullWithdrawal: true,
 *   relayerAddress: relayerField,
 *   relayerFee: 100000000000000n,
 *   maxRelayerFee: 500000000000000n,
 * });
 * ```
 */
generateWithdrawProof(input: WithdrawProofInput): Promise<ProofResult>
```

#### verifyProofLocally

```typescript
/**
 * Verifies a ZK proof locally (client-side) without submitting to the chain.
 * Useful for debugging and pre-flight validation before sending to the Relayer.
 *
 * @param proof - The proof result from a generate* method.
 * @returns True if the proof is valid, false otherwise.
 *
 * @example
 * ```typescript
 * const proofResult = await prover.generateBorrowProof(input);
 * const isValid = await prover.verifyProofLocally(proofResult);
 *
 * if (!isValid) {
 *   console.error('Proof verification failed -- do not submit');
 * }
 * ```
 */
verifyProofLocally(proof: ProofResult): Promise<boolean>
```

#### getCircuitInfo

```typescript
/**
 * Returns metadata about a specific circuit: gate count, number of public/private
 * inputs, and estimated proving time.
 *
 * @param circuit - The circuit type to query.
 * @returns Circuit metadata.
 *
 * @example
 * ```typescript
 * const info = prover.getCircuitInfo('borrow');
 *
 * console.log('Gate count:', info.gateCount);       // ~50,000
 * console.log('Public inputs:', info.publicInputs);  // 11
 * console.log('Est. proving time:', info.estimatedProvingTimeMs, 'ms');
 * ```
 */
getCircuitInfo(circuit: CircuitType): CircuitInfo
```

#### preloadCircuits

```typescript
/**
 * Preloads all circuit WASM binaries into memory. Call this as early as possible
 * (e.g., after user login) to avoid the 1-2 second cold-start penalty when
 * generating the first proof.
 *
 * @returns A promise that resolves when all circuits are loaded and ready.
 *
 * @example
 * ```typescript
 * // Preload on app initialization
 * const prover = new ProofGenerator();
 * await prover.preloadCircuits();
 *
 * // Later, proof generation is faster (no cold start)
 * const result = await prover.generateDepositProof(input);
 * ```
 */
preloadCircuits(): Promise<void>
```

---

### 3.4 RelayerClient

The `RelayerClient` communicates with the off-chain Relayer service over HTTPS to submit ZK proofs for gasless on-chain execution.

#### Constructor

```typescript
/**
 * Creates a new RelayerClient.
 *
 * @param config - Relayer connection configuration.
 *
 * @example
 * ```typescript
 * import { RelayerClient } from '@privacy-defi/relayer-client';
 *
 * const relayer = new RelayerClient({
 *   url: 'https://relayer.privacy-defi.example.com/v1',
 *   timeout: 30000,  // 30 seconds
 *   retries: 3,
 * });
 * ```
 */
constructor(config: RelayerConfig)
```

#### relay

```typescript
/**
 * Submits a ZK proof to the Relayer for on-chain execution. The Relayer verifies
 * the proof locally, submits the transaction, pays gas, and collects the fee from
 * the user's note.
 *
 * @param request - The relay request containing proof, public inputs, and fee.
 * @returns A promise resolving to the relay response with transaction hash and status.
 * @throws {RelayerError} If the Relayer rejects the request (invalid proof, insufficient fee).
 * @throws {NetworkError} If the Relayer is unreachable.
 *
 * @example
 * ```typescript
 * const response = await relayer.relay({
 *   operationType: 'borrow',
 *   proof: '0x1234...abcd',
 *   publicInputs: ['0x...root', '0x...nullifier', '0x...newCommitment', ...],
 *   relayerFee: '1000000000000000',  // 0.001 ETH
 * });
 *
 * console.log('Tx hash:', response.txHash);
 * console.log('Status:', response.status);
 * ```
 */
relay(request: RelayRequest): Promise<RelayResponse>
```

#### getStatus

```typescript
/**
 * Checks the status of a previously submitted relay transaction.
 *
 * @param txHash - The transaction hash returned by `relay()`.
 * @returns The current transaction status.
 *
 * @example
 * ```typescript
 * const status = await relayer.getStatus('0xabcd...1234');
 *
 * switch (status.status) {
 *   case 'pending':
 *     console.log('Waiting for submission...');
 *     break;
 *   case 'submitted':
 *     console.log('Submitted, waiting for confirmation...');
 *     break;
 *   case 'confirmed':
 *     console.log('Confirmed at block:', status.blockNumber);
 *     break;
 *   case 'failed':
 *     console.log('Transaction failed:', status.error);
 *     break;
 * }
 * ```
 */
getStatus(txHash: string): Promise<TxStatus>
```

#### estimateFee

```typescript
/**
 * Fetches the current fee estimate from the Relayer for a given operation type.
 *
 * @param opType - The operation type ('borrow', 'repay', 'withdraw', 'liquidate').
 * @returns Fee estimate including gas cost, fee in wei, and fee in USD.
 *
 * @example
 * ```typescript
 * const fee = await relayer.estimateFee('borrow');
 *
 * console.log(`Estimated fee: ${fee.feeWei} wei (~$${fee.feeUsd})`);
 * console.log(`Gas estimate: ${fee.estimatedGas}`);
 * ```
 */
estimateFee(opType: OperationType): Promise<FeeEstimate>
```

#### getHealth

```typescript
/**
 * Checks the health of the Relayer service. Useful for displaying status indicators
 * in the UI or for failover logic.
 *
 * @returns Relayer health information including balance, pending txs, and uptime.
 *
 * @example
 * ```typescript
 * const health = await relayer.getHealth();
 *
 * if (health.status !== 'healthy') {
 *   console.warn('Relayer is degraded, consider self-relay');
 * }
 *
 * console.log('Relayer balance:', health.relayerBalance, 'MON');
 * console.log('Pending txs:', health.pendingTxs);
 * ```
 */
getHealth(): Promise<RelayerHealth>
```

#### setRelayerUrl

```typescript
/**
 * Updates the Relayer URL at runtime. Useful for switching between relayers or
 * failing over to a backup.
 *
 * @param url - The new Relayer base URL.
 *
 * @example
 * ```typescript
 * // Switch to backup relayer
 * relayer.setRelayerUrl('https://backup-relayer.privacy-defi.example.com/v1');
 * ```
 */
setRelayerUrl(url: string): void
```

---

### 3.5 MerkleTreeClient

The `MerkleTreeClient` reads Merkle tree state from the Indexer's GraphQL API and verifies it against on-chain data. This state is required for generating ZK proofs (Merkle membership paths).

#### getRoot

```typescript
/**
 * Fetches the current Merkle root from the Indexer.
 *
 * @returns The current Merkle root as a hex string.
 *
 * @example
 * ```typescript
 * import { MerkleTreeClient } from '@privacy-defi/sdk';
 *
 * const merkle = new MerkleTreeClient({
 *   indexerUrl: 'https://indexer.privacy-defi.example.com/graphql',
 *   rpcUrl: 'https://rpc.monad.xyz',
 *   positionManagerAddress: '0x...pm',
 * });
 *
 * const root = await merkle.getRoot();
 * console.log('Current root:', root);
 * ```
 */
getRoot(): Promise<string>
```

#### getPath

```typescript
/**
 * Fetches the Merkle path (siblings array) for a given leaf index. This path is
 * required as a private input to ZK proofs for Merkle membership verification.
 *
 * @param leafIndex - The leaf index of the commitment in the tree.
 * @returns The Merkle path including siblings, index, and root at time of query.
 *
 * @example
 * ```typescript
 * const path = await merkle.getPath(42);
 *
 * console.log('Siblings:', path.siblings.length); // 20 (tree depth)
 * console.log('Root:', path.root);
 *
 * // Use in proof generation
 * const proof = await prover.generateBorrowProof({
 *   merklePath: path.siblings.map(BigInt),
 *   merkleIndex: BigInt(path.index),
 *   merkleRoot: BigInt(path.root),
 *   // ... other inputs
 * });
 * ```
 */
getPath(leafIndex: number): Promise<MerklePath>
```

#### getLeafCount

```typescript
/**
 * Returns the total number of leaves (commitments) currently in the Merkle tree.
 *
 * @returns The number of inserted leaves.
 *
 * @example
 * ```typescript
 * const count = await merkle.getLeafCount();
 * console.log('Total commitments:', count);
 * console.log('Tree capacity remaining:', 1_048_576 - count);
 * ```
 */
getLeafCount(): Promise<number>
```

#### verifyRoot

```typescript
/**
 * Verifies that a given Merkle root is recognized by the on-chain PositionManager
 * contract. The contract maintains a history of the last 100 roots, so slightly
 * stale roots are still valid.
 *
 * Always call this before submitting a proof to ensure the root used during proof
 * generation is still accepted on-chain.
 *
 * @param root - The Merkle root to verify (hex string).
 * @returns True if the root is in the on-chain history, false otherwise.
 *
 * @example
 * ```typescript
 * const root = await merkle.getRoot();
 * const isValid = await merkle.verifyRoot(root);
 *
 * if (!isValid) {
 *   console.warn('Root is stale -- re-sync the Merkle tree');
 *   await merkle.sync();
 * }
 * ```
 */
verifyRoot(root: string): Promise<boolean>
```

#### sync

```typescript
/**
 * Forces a full re-synchronization of the local Merkle tree state from the Indexer.
 * This fetches all leaves and recomputes the tree.
 *
 * @returns A promise that resolves when sync is complete.
 *
 * @example
 * ```typescript
 * // Force re-sync after detecting a stale root
 * await merkle.sync();
 * const freshRoot = await merkle.getRoot();
 * ```
 */
sync(): Promise<void>
```

---

## 4. Type Definitions

### 4.1 Configuration Types

```typescript
/**
 * Configuration for the PrivacyClient.
 */
interface PrivacyClientConfig {
  /** Monad chain ID (e.g., 10143 for mainnet). */
  chainId: number;

  /** Monad JSON-RPC endpoint URL. */
  rpcUrl: string;

  /** Relayer service base URL. */
  relayerUrl: string;

  /** Indexer GraphQL endpoint URL. */
  indexerUrl: string;

  /** Contract addresses deployed on Monad. */
  contracts: {
    privacyVault: `0x${string}`;
    positionManager: `0x${string}`;
    zkVerifier: `0x${string}`;
  };

  /**
   * Optional custom storage adapter for note persistence.
   * Defaults to localStorage (browser) or file system (Node.js).
   */
  storage?: StorageAdapter;

  /**
   * Optional lazy loader for circuit WASM to reduce initial bundle size.
   * If not provided, circuits are imported synchronously.
   */
  circuitLoader?: () => Promise<typeof import('@privacy-defi/circuits')>;

  /**
   * Optional custom URL for the Barretenberg WASM binary.
   * Use this to host the WASM on a CDN for faster loading.
   */
  wasmUrl?: string;

  /**
   * Default transport mode for post-deposit operations.
   * @default 'relayer'
   */
  defaultTransport?: 'relayer' | 'self-relay';

  /**
   * Maximum relayer fee the user is willing to pay (in wei).
   * Proofs will constrain the relayer fee to this cap.
   * @default 500000000000000n (0.0005 ETH)
   */
  maxRelayerFee?: bigint;
}

/**
 * Configuration for the RelayerClient.
 */
interface RelayerConfig {
  /** Relayer service base URL. */
  url: string;

  /** Request timeout in milliseconds. @default 30000 */
  timeout?: number;

  /** Number of retry attempts for failed requests. @default 3 */
  retries?: number;

  /** Custom HTTP headers (e.g., for authentication). */
  headers?: Record<string, string>;
}

/**
 * Pluggable storage adapter for note persistence.
 */
interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
```

### 4.2 Operation Parameter Types

```typescript
/**
 * Parameters for a deposit operation.
 */
interface DepositParams {
  /** The ERC-20 token address to deposit as collateral. */
  asset: `0x${string}`;

  /** The amount to deposit in the token's smallest unit (e.g., wei for ETH). */
  amount: bigint;

  /**
   * The lending protocol to deposit into.
   * @example 'morpho' | 'curvance' | 'townsquare'
   */
  protocol: Protocol;

  /**
   * Whether to skip the token approval step (if already approved).
   * @default false
   */
  skipApproval?: boolean;
}

/**
 * Parameters for a borrow operation.
 */
interface BorrowParams {
  /** The note to borrow against (must have sufficient collateral). */
  note: Note;

  /** The token address to borrow. */
  borrowAsset: `0x${string}`;

  /** The amount to borrow in the token's smallest unit. */
  borrowAmount: bigint;

  /** The recipient address for borrowed tokens. Should be an unlinkable fresh wallet. */
  recipient: `0x${string}`;

  /**
   * Transport mode override for this operation.
   * @default Inherits from PrivacyClientConfig.defaultTransport
   */
  transport?: 'relayer' | 'self-relay';

  /**
   * Maximum relayer fee override for this operation (in wei).
   * @default Inherits from PrivacyClientConfig.maxRelayerFee
   */
  maxRelayerFee?: bigint;
}

/**
 * Parameters for a repay operation.
 */
interface RepayParams {
  /** The note whose debt to repay. */
  note: Note;

  /** The debt token address (must match the note's debtAsset). */
  repayAsset: `0x${string}`;

  /**
   * The amount to repay. Use 'max' to repay the full outstanding debt.
   */
  repayAmount: bigint | 'max';

  /**
   * Optional: a different wallet to pay the repayment tokens from.
   * If provided, connect() must have been called with this wallet.
   */
  repayFrom?: `0x${string}`;

  /** Transport mode override. */
  transport?: 'relayer' | 'self-relay';

  /** Maximum relayer fee override. */
  maxRelayerFee?: bigint;
}

/**
 * Parameters for a withdrawal operation.
 */
interface WithdrawParams {
  /** The note to withdraw from. */
  note: Note;

  /**
   * The amount to withdraw. Use 'max' for full withdrawal.
   * Full withdrawal requires zero debt.
   */
  withdrawAmount: bigint | 'max';

  /** The recipient address for withdrawn tokens. */
  recipient: `0x${string}`;

  /** Transport mode override. */
  transport?: 'relayer' | 'self-relay';

  /** Maximum relayer fee override. */
  maxRelayerFee?: bigint;
}
```

### 4.3 Result Types

```typescript
/**
 * Result of a deposit operation.
 */
interface DepositResult {
  /** The newly created note. */
  note: Note;

  /** The Merkle tree index where the commitment was inserted. */
  merkleIndex: number;

  /** The on-chain transaction hash. */
  txHash: `0x${string}`;

  /** The block number the deposit was confirmed in. */
  blockNumber: number;
}

/**
 * Result of a borrow operation.
 */
interface BorrowResult {
  /** The updated note with new debt. */
  updatedNote: Note;

  /** The nullifier of the old note. */
  nullifier: string;

  /** The on-chain transaction hash. */
  txHash: `0x${string}`;

  /** The block number of confirmation. */
  blockNumber: number;

  /** The health factor after this borrow. */
  healthFactor: number;
}

/**
 * Result of a repay operation.
 */
interface RepayResult {
  /** The updated note with reduced debt. */
  updatedNote: Note;

  /** The nullifier of the old note. */
  nullifier: string;

  /** The on-chain transaction hash. */
  txHash: `0x${string}`;

  /** The block number of confirmation. */
  blockNumber: number;

  /** Remaining debt after repayment. */
  remainingDebt: bigint;
}

/**
 * Result of a withdrawal operation.
 */
interface WithdrawResult {
  /**
   * The updated note with reduced collateral. Null for full withdrawals
   * (note is completely consumed).
   */
  updatedNote: Note | null;

  /** The nullifier of the consumed note. */
  nullifier: string;

  /** The on-chain transaction hash. */
  txHash: `0x${string}`;

  /** The block number of confirmation. */
  blockNumber: number;

  /** The actual amount withdrawn (after relayer fee). */
  withdrawnAmount: bigint;
}
```

### 4.4 Note Types

```typescript
/**
 * A private note representing a user's position in the privacy middleware.
 * The note's contents are known only to the owner. On-chain, only the
 * commitment (a Pedersen hash) is stored.
 */
interface Note {
  /** The Pedersen commitment hash (stored on-chain). */
  commitment: string;

  /** Hash of the user's secret key (owner = Pedersen(secretKey)). */
  owner: bigint;

  /** The collateral token address (as a field element). */
  asset: bigint;

  /** The collateral amount in the token's smallest unit. */
  amount: bigint;

  /** The outstanding debt amount. */
  debt: bigint;

  /** The borrowed token address (as a field element). */
  debtAsset: bigint;

  /** The lending protocol ID (0=Morpho, 1=Curvance, 2=TownSquare). */
  protocol: bigint;

  /** Random nonce for commitment uniqueness. */
  nonce: bigint;

  /** The Merkle tree leaf index. */
  merkleIndex: number;

  /** The current status of this note. */
  status: NoteStatus;

  /** ISO 8601 timestamp when the note was created. */
  createdAt: string;

  /** ISO 8601 timestamp when the note was last updated. */
  updatedAt: string;
}

/**
 * The lifecycle status of a note.
 */
type NoteStatus =
  | 'active'      // Note is live in the Merkle tree
  | 'spent'       // Note has been nullified on-chain
  | 'pending'     // Note creation tx is pending confirmation
  | 'failed';     // Note creation tx failed

/**
 * Supported lending protocols.
 */
type Protocol = 'morpho' | 'curvance' | 'townsquare';

/**
 * Operation types for fee estimation and relayer communication.
 */
type OperationType = 'deposit' | 'borrow' | 'repay' | 'withdraw' | 'liquidate';

/**
 * Circuit types for proof generation.
 */
type CircuitType = 'deposit' | 'borrow' | 'repay' | 'withdraw' | 'liquidate';
```

### 4.5 Proof Types

```typescript
/**
 * The result of a proof generation operation.
 */
interface ProofResult {
  /** The serialized Ultraplonk proof bytes (hex-encoded). */
  proof: string;

  /** The public inputs to the circuit (hex-encoded field elements). */
  publicInputs: string[];

  /** The circuit type that generated this proof. */
  circuitType: CircuitType;

  /** Time taken to generate the proof in milliseconds. */
  provingTimeMs: number;
}

/**
 * Inputs for the deposit proof circuit.
 */
interface DepositProofInput {
  // Private inputs
  owner: bigint;
  nonce: bigint;

  // Public inputs
  commitment: bigint;
  amount: bigint;
  asset: bigint;
  protocol: bigint;
}

/**
 * Inputs for the borrow proof circuit.
 */
interface BorrowProofInput {
  // Private inputs
  secretKey: bigint;
  owner: bigint;
  asset: bigint;
  amount: bigint;
  debt: bigint;
  debtAsset: bigint;
  protocol: bigint;
  nonce: bigint;
  merklePath: bigint[];
  merkleIndex: bigint;
  newNonce: bigint;

  // Public inputs
  merkleRoot: bigint;
  borrowAmount: bigint;
  recipient: bigint;
  oraclePriceCollateral: bigint;
  oraclePriceDebt: bigint;
  liquidationThreshold: bigint;
  relayerAddress: bigint;
  relayerFee: bigint;
  maxRelayerFee: bigint;
}

/**
 * Inputs for the repay proof circuit.
 */
interface RepayProofInput {
  // Private inputs
  secretKey: bigint;
  owner: bigint;
  asset: bigint;
  amount: bigint;
  debt: bigint;
  debtAsset: bigint;
  protocol: bigint;
  nonce: bigint;
  merklePath: bigint[];
  merkleIndex: bigint;
  newNonce: bigint;

  // Public inputs
  merkleRoot: bigint;
  repayAmount: bigint;
  relayerAddress: bigint;
  relayerFee: bigint;
  maxRelayerFee: bigint;
}

/**
 * Inputs for the withdraw proof circuit.
 */
interface WithdrawProofInput {
  // Private inputs
  secretKey: bigint;
  owner: bigint;
  asset: bigint;
  amount: bigint;
  debt: bigint;
  debtAsset: bigint;
  protocol: bigint;
  nonce: bigint;
  merklePath: bigint[];
  merkleIndex: bigint;
  newNonce: bigint;

  // Public inputs
  merkleRoot: bigint;
  withdrawAmount: bigint;
  recipient: bigint;
  oraclePriceCollateral: bigint;
  oraclePriceDebt: bigint;
  liquidationThreshold: bigint;
  isFullWithdrawal: boolean;
  relayerAddress: bigint;
  relayerFee: bigint;
  maxRelayerFee: bigint;
}

/**
 * Metadata about a ZK circuit.
 */
interface CircuitInfo {
  /** The circuit type. */
  type: CircuitType;

  /** The number of gates (constraints) in the circuit. */
  gateCount: number;

  /** Number of public inputs. */
  publicInputCount: number;

  /** Number of private inputs. */
  privateInputCount: number;

  /** Estimated proving time in milliseconds. */
  estimatedProvingTimeMs: number;

  /** Estimated on-chain verification gas cost. */
  estimatedVerificationGas: number;
}
```

### 4.6 Relayer & Network Types

```typescript
/**
 * A request to relay a ZK proof on-chain.
 */
interface RelayRequest {
  /** The operation type. */
  operationType: OperationType;

  /** Hex-encoded proof bytes. */
  proof: string;

  /** Hex-encoded public inputs. */
  publicInputs: string[];

  /** Fee offered to the Relayer (in token's smallest unit, as a decimal string). */
  relayerFee: string;
}

/**
 * Response from the Relayer after submitting a relay request.
 */
interface RelayResponse {
  /** The on-chain transaction hash. */
  txHash: string;

  /** Current status of the relayed transaction. */
  status: 'pending' | 'submitted' | 'confirmed' | 'failed';

  /** Estimated block number for confirmation. */
  estimatedConfirmation: number;
}

/**
 * Status of a relayed transaction.
 */
interface TxStatus {
  /** The transaction hash. */
  txHash: string;

  /** Current status. */
  status: 'pending' | 'submitted' | 'confirmed' | 'failed';

  /** Block number (populated when confirmed). */
  blockNumber?: number;

  /** Gas used (populated when confirmed). */
  gasUsed?: number;

  /** Error message (populated when failed). */
  error?: string;
}

/**
 * Health status of the Relayer service.
 */
interface RelayerHealth {
  /** Overall status. */
  status: 'healthy' | 'degraded' | 'down';

  /** Relayer wallet balance in MON (Monad native token). */
  relayerBalance: string;

  /** Number of pending (unconfirmed) transactions. */
  pendingTxs: number;

  /** Last processed block number. */
  lastBlock: number;

  /** Service uptime in seconds. */
  uptime: number;
}

/**
 * Fee estimate for a relay operation.
 */
interface FeeEstimate {
  /** The operation type. */
  operationType: OperationType;

  /** Estimated gas units for the on-chain transaction. */
  estimatedGas: number;

  /** Current gas price in wei. */
  gasPriceWei: string;

  /** Total fee in wei (gas * gasPrice * relayer markup). */
  feeWei: string;

  /** Fee in USD (approximate). */
  feeUsd: string;
}
```

### 4.7 Merkle & Oracle Types

```typescript
/**
 * A Merkle path (proof of membership) for a leaf in the incremental Merkle tree.
 */
interface MerklePath {
  /** Sibling hashes at each tree level (depth = 20, so 20 siblings). */
  siblings: string[];

  /** The leaf index. */
  index: number;

  /** The Merkle root at the time this path was computed. */
  root: string;
}

/**
 * Oracle prices used for health factor computation.
 */
interface OraclePrices {
  /** Collateral asset price in USD. */
  collateralPriceUsd: number;

  /** Debt asset price in USD. */
  debtPriceUsd: number;

  /** Liquidation threshold as a decimal (e.g., 0.825 for 82.5%). */
  liquidationThreshold: number;
}

/**
 * Backup of all note state for recovery.
 */
interface NoteBackup {
  /** Backup format version. */
  version: number;

  /** ISO 8601 timestamp of backup creation. */
  timestamp: string;

  /** Chain ID the notes belong to. */
  chainId: number;

  /** All notes. */
  notes: Note[];

  /** Encrypted secret keys (encrypted with the backup password). */
  encryptedSecretKeys: string;

  /** The next derivation index for new notes. */
  nextDerivationIndex: number;
}

/**
 * Parameters for creating a new note.
 */
interface CreateNoteParams {
  /** The owner hash (Pedersen(secretKey)). */
  owner: bigint;

  /** The collateral token address. */
  asset: `0x${string}`;

  /** The collateral amount. */
  amount: bigint;

  /** Initial debt (usually 0n for new deposits). */
  debt: bigint;

  /** The debt token address (0x0 if no debt). */
  debtAsset: `0x${string}`;

  /** The target protocol. */
  protocol: Protocol;
}
```

### 4.8 Error Types

```typescript
/**
 * Base error class for all SDK errors. Extends the native Error class with
 * a structured error code for programmatic handling.
 */
class PrivacySDKError extends Error {
  /** Machine-readable error code. */
  code: string;

  /** Additional context data. */
  details?: Record<string, unknown>;

  constructor(code: string, message: string, details?: Record<string, unknown>);
}

/** Thrown when token balance is insufficient for a deposit or repayment. */
class InsufficientBalanceError extends PrivacySDKError {
  code: 'INSUFFICIENT_BALANCE';
}

/** Thrown when the deposit amount is not in the allowed denomination set. */
class InvalidDenominationError extends PrivacySDKError {
  code: 'INVALID_DENOMINATION';
}

/** Thrown when ZK proof generation fails. */
class ProofGenerationError extends PrivacySDKError {
  code: 'PROOF_GENERATION_FAILED';
}

/** Thrown when the circuit WASM has not been loaded. */
class CircuitNotLoadedError extends PrivacySDKError {
  code: 'CIRCUIT_NOT_LOADED';
}

/** Thrown when an on-chain transaction reverts. */
class TransactionError extends PrivacySDKError {
  code: 'TRANSACTION_FAILED';
  /** The revert reason (if available). */
  revertReason?: string;
}

/** Thrown when the Relayer rejects or fails a request. */
class RelayerError extends PrivacySDKError {
  code: 'RELAYER_ERROR';
  /** HTTP status code from the relayer. */
  httpStatus?: number;
}

/** Thrown when the Relayer or Indexer is unreachable. */
class NetworkError extends PrivacySDKError {
  code: 'NETWORK_ERROR';
}

/** Thrown when a referenced note is not found in local storage. */
class NoteNotFoundError extends PrivacySDKError {
  code: 'NOTE_NOT_FOUND';
}

/** Thrown when an operation would reduce the health factor below 1.0. */
class HealthFactorError extends PrivacySDKError {
  code: 'HEALTH_FACTOR_TOO_LOW';
  /** The computed health factor. */
  healthFactor: number;
}

/** Thrown when repay amount exceeds outstanding debt. */
class ExcessRepaymentError extends PrivacySDKError {
  code: 'EXCESS_REPAYMENT';
}

/** Thrown when full withdrawal is attempted with outstanding debt. */
class DebtOutstandingError extends PrivacySDKError {
  code: 'DEBT_OUTSTANDING';
}

/** Thrown when note decryption fails (wrong password or corrupt data). */
class DecryptionError extends PrivacySDKError {
  code: 'DECRYPTION_FAILED';
}

/** Thrown when the mnemonic is not a valid BIP-39 phrase. */
class InvalidMnemonicError extends PrivacySDKError {
  code: 'INVALID_MNEMONIC';
}

/** Thrown when a backup version is incompatible with the current SDK. */
class BackupVersionError extends PrivacySDKError {
  code: 'BACKUP_VERSION_INCOMPATIBLE';
}

/** Thrown when the connected signer's chain ID does not match config. */
class ChainMismatchError extends PrivacySDKError {
  code: 'CHAIN_MISMATCH';
}

/** Thrown when the Merkle root used in a proof is no longer valid on-chain. */
class StaleRootError extends PrivacySDKError {
  code: 'STALE_ROOT';
}
```

---

## 5. Usage Examples (Cookbook)

### 5.1 Basic Deposit Flow (with Token Approval)

```typescript
import { PrivacyClient } from '@privacy-defi/sdk';
import { createWalletClient, custom, parseUnits } from 'viem';
import { monad } from '@privacy-defi/sdk/chains';

// --- Setup ---
const signer = createWalletClient({
  chain: monad,
  transport: custom(window.ethereum),
});

const client = new PrivacyClient({
  chainId: 10143,
  rpcUrl: 'https://rpc.monad.xyz',
  relayerUrl: 'https://relayer.privacy-defi.example.com/v1',
  indexerUrl: 'https://indexer.privacy-defi.example.com/graphql',
  contracts: {
    privacyVault: '0x...vault',
    positionManager: '0x...pm',
    zkVerifier: '0x...verifier',
  },
});

await client.connect(signer);

// --- Deposit ---
const WETH = '0x...WETH' as `0x${string}`;
const depositAmount = parseUnits('10', 18); // 10 ETH

try {
  const result = await client.deposit({
    asset: WETH,
    amount: depositAmount,
    protocol: 'morpho',
  });

  console.log('Deposit successful!');
  console.log('Note commitment:', result.note.commitment);
  console.log('Merkle index:', result.merkleIndex);
  console.log('Tx hash:', result.txHash);

  // IMPORTANT: The deposit is partially public. Wait before performing
  // further operations to improve your anonymity set.
} catch (err) {
  if (err instanceof InsufficientBalanceError) {
    console.error('Not enough WETH balance. Please wrap more ETH.');
  } else if (err instanceof InvalidDenominationError) {
    console.error('Amount not in allowed denominations. Try 1, 10, or 100 ETH.');
  } else {
    throw err;
  }
}
```

### 5.2 Borrow with Relayer (Gasless)

```typescript
// Assume we already have a deposit note from Section 5.1
const myNote = (await client.getNotes()).find(
  n => n.status === 'active' && n.protocol === 0n
);

if (!myNote) {
  throw new Error('No active Morpho notes found');
}

// Check health factor before borrowing
const hf = client.getHealthFactor(myNote, {
  collateralPriceUsd: 2500.0,
  debtPriceUsd: 1.0,
  liquidationThreshold: 0.825,
});
console.log('Current health factor:', hf); // Infinity (no debt yet)

// Check relayer fee
const feeEstimate = await client.estimateFee('borrow');
console.log(`Relayer fee: ~$${feeEstimate.feeUsd}`);

// Execute the borrow (gasless via Relayer)
const USDC = '0x...USDC' as `0x${string}`;
const freshWallet = '0x...unlinkableAddress' as `0x${string}`;

try {
  const result = await client.borrow({
    note: myNote,
    borrowAsset: USDC,
    borrowAmount: parseUnits('5000', 6), // 5,000 USDC
    recipient: freshWallet,
    // transport: 'relayer' is the default
  });

  console.log('Borrow successful!');
  console.log('Tx hash:', result.txHash);
  console.log('New health factor:', result.healthFactor);
  console.log('Updated note debt:', result.updatedNote.debt);
} catch (err) {
  if (err instanceof HealthFactorError) {
    console.error(
      `Borrow rejected: health factor would be ${err.healthFactor} (minimum 1.0)`
    );
  } else if (err instanceof RelayerError) {
    console.error('Relayer failed. Consider self-relay as fallback.');
  } else {
    throw err;
  }
}
```

### 5.3 Borrow with Self-Relay (Direct On-Chain)

```typescript
// Fund a fresh wallet with MON for gas (via bridge or CEX withdrawal)
const freshSigner = createWalletClient({
  chain: monad,
  transport: custom(window.ethereum),
  account: '0x...freshlyFundedWallet',
});

// Re-connect the client with the fresh wallet for self-relay
await client.connect(freshSigner);

const result = await client.borrow({
  note: myNote,
  borrowAsset: USDC,
  borrowAmount: parseUnits('3000', 6),
  recipient: '0x...anotherFreshWallet',
  transport: 'self-relay', // Submit directly on-chain from the fresh wallet
});

console.log('Self-relayed borrow tx:', result.txHash);
```

### 5.4 Partial Repayment

```typescript
// Get the note with outstanding debt
const noteWithDebt = (await client.getNotes()).find(
  n => n.status === 'active' && n.debt > 0n
);

// Repay half the debt
const halfDebt = noteWithDebt!.debt / 2n;

const result = await client.repay({
  note: noteWithDebt!,
  repayAsset: USDC,
  repayAmount: halfDebt,
});

console.log('Repayment successful!');
console.log('Remaining debt:', result.remainingDebt);
console.log('Updated note:', result.updatedNote.commitment);
```

### 5.5 Full Withdrawal

```typescript
// First, repay all remaining debt
const activeNote = (await client.getNotes()).find(
  n => n.status === 'active' && n.debt > 0n
);

if (activeNote) {
  await client.repay({
    note: activeNote,
    repayAsset: USDC,
    repayAmount: 'max', // Repay full outstanding debt
  });
}

// Now withdraw everything
const debtFreeNote = (await client.getNotes()).find(
  n => n.status === 'active' && n.debt === 0n
);

if (debtFreeNote) {
  const result = await client.withdraw({
    note: debtFreeNote,
    withdrawAmount: 'max',
    recipient: '0x...destinationWallet',
  });

  console.log('Full withdrawal complete!');
  console.log('Amount withdrawn:', result.withdrawnAmount);
  console.log('Note is now spent:', result.updatedNote === null);
}
```

### 5.6 Checking Health Factor Before Borrowing More

```typescript
async function safeBorrow(
  client: PrivacyClient,
  note: Note,
  borrowAmount: bigint,
  recipient: `0x${string}`
) {
  // Fetch current oracle prices (from on-chain or a price feed)
  const collateralPrice = 2500.0; // ETH = $2,500
  const debtPrice = 1.0;         // USDC = $1.00
  const liqThreshold = 0.825;

  // Simulate the health factor after this borrow
  const currentDebtUsd = Number(note.debt) / 1e6 * debtPrice;
  const newDebtUsd = currentDebtUsd + (Number(borrowAmount) / 1e6 * debtPrice);
  const collateralUsd = Number(note.amount) / 1e18 * collateralPrice;
  const simulatedHf = (collateralUsd * liqThreshold) / newDebtUsd;

  console.log('Simulated health factor after borrow:', simulatedHf.toFixed(4));

  if (simulatedHf < 1.5) {
    console.warn('WARNING: Health factor would be below 1.5 -- risky!');
    if (simulatedHf < 1.1) {
      throw new Error('Borrow aborted: health factor too close to liquidation');
    }
  }

  return client.borrow({
    note,
    borrowAsset: '0x...USDC',
    borrowAmount,
    recipient,
  });
}
```

### 5.7 Backing Up and Restoring Notes

```typescript
import { NoteManager } from '@privacy-defi/core';

const noteManager = new NoteManager();

// === Backup Option 1: Password-encrypted blob ===
const encrypted = noteManager.encryptNotes('super-secure-password-123!');

// Store the encrypted blob somewhere safe
localStorage.setItem('privacy-notes-backup', encrypted);
// Or download as a file
const blob = new Blob([encrypted], { type: 'text/plain' });
const url = URL.createObjectURL(blob);
// ... trigger download ...

// === Backup Option 2: Mnemonic phrase ===
const mnemonic = noteManager.exportMnemonic();
console.log('WRITE THIS DOWN:');
console.log(mnemonic);

// === Restore from encrypted blob ===
const stored = localStorage.getItem('privacy-notes-backup');
if (stored) {
  const notes = noteManager.decryptNotes(stored, 'super-secure-password-123!');
  console.log(`Restored ${notes.length} notes from backup`);
}

// === Restore from mnemonic (scans on-chain) ===
await noteManager.importFromMnemonic(
  'abandon ability able about above absent absorb abstract ...'
);
```

### 5.8 Switching Between Protocols (Morpho vs Curvance)

```typescript
// Deposit into Morpho
const morphoDeposit = await client.deposit({
  asset: WETH,
  amount: parseUnits('5', 18),
  protocol: 'morpho',
});

// Deposit into Curvance (same API, different protocol)
const curvanceDeposit = await client.deposit({
  asset: WETH,
  amount: parseUnits('5', 18),
  protocol: 'curvance',
});

// Check anonymity sets for each protocol
const morphoAnon = await client.getAnonymitySetSize('morpho');
const curvanceAnon = await client.getAnonymitySetSize('curvance');

console.log(`Morpho anonymity set: ${morphoAnon} notes`);
console.log(`Curvance anonymity set: ${curvanceAnon} notes`);

// Borrow from whichever protocol has better rates or larger anonymity set
const targetNote = morphoAnon > curvanceAnon
  ? morphoDeposit.note
  : curvanceDeposit.note;

await client.borrow({
  note: targetNote,
  borrowAsset: USDC,
  borrowAmount: parseUnits('2000', 6),
  recipient: '0x...freshWallet',
});
```

### 5.9 Listening to Note Events (Real-Time Updates)

```typescript
import { PrivacyClient, NoteEvent } from '@privacy-defi/sdk';

// The SDK provides an event emitter for note lifecycle changes
client.on('noteCreated', (event: NoteEvent) => {
  console.log('New note created:', event.commitment);
  console.log('Block:', event.blockNumber);
});

client.on('noteNullified', (event: NoteEvent) => {
  console.log('Note nullified:', event.nullifier);
  // Update UI to reflect the note is spent
});

client.on('syncComplete', () => {
  console.log('Note synchronization complete');
  // Refresh the UI with updated note states
});

// Start listening (polls the Indexer for new events)
client.startEventListener({
  pollIntervalMs: 5000,   // Check every 5 seconds
  fromBlock: 'latest',     // Only new events
});

// Stop listening when done
client.stopEventListener();
```

### 5.10 Building a Position Dashboard (Aggregate View)

```typescript
async function buildDashboard(client: PrivacyClient) {
  await client.syncNotes();
  const notes = await client.getNotes();
  const activeNotes = notes.filter(n => n.status === 'active');

  // Aggregate positions by protocol
  const positions = new Map<string, {
    totalCollateralWei: bigint;
    totalDebtWei: bigint;
    noteCount: number;
  }>();

  for (const note of activeNotes) {
    const protocol = note.protocol === 0n ? 'Morpho'
                   : note.protocol === 1n ? 'Curvance'
                   : 'TownSquare';

    const existing = positions.get(protocol) || {
      totalCollateralWei: 0n,
      totalDebtWei: 0n,
      noteCount: 0,
    };

    positions.set(protocol, {
      totalCollateralWei: existing.totalCollateralWei + note.amount,
      totalDebtWei: existing.totalDebtWei + note.debt,
      noteCount: existing.noteCount + 1,
    });
  }

  // Display dashboard
  console.log('=== Privacy DeFi Dashboard ===');
  console.log(`Total active notes: ${activeNotes.length}`);
  console.log(`Total spent notes: ${notes.filter(n => n.status === 'spent').length}`);
  console.log('');

  for (const [protocol, pos] of positions) {
    console.log(`--- ${protocol} ---`);
    console.log(`  Notes: ${pos.noteCount}`);
    console.log(`  Collateral: ${Number(pos.totalCollateralWei) / 1e18} ETH`);
    console.log(`  Debt: ${Number(pos.totalDebtWei) / 1e6} USDC`);
  }

  return { activeNotes, positions };
}
```

### 5.11 Error Handling Patterns

```typescript
import {
  PrivacySDKError,
  HealthFactorError,
  RelayerError,
  NetworkError,
  StaleRootError,
  ProofGenerationError,
} from '@privacy-defi/sdk';

async function robustBorrow(client: PrivacyClient, params: BorrowParams) {
  const MAX_RETRIES = 3;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await client.borrow(params);

    } catch (err) {
      if (err instanceof HealthFactorError) {
        // Not retryable -- user needs to adjust parameters
        console.error(
          `Health factor too low (${err.healthFactor}). ` +
          `Reduce borrow amount or add more collateral.`
        );
        throw err;
      }

      if (err instanceof StaleRootError) {
        // Retryable -- sync and regenerate proof
        console.warn(`Attempt ${attempt}: Merkle root is stale, re-syncing...`);
        await client.syncNotes();
        continue;
      }

      if (err instanceof RelayerError && err.httpStatus === 503) {
        // Relayer is down -- try self-relay as fallback
        console.warn('Relayer unavailable. Falling back to self-relay...');
        return await client.borrow({
          ...params,
          transport: 'self-relay',
        });
      }

      if (err instanceof NetworkError) {
        // Retryable -- wait and retry
        console.warn(`Attempt ${attempt}: Network error, retrying in 2s...`);
        await new Promise(r => setTimeout(r, 2000 * attempt));
        continue;
      }

      if (err instanceof ProofGenerationError) {
        // Usually not retryable -- circuit constraint violation
        console.error('Proof generation failed:', err.message);
        console.error('Details:', err.details);
        throw err;
      }

      // Unknown error
      throw err;
    }
  }

  throw new Error(`Borrow failed after ${MAX_RETRIES} attempts`);
}
```

---

## 6. Advanced Topics

### 6.1 Custom Relayer Integration

You can run your own Relayer instance and point the SDK to it. This improves censorship resistance and removes trust in the default relayer.

```typescript
// Point the SDK to your own relayer
const client = new PrivacyClient({
  // ...other config
  relayerUrl: 'https://my-relayer.example.com/v1',
});

// Or switch at runtime
client.relayerClient.setRelayerUrl('https://backup-relayer.example.com/v1');

// Verify the relayer is healthy before using it
const health = await client.relayerClient.getHealth();
if (health.status !== 'healthy') {
  throw new Error('Custom relayer is not healthy');
}
```

To set up your own Relayer, deploy the Relayer service from the `@privacy-defi/relayer` package:

```bash
# Clone the relayer service
git clone https://github.com/privacy-defi/relayer-service.git
cd relayer-service

# Configure environment
cp .env.example .env
# Edit .env with your Monad RPC URL, private key, etc.

# Run
npm install && npm start
```

### 6.2 Running Your Own Indexer

The Indexer serves Merkle tree state to clients. Running your own removes trust in the default operator.

```bash
# Clone the indexer service
git clone https://github.com/privacy-defi/indexer-service.git
cd indexer-service

# Configure
cp .env.example .env
# Set MONAD_RPC_URL, POSITION_MANAGER_ADDRESS, etc.

# Run
npm install && npm start
# GraphQL endpoint: http://localhost:4000/graphql
```

Point the SDK to your indexer:

```typescript
const client = new PrivacyClient({
  // ...other config
  indexerUrl: 'http://localhost:4000/graphql',
});
```

**Verification**: The SDK always verifies that the Indexer-provided Merkle root matches an on-chain root before using it in proofs. Even a malicious Indexer cannot cause loss of funds.

### 6.3 Proof Generation Performance Optimization

Proof generation is the most expensive operation in the SDK. Here are strategies to optimize it:

**1. Preload circuits on app initialization:**

```typescript
// In your app's initialization code (e.g., after login)
const client = new PrivacyClient({ ... });
await client.proofGenerator.preloadCircuits();
// Circuits are now in memory -- first proof will be fast
```

**2. Use Web Workers for non-blocking proof generation:**

```typescript
// proof-worker.ts (Web Worker file)
import { ProofGenerator } from '@privacy-defi/circuits';

const prover = new ProofGenerator();

self.onmessage = async (event) => {
  const { type, input, id } = event.data;

  try {
    let result;
    switch (type) {
      case 'deposit':
        result = await prover.generateDepositProof(input);
        break;
      case 'borrow':
        result = await prover.generateBorrowProof(input);
        break;
      case 'repay':
        result = await prover.generateRepayProof(input);
        break;
      case 'withdraw':
        result = await prover.generateWithdrawProof(input);
        break;
    }
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: (err as Error).message });
  }
};

// main.ts
const worker = new Worker(new URL('./proof-worker.ts', import.meta.url));

function generateProofInWorker(type: string, input: any): Promise<ProofResult> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    worker.onmessage = (event) => {
      if (event.data.id === id) {
        if (event.data.error) reject(new Error(event.data.error));
        else resolve(event.data.result);
      }
    };
    worker.postMessage({ type, input, id });
  });
}
```

**3. Host WASM on a CDN:**

```typescript
const client = new PrivacyClient({
  // ...config
  wasmUrl: 'https://cdn.example.com/privacy-defi/barretenberg.wasm',
});
```

### 6.4 Note Splitting and Merging Strategies

Notes cannot be directly split or merged, but you can achieve the same effect through deposit and withdrawal patterns:

**Splitting a note** (for better privacy / partial operations):

```typescript
// Withdraw part of a note to create a smaller note
// 1. Partial withdrawal from the 10 ETH note
const result1 = await client.withdraw({
  note: bigNote,                             // 10 ETH note, no debt
  withdrawAmount: parseUnits('5', 18),       // Withdraw 5 ETH
  recipient: '0x...intermediateWallet',
});
// result1.updatedNote has 5 ETH

// 2. Re-deposit the withdrawn 5 ETH as a new note
const result2 = await client.deposit({
  asset: WETH,
  amount: parseUnits('5', 18),
  protocol: 'morpho',
});
// Now you have two 5 ETH notes instead of one 10 ETH note
```

**Merging notes** (consolidating positions):

```typescript
// Withdraw from both notes, then deposit the combined amount
const note1 = activeNotes[0]; // 5 ETH
const note2 = activeNotes[1]; // 3 ETH

// Both must have zero debt
await client.withdraw({ note: note1, withdrawAmount: 'max', recipient: mergeWallet });
await client.withdraw({ note: note2, withdrawAmount: 'max', recipient: mergeWallet });

// Re-deposit combined amount
await client.deposit({
  asset: WETH,
  amount: parseUnits('8', 18), // 5 + 3 ETH
  protocol: 'morpho',
});
```

### 6.5 Privacy Best Practices for SDK Users

1. **Use fixed denominations**: Deposit in round amounts (1, 10, 100 ETH). Irregular amounts (7.3 ETH) make correlation easier.

2. **Wait between operations**: After depositing, wait 15-60 minutes before borrowing. Immediate deposit-then-borrow sequences are trivially correlated by timing.

3. **Use Tor or a VPN** when communicating with the Relayer. The Relayer sees your IP address.

4. **Use fresh wallets** for receiving borrowed tokens and for repayment. Do not reuse wallets.

5. **Do not withdraw the exact deposited amount**. If you deposited 10 ETH, withdraw 10 ETH minus some dust (or use a different denomination).

6. **Check anonymity set size** before operations. If the set is small (< 100), your privacy is weaker.

7. **Avoid unique transaction amounts**: If only one person deposited 42.7 ETH, any borrow from a 42.7 ETH collateral position is trivially linked.

8. **Split large positions** into multiple smaller notes for better anonymity.

```typescript
// Example: Privacy-conscious deposit
const anonSetSize = await client.getAnonymitySetSize('morpho');
if (anonSetSize < 50) {
  console.warn(
    'Anonymity set is small. Your deposit will have limited privacy. ' +
    'Consider waiting for more participants.'
  );
}
```

### 6.6 React Hooks (`@privacy-defi/react`)

The `@privacy-defi/react` package provides React hooks for building privacy-aware DeFi frontends.

```bash
npm install @privacy-defi/react
```

#### usePrivacyClient

```typescript
import { PrivacyProvider, usePrivacyClient } from '@privacy-defi/react';

// Wrap your app with the provider
function App() {
  return (
    <PrivacyProvider
      config={{
        chainId: 10143,
        rpcUrl: 'https://rpc.monad.xyz',
        relayerUrl: 'https://relayer.privacy-defi.example.com/v1',
        indexerUrl: 'https://indexer.privacy-defi.example.com/graphql',
        contracts: {
          privacyVault: '0x...vault',
          positionManager: '0x...pm',
          zkVerifier: '0x...verifier',
        },
      }}
    >
      <Dashboard />
    </PrivacyProvider>
  );
}

// Access the client in any child component
function Dashboard() {
  const client = usePrivacyClient();
  // client is the fully initialized PrivacyClient instance
  return <div>Connected: {client ? 'Yes' : 'No'}</div>;
}
```

#### useNotes

```typescript
import { useNotes } from '@privacy-defi/react';

function NotesList() {
  const { notes, activeNotes, isLoading, error, refetch } = useNotes();

  if (isLoading) return <div>Loading notes...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div>
      <h2>Your Notes ({activeNotes.length} active)</h2>
      {activeNotes.map(note => (
        <div key={note.commitment}>
          <p>Collateral: {Number(note.amount) / 1e18} ETH</p>
          <p>Debt: {Number(note.debt) / 1e6} USDC</p>
          <p>Protocol: {note.protocol === 0n ? 'Morpho' : 'Curvance'}</p>
        </div>
      ))}
      <button onClick={refetch}>Refresh</button>
    </div>
  );
}
```

#### useDeposit

```typescript
import { useDeposit } from '@privacy-defi/react';

function DepositForm() {
  const { deposit, isDepositing, txHash, error } = useDeposit();

  const handleDeposit = async () => {
    await deposit({
      asset: '0x...WETH',
      amount: parseUnits('10', 18),
      protocol: 'morpho',
    });
  };

  return (
    <div>
      <button onClick={handleDeposit} disabled={isDepositing}>
        {isDepositing ? 'Depositing...' : 'Deposit 10 ETH'}
      </button>
      {txHash && <p>Tx: {txHash}</p>}
      {error && <p>Error: {error.message}</p>}
    </div>
  );
}
```

#### useBorrow

```typescript
import { useBorrow } from '@privacy-defi/react';

function BorrowForm({ note }: { note: Note }) {
  const { borrow, isBorrowing, result, error } = useBorrow();

  const handleBorrow = async () => {
    await borrow({
      note,
      borrowAsset: '0x...USDC',
      borrowAmount: parseUnits('5000', 6),
      recipient: '0x...freshWallet',
    });
  };

  return (
    <div>
      <button onClick={handleBorrow} disabled={isBorrowing}>
        {isBorrowing ? 'Generating proof...' : 'Borrow 5,000 USDC'}
      </button>
      {result && <p>Health factor: {result.healthFactor.toFixed(2)}</p>}
      {error && <p>Error: {error.message}</p>}
    </div>
  );
}
```

#### useHealthFactor

```typescript
import { useHealthFactor } from '@privacy-defi/react';

function HealthDisplay({ note }: { note: Note }) {
  const { healthFactor, isLoading } = useHealthFactor(note, {
    // Auto-refresh oracle prices every 30 seconds
    refreshIntervalMs: 30000,
  });

  if (isLoading) return <div>Calculating...</div>;

  const color = healthFactor > 2 ? 'green'
              : healthFactor > 1.2 ? 'yellow'
              : 'red';

  return (
    <div style={{ color }}>
      Health Factor: {healthFactor === Infinity ? 'N/A (no debt)' : healthFactor.toFixed(2)}
    </div>
  );
}
```

#### useAnonymitySet

```typescript
import { useAnonymitySet } from '@privacy-defi/react';

function AnonymityIndicator({ protocol }: { protocol: Protocol }) {
  const { size, isLoading } = useAnonymitySet(protocol);

  if (isLoading) return <div>...</div>;

  const strength = size >= 1000 ? 'Strong'
                 : size >= 100 ? 'Moderate'
                 : 'Weak';

  return (
    <div>
      Anonymity: {strength} ({size} notes)
      {size < 100 && (
        <span style={{ color: 'orange' }}>
          {' '}-- Consider waiting for more deposits
        </span>
      )}
    </div>
  );
}
```

---

## 7. Error Handling

### 7.1 Error Class Hierarchy

```
PrivacySDKError (base)
  |
  +-- InsufficientBalanceError     (INSUFFICIENT_BALANCE)
  +-- InvalidDenominationError     (INVALID_DENOMINATION)
  +-- ProofGenerationError         (PROOF_GENERATION_FAILED)
  +-- CircuitNotLoadedError        (CIRCUIT_NOT_LOADED)
  +-- TransactionError             (TRANSACTION_FAILED)
  +-- RelayerError                 (RELAYER_ERROR)
  +-- NetworkError                 (NETWORK_ERROR)
  +-- NoteNotFoundError            (NOTE_NOT_FOUND)
  +-- HealthFactorError            (HEALTH_FACTOR_TOO_LOW)
  +-- ExcessRepaymentError         (EXCESS_REPAYMENT)
  +-- DebtOutstandingError         (DEBT_OUTSTANDING)
  +-- DecryptionError              (DECRYPTION_FAILED)
  +-- InvalidMnemonicError         (INVALID_MNEMONIC)
  +-- BackupVersionError           (BACKUP_VERSION_INCOMPATIBLE)
  +-- ChainMismatchError           (CHAIN_MISMATCH)
  +-- StaleRootError               (STALE_ROOT)
```

All errors extend `PrivacySDKError`, which extends the native `Error` class. Use `instanceof` for programmatic error handling and `error.code` for switch-based handling.

### 7.2 Error Codes and Messages

| Code | Class | Message | Retryable |
|---|---|---|---|
| `INSUFFICIENT_BALANCE` | `InsufficientBalanceError` | Wallet balance is below the required amount | No -- user must add funds |
| `INVALID_DENOMINATION` | `InvalidDenominationError` | Deposit amount is not in the allowed denomination set | No -- user must choose a valid denomination |
| `PROOF_GENERATION_FAILED` | `ProofGenerationError` | ZK proof generation failed (circuit constraint unsatisfied) | Rarely -- usually indicates invalid inputs |
| `CIRCUIT_NOT_LOADED` | `CircuitNotLoadedError` | Circuit WASM not loaded; call preloadCircuits() first | Yes -- call `preloadCircuits()` |
| `TRANSACTION_FAILED` | `TransactionError` | On-chain transaction reverted | Depends on revert reason |
| `RELAYER_ERROR` | `RelayerError` | Relayer rejected the request or failed to submit | Yes -- retry or fall back to self-relay |
| `NETWORK_ERROR` | `NetworkError` | Unable to reach the Relayer or Indexer service | Yes -- retry with exponential backoff |
| `NOTE_NOT_FOUND` | `NoteNotFoundError` | The specified note commitment was not found locally | No -- ensure correct commitment hash |
| `HEALTH_FACTOR_TOO_LOW` | `HealthFactorError` | Operation would reduce health factor below 1.0 | No -- reduce borrow or add collateral |
| `EXCESS_REPAYMENT` | `ExcessRepaymentError` | Repay amount exceeds outstanding debt | No -- use `'max'` or reduce amount |
| `DEBT_OUTSTANDING` | `DebtOutstandingError` | Full withdrawal attempted with nonzero debt | No -- repay debt first |
| `DECRYPTION_FAILED` | `DecryptionError` | Incorrect password or corrupted encrypted data | No -- verify password |
| `INVALID_MNEMONIC` | `InvalidMnemonicError` | Provided string is not a valid BIP-39 mnemonic | No -- verify mnemonic |
| `BACKUP_VERSION_INCOMPATIBLE` | `BackupVersionError` | Backup was created with an incompatible SDK version | No -- upgrade SDK or use migration tool |
| `CHAIN_MISMATCH` | `ChainMismatchError` | Signer chain ID does not match configured chain ID | No -- switch wallet network |
| `STALE_ROOT` | `StaleRootError` | Merkle root used in proof is no longer valid on-chain | Yes -- call `syncNotes()` and retry |

### 7.3 Retry Strategies

```typescript
import { PrivacySDKError, NetworkError, StaleRootError, RelayerError } from '@privacy-defi/sdk';

/**
 * Determines whether an error is retryable and how long to wait.
 */
function getRetryStrategy(err: PrivacySDKError): {
  retryable: boolean;
  delayMs: number;
  fallback?: 'self-relay';
} {
  switch (err.code) {
    case 'NETWORK_ERROR':
      return { retryable: true, delayMs: 2000 };
    case 'STALE_ROOT':
      return { retryable: true, delayMs: 1000 };
    case 'RELAYER_ERROR':
      if ((err as RelayerError).httpStatus === 429) {
        // Rate limited -- wait longer
        return { retryable: true, delayMs: 10000 };
      }
      if ((err as RelayerError).httpStatus === 503) {
        // Relayer down -- try self-relay
        return { retryable: true, delayMs: 0, fallback: 'self-relay' };
      }
      return { retryable: false, delayMs: 0 };
    case 'CIRCUIT_NOT_LOADED':
      return { retryable: true, delayMs: 0 }; // Just preload and retry
    default:
      return { retryable: false, delayMs: 0 };
  }
}
```

### 7.4 Common Errors and Solutions

| Symptom | Likely Error | Solution |
|---|---|---|
| "Proof generation takes forever" | Browser running low on memory | Close other tabs; use a 64-bit browser; try Node.js backend |
| "Transaction reverted: InvalidProof" | `TransactionError` | Ensure Merkle root is current (`syncNotes()`); verify oracle prices match on-chain |
| "Cannot find note" | `NoteNotFoundError` | Notes are stored locally; restore from backup or mnemonic |
| "Relayer returns 503" | `RelayerError` | Relayer is down; use `transport: 'self-relay'` as fallback |
| "Health factor too low" | `HealthFactorError` | Reduce borrow amount; check oracle prices for large moves |
| "Nullifier already used" | `TransactionError` | Note was already spent; call `syncNotes()` to update local state |
| "MerkleRootNotRecent" | `StaleRootError` | Root expired from the 100-root history; re-sync and regenerate proof |
| "Decryption failed" | `DecryptionError` | Wrong password; or backup data is corrupted |
| "WASM not loaded" | `CircuitNotLoadedError` | Call `proofGenerator.preloadCircuits()` before generating proofs |

---

## 8. Migration & Versioning

### 8.1 Semantic Versioning Policy

The SDK follows [Semantic Versioning 2.0.0](https://semver.org/):

- **MAJOR** (1.0.0 -> 2.0.0): Breaking changes to the public API, type definitions, or note format.
- **MINOR** (1.0.0 -> 1.1.0): New features, new methods, new optional parameters. Fully backward compatible.
- **PATCH** (1.0.0 -> 1.0.1): Bug fixes, performance improvements, documentation updates. No API changes.

### 8.2 Breaking Change Policy

Before a major version release:

1. The breaking change is documented in the changelog at least 4 weeks before release.
2. The previous major version receives security patches for at least 6 months after the new major release.
3. A migration guide is published covering all breaking changes and code modifications required.
4. Deprecated APIs produce console warnings for at least one minor version before removal.

### 8.3 Migration Guides

| From | To | Guide |
|---|---|---|
| 0.x (pre-release) | 1.0.0 | (Will be published at v1.0 launch) |

Migration guides will be published at: `https://docs.privacy-defi.example.com/migration`

### 8.4 Changelog Format

The SDK maintains a `CHANGELOG.md` following [Keep a Changelog](https://keepachangelog.com/) format:

```markdown
## [Unreleased]

### Added
- New feature descriptions

### Changed
- Changes to existing functionality

### Deprecated
- Features scheduled for removal

### Removed
- Features removed in this release

### Fixed
- Bug fixes

### Security
- Vulnerability patches
```

---

## 9. API Reference Summary

Quick-reference table of all public methods across all classes, grouped by class.

### PrivacyClient

| Method | Parameters | Returns | Description |
|---|---|---|---|
| `constructor` | `config: PrivacyClientConfig` | `PrivacyClient` | Create a new client instance |
| `connect` | `signer: WalletClient` | `Promise<void>` | Connect a wallet signer |
| `deposit` | `params: DepositParams` | `Promise<DepositResult>` | Deposit tokens as private collateral |
| `borrow` | `params: BorrowParams` | `Promise<BorrowResult>` | Borrow against private collateral |
| `repay` | `params: RepayParams` | `Promise<RepayResult>` | Repay outstanding debt |
| `withdraw` | `params: WithdrawParams` | `Promise<WithdrawResult>` | Withdraw collateral |
| `getNotes` | -- | `Promise<Note[]>` | Get all local notes |
| `getNote` | `commitment: string` | `Promise<Note \| null>` | Get a specific note by commitment |
| `syncNotes` | -- | `Promise<void>` | Sync local notes with on-chain state |
| `getAnonymitySetSize` | `protocol: Protocol` | `Promise<number>` | Get anonymity set size for a protocol |
| `getHealthFactor` | `note: Note, prices: OraclePrices` | `number` | Compute health factor locally |
| `estimateFee` | `operation: OperationType` | `Promise<FeeEstimate>` | Estimate relayer fee |

### NoteManager

| Method | Parameters | Returns | Description |
|---|---|---|---|
| `createNote` | `params: CreateNoteParams` | `Note` | Create a new note |
| `encryptNotes` | `password: string` | `string` | Encrypt all notes |
| `decryptNotes` | `encrypted: string, password: string` | `Note[]` | Decrypt notes from blob |
| `exportMnemonic` | -- | `string` | Export BIP-39 mnemonic |
| `importFromMnemonic` | `mnemonic: string` | `Promise<void>` | Import notes from mnemonic |
| `deriveSecretKey` | `mnemonic: string, index: number` | `bigint` | Derive a secret key |
| `backup` | -- | `NoteBackup` | Create a full backup |
| `restore` | `backup: NoteBackup` | `void` | Restore from backup |

### ProofGenerator

| Method | Parameters | Returns | Description |
|---|---|---|---|
| `generateDepositProof` | `input: DepositProofInput` | `Promise<ProofResult>` | Generate deposit ZK proof (~2s) |
| `generateBorrowProof` | `input: BorrowProofInput` | `Promise<ProofResult>` | Generate borrow ZK proof (~5s) |
| `generateRepayProof` | `input: RepayProofInput` | `Promise<ProofResult>` | Generate repay ZK proof (~4s) |
| `generateWithdrawProof` | `input: WithdrawProofInput` | `Promise<ProofResult>` | Generate withdraw ZK proof (~5s) |
| `verifyProofLocally` | `proof: ProofResult` | `Promise<boolean>` | Verify proof client-side |
| `getCircuitInfo` | `circuit: CircuitType` | `CircuitInfo` | Get circuit metadata |
| `preloadCircuits` | -- | `Promise<void>` | Preload WASM for faster proofs |

### RelayerClient

| Method | Parameters | Returns | Description |
|---|---|---|---|
| `constructor` | `config: RelayerConfig` | `RelayerClient` | Create relayer client |
| `relay` | `request: RelayRequest` | `Promise<RelayResponse>` | Submit proof for relay |
| `getStatus` | `txHash: string` | `Promise<TxStatus>` | Check relay tx status |
| `estimateFee` | `opType: OperationType` | `Promise<FeeEstimate>` | Get fee estimate |
| `getHealth` | -- | `Promise<RelayerHealth>` | Check relayer health |
| `setRelayerUrl` | `url: string` | `void` | Change relayer endpoint |

### MerkleTreeClient

| Method | Parameters | Returns | Description |
|---|---|---|---|
| `getRoot` | -- | `Promise<string>` | Get current Merkle root |
| `getPath` | `leafIndex: number` | `Promise<MerklePath>` | Get Merkle path for a leaf |
| `getLeafCount` | -- | `Promise<number>` | Get total leaf count |
| `verifyRoot` | `root: string` | `Promise<boolean>` | Verify root against on-chain |
| `sync` | -- | `Promise<void>` | Force re-sync from Indexer |

---

## 10. SubgraphClient

### 10.1 Overview

`SubgraphClient` queries TheGraph subgraph for decentralized, on-chain event indexing. It complements `MerkleTreeClient` (Python indexer), which is still needed for Merkle path computation and off-chain encrypted data submission.

**When to use which:**
| Need | Client |
|------|--------|
| Protocol stats, event history, nullifier checks | `SubgraphClient` (decentralized) |
| Merkle proofs (`getPath`) | `MerkleTreeClient` (Python indexer) |
| Off-chain encrypted data submission | `MerkleTreeClient` (Python indexer) |

### 10.2 Constructor

```typescript
import { SubgraphClient } from '@privacy-defi/sdk';

const client = new SubgraphClient(
  'https://api.thegraph.com/subgraphs/name/shadowlend',
  { timeout: 10_000 } // optional, default 10s
);
```

### 10.3 Methods

#### `getStats(): Promise<ProtocolStats>`

Returns global protocol counters.

```typescript
const stats = await client.getStats();
console.log(`Deposits: ${stats.totalDeposits}, Leaves: ${stats.totalLeaves}`);
```

**Returns:**
```typescript
interface ProtocolStats {
  totalDeposits: string;
  totalBorrows: string;
  totalRepays: string;
  totalWithdrawals: string;
  totalLiquidations: string;
  totalLeaves: string;
  totalNullifiers: string;
  totalRelayOperations: string;
  encryptedDataMode: number;
}
```

#### `getRecentEvents(first?, skip?): Promise<ProtocolEvent[]>`

Returns recent protocol operations (Deposit, Borrow, Repay, Withdrawal, Liquidation), newest first.

```typescript
const events = await client.getRecentEvents(20);
for (const e of events) {
  console.log(`${e.opType} at block ${e.blockNumber}`);
}
```

#### `getEventsByType(opType, first?): Promise<ProtocolEvent[]>`

Filter events by operation type.

```typescript
const deposits = await client.getEventsByType('Deposit', 50);
```

#### `isNullified(nullifierHash): Promise<boolean>`

Check if a nullifier has been spent.

```typescript
const spent = await client.isNullified('0xabc...');
```

#### `getEncryptedNote(commitment): Promise<EncryptedNoteEntry | null>`

Look up encrypted note data by commitment hash.

```typescript
const note = await client.getEncryptedNote('0x123...');
if (note) {
  console.log(`Storage mode: ${note.storageMode}`);
}
```

#### `getMerkleLeaves(first?, skip?): Promise<MerkleLeafEntry[]>`

Get recent Merkle tree leaves.

```typescript
const leaves = await client.getMerkleLeaves(100);
```

#### `getNullifiers(first?): Promise<NullifierEntry[]>`

Get recent nullifiers.

```typescript
const nullifiers = await client.getNullifiers(50);
```

#### `query<T>(query): Promise<T>`

Execute a raw GraphQL query for custom data needs.

```typescript
const data = await client.query<{ protocolAdapters: Array<{ id: string; active: boolean }> }>(
  `{ protocolAdapters { id active } }`
);
```

### 10.4 Frontend Integration

The Explorer page uses `SubgraphClient` as the primary data source with automatic fallback to the Python indexer:

```typescript
// Set VITE_SUBGRAPH_URL to enable subgraph as primary data source
// If the subgraph is unavailable, Explorer falls back to the Python indexer
VITE_SUBGRAPH_URL=https://api.thegraph.com/subgraphs/name/shadowlend
```

### 10.5 Local Development

Run a local Graph Node for subgraph development:

```bash
# Start Graph Node + IPFS + PostgreSQL
cd subgraph
docker compose up -d

# Create and deploy the subgraph
npm run create:local
npm run deploy:local
```

The local Graph Node indexes events from your local Anvil node (or set `GRAPH_ETHEREUM_RPC` for a remote RPC).

---

## 11. Liquidation

### 11.1 Overview

The `liquidate()` method on `PrivacyClient` allows authorized liquidators to liquidate unhealthy positions (health factor < 1.0) while preserving the privacy of the original depositor. The liquidator proves via ZK proof that the position is undercollateralized without revealing the actual amounts.

### 11.2 LiquidateParams

```typescript
import type { LiquidateParams } from '@privacy-defi/core';

interface LiquidateParams {
  /** The note representing the undercollateralized position */
  note: Note;
  /** Amount of collateral to seize */
  liquidationAmount: bigint;
  /** Amount of debt to cover on behalf of the borrower */
  debtToCover: bigint;
  /** Address of the liquidator receiving seized collateral */
  liquidatorAddress: `0x${string}`;
  /** Oracle price of the collateral asset (18 decimals) */
  priceCollateral: bigint;
  /** Oracle price of the debt asset (18 decimals) */
  priceDebt: bigint;
  /** Liquidation threshold in BPS (e.g. 8000 = 80%) */
  liquidationThreshold: bigint;
  /** Liquidation bonus in BPS (e.g. 500 = 5%) */
  bonus: bigint;
  /** Close factor in BPS — max % of debt that can be liquidated at once */
  closeFactor: bigint;
  /** Liquidator's secret key for ZK proof generation */
  secretKey: `0x${string}`;
  /** Maximum relayer fee deducted from the note (wei) */
  maxRelayerFee: bigint;
  /** Optional progress callback for proof generation */
  onProofProgress?: ProgressCallback;
}
```

### 11.3 Usage

```typescript
const result = await client.liquidate({
  note: unhealthyNote,
  liquidationAmount: 500000000000000000n,  // 0.5 ETH collateral seized
  debtToCover: 400000000n,                 // 400 USDC debt covered
  liquidatorAddress: '0xLiquidator...',
  priceCollateral: 2000000000000000000000n, // $2000 ETH
  priceDebt: 1000000000000000000n,          // $1 USDC
  liquidationThreshold: 8000n,
  bonus: 500n,
  closeFactor: 5000n,
  secretKey: '0x...',
  maxRelayerFee: 0n,
  onProofProgress: (pct) => console.log(`Proof: ${pct}%`),
});

console.log(`Liquidation tx: ${result.txHash}`);
console.log(`Nullified: ${result.nullifiedCommitment}`);
```

### 11.4 Flow

1. **Proof generation** — The SDK generates a ZK proof that the position's health factor is below 1.0, the debt-to-cover amount respects the close factor, and the collateral seizure includes the correct bonus.
2. **ECIES encryption** — If a liquidation key is configured, the new note data is encrypted with the ECIES public key.
3. **View key encryption** — If view keys are initialized, encrypted data is also wrapped for the view key.
4. **Relay or self-submit** — The proof + public inputs are relayed to the Relayer service (or self-submitted on-chain).
5. **Note update** — The old note is nullified and a new note (with reduced collateral and debt) is created.

### 11.5 Error Handling

| Error | Cause |
|-------|-------|
| `HealthyPositionError` | Position health factor >= 1.0 (not liquidatable) |
| `ExcessiveDebtError` | `debtToCover` exceeds close factor limit |
| `InsufficientCollateralError` | Not enough collateral to cover seizure + bonus |
| `ProofGenerationError` | ZK circuit compilation or proving failure |

---

## 12. React Hooks

The `@privacy-defi/react` package provides React hooks for common privacy operations.

### 12.1 useViewKey

Wraps the SDK's `ViewKeyManager` for view key operations in React components.

```typescript
import { useViewKey } from '@privacy-defi/react';

function ViewKeyPanel() {
  const {
    isAvailable,
    isInitialized,
    fullViewPublicKey,
    incomingViewPublicKey,
    exportBundle,
    encryptForViewKey,
    error,
  } = useViewKey();

  if (!isAvailable) return <p>Connect wallet first</p>;
  if (!isInitialized) return <p>View keys not initialized</p>;

  return (
    <div>
      <p>Full view key: {fullViewPublicKey}</p>
      <p>Incoming view key: {incomingViewPublicKey}</p>
      <button onClick={async () => {
        const bundle = await exportBundle();
        console.log('Exported:', JSON.stringify(bundle));
      }}>
        Export View Key Bundle
      </button>
    </div>
  );
}
```

#### Return Type

```typescript
interface UseViewKeyResult {
  /** Whether the PrivacyClient is connected and has a ViewKeyManager */
  isAvailable: boolean;
  /** Whether view keys have been initialized (derived from secret key) */
  isInitialized: boolean;
  /** Hex-encoded full view public key (can see all note data) */
  fullViewPublicKey: string | null;
  /** Hex-encoded incoming view public key (can see incoming notes only) */
  incomingViewPublicKey: string | null;
  /** Export the full view key bundle for backup or sharing */
  exportBundle: () => Promise<object | null>;
  /** Encrypt data for a specific view key recipient */
  encryptForViewKey: (data: Uint8Array) => Promise<Uint8Array | null>;
  /** Error message if an operation failed */
  error: string | null;
}
```

### 12.2 usePrivacyKey

Derives a deterministic privacy key from the user's wallet signature. Auto-triggers on wallet connection.

```typescript
import { usePrivacyKey } from '../hooks/usePrivacyKey';

function App() {
  const { status, error, deriveKey, isConnected } = usePrivacyKey();

  if (status === 'signing') return <p>Sign the message in your wallet...</p>;
  if (status === 'error') return <p>Error: {error}</p>;
  if (status === 'derived') return <p>Privacy key ready!</p>;

  return <button onClick={deriveKey}>Derive Key</button>;
}
```

#### Behavior

- **Auto-derive**: When the wallet connects, automatically requests a signature to derive the privacy key
- **Deduplication**: Won't re-derive if the same wallet + chain ID combination was already derived
- **Clear on disconnect**: Resets state when the wallet disconnects
- **Message format**: `ShadowLend Privacy Key v1\nChain: {chainId}\nAddress: {address}`
- **Key derivation**: `secretKey = keccak256(toHex(signature))`

### 12.3 useTokenBalance

Reads an ERC-20 token balance for the connected wallet using wagmi's `useReadContract`.

```typescript
import { useTokenBalance } from '../hooks/useTokenBalance';

function BalanceDisplay() {
  const { balance, isLoading, symbol } = useTokenBalance(WETH_ADDRESS, 'WETH');

  if (isLoading) return <p>Loading...</p>;
  return <p>{symbol}: {balance?.toString() ?? '0'}</p>;
}
```

### 12.4 useExplorerData

Fetches protocol statistics from the SubgraphClient (primary) with automatic fallback to the Python indexer. Auto-refreshes every 30 seconds.

```typescript
import { useExplorerData } from '../hooks/useExplorerData';

function ExplorerPage() {
  const {
    merkleTree,
    anonymity,
    eventCounts,
    recentEvents,
    isLoading,
    error,
    lastUpdated,
    dataSource,
    refresh,
    lookupCommitment,
  } = useExplorerData();

  return (
    <div>
      <p>Data source: {dataSource}</p>
      <p>Leaves: {merkleTree?.leafCount}</p>
      <p>Active notes: {anonymity.active}</p>
      <button onClick={refresh}>Refresh</button>
    </div>
  );
}
```

#### Features

- **Dual-source**: Tries SubgraphClient first; falls back to Python indexer on failure
- **Auto-refresh**: Polls every 30 seconds via `setInterval`
- **Commitment lookup**: `lookupCommitment(hash)` searches both subgraph and indexer
- **Data source indicator**: `dataSource` field shows which backend is active

---

*End of SDK Documentation*
