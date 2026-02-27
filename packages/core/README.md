# @privacy-defi/core

Core cryptographic primitives for ShadowLend — Poseidon hash, ECIES encryption, note commitment, view keys.

## Install

```bash
pnpm add @privacy-defi/core
```

## Quick Start

```typescript
import {
  poseidonHash,
  computeCommitment,
  computeNullifier,
  ECIESEncryptor,
  NoteManager,
} from '@privacy-defi/core';

// Hash two field elements with Poseidon (BN254)
const hash = poseidonHash([left, right]);

// Create a note commitment
const commitment = computeCommitment(owner, asset, amount, secret);

// Compute a nullifier to spend a note
const nullifier = computeNullifier(commitment, secret, leafIndex);

// ECIES encrypt/decrypt note data
const encryptor = new ECIESEncryptor();
const { publicKey, privateKey } = encryptor.generateKeyPair();
const encrypted = await encryptor.encrypt(publicKey, noteData);
const decrypted = await encryptor.decrypt(privateKey, encrypted);
```

## Key Exports

- **Crypto**: `poseidonHash`, `hashLeftRight`, `keccak256Raw`, `ECIESEncryptor`
- **Notes**: `computeCommitment`, `computeOwner`, `computeNullifier`, `NoteManager`
- **View Keys**: `deriveViewKeySet`, `deriveScopedViewKey`, `encryptNoteData`, `decryptNoteData`
- **Denominations**: `isValidDenomination`, `closestDenomination`, `decomposeDenominations`
- **Health Factor**: `computeHealthFactor`, `isHealthy`
- **Storage**: `MemoryStorageAdapter`, `LocalStorageAdapter`
- **Types**: `Note`, `NoteStatus`, `OperationType`, `Protocol`, `PrivacyClientConfig`
- **Constants**: `TREE_DEPTH`, `CIRCUIT_IDS`, `ETH_DENOMINATIONS`, `STABLECOIN_DENOMINATIONS`

## Documentation

See [SDK Documentation](../../docs/SDK_DOCS.md) for full API reference.

## License

MIT
