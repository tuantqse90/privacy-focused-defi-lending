# @privacy-defi/sdk

Full SDK for ShadowLend privacy-preserving DeFi lending — client, Merkle tree, notes, proofs.

This is the main entry point for integrating with ShadowLend. It re-exports everything from `@privacy-defi/core`, `@privacy-defi/circuits`, and `@privacy-defi/relayer-client`.

## Install

```bash
pnpm add @privacy-defi/sdk
```

## Quick Start

```typescript
import { PrivacyClient, MerkleTreeClient } from '@privacy-defi/sdk';

const client = new PrivacyClient({
  rpcUrl: 'https://rpc.monad.xyz',
  vaultAddress: '0x...',
  positionManagerAddress: '0x...',
  relayerUrl: 'https://relayer.shadowlend.io',
});

// Deposit 1 ETH privately
const result = await client.deposit({
  asset: '0x...',
  amount: 1000000000000000000n,
});

// Borrow against private collateral
const borrowResult = await client.borrow({
  collateralNoteIndex: 0,
  borrowAmount: 500000000n,
  borrowAsset: '0x...',
});

// Query Merkle tree state
const merkle = new MerkleTreeClient(positionManagerAddress, publicClient);
const root = await merkle.getRoot();
```

## Key Exports

- **PrivacyClient** — High-level client for deposit, borrow, repay, withdraw operations
- **MerkleTreeClient** — Query Merkle tree root, paths, and leaf data
- **VaultClient** — Low-level vault contract interaction
- **PositionManagerClient** — Low-level position manager interaction
- **Contract ABIs**: `PRIVACY_VAULT_ABI`, `POSITION_MANAGER_ABI`, `RELAYER_ABI`, `ERC20_ABI`
- **Chains**: `monad`, `monadMainnet`
- All exports from `@privacy-defi/core`, `@privacy-defi/circuits`, `@privacy-defi/relayer-client`

## Documentation

See [SDK Documentation](../../docs/SDK_DOCS.md) for full API reference.

## License

MIT
