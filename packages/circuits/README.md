# @privacy-defi/circuits

ZK circuit interface and proof generation for ShadowLend — deposit, borrow, repay, withdraw, liquidate.

## Install

```bash
pnpm add @privacy-defi/circuits
```

## Quick Start

```typescript
import { ProofGenerator, getCircuitInfo } from '@privacy-defi/circuits';

// Get circuit metadata
const info = getCircuitInfo('deposit');
console.log(info.publicInputCount); // 4

// Generate a ZK proof
const prover = new ProofGenerator();
const { proof, publicInputs } = await prover.prove('deposit', {
  secretKey: 123n,
  amount: 1000000000000000000n,
  asset: '0x...',
  secret: 456n,
  merkleRoot: rootHash,
});
```

## Key Exports

- **ProofGenerator** — Main proof generation class for all 5 circuit types
- **WorkerProofGenerator** — Web Worker-based prover for non-blocking UI
- **CIRCUIT_METADATA** — Gate counts, public input counts, estimated proving times
- **getCircuitInfo** — Look up circuit metadata by name
- **Utilities**: `bigintToHex`, `hexToBigint`, `formatPublicInputs`, `serializeProofInput`

## Supported Circuits

| Circuit | Public Inputs | Description |
|---------|--------------|-------------|
| deposit | 4 | Deposit assets into the privacy pool |
| borrow | 11 | Borrow against private collateral |
| repay | 7 | Repay a private loan |
| withdraw | 12 | Withdraw assets from the privacy pool |
| liquidate | 12 | Liquidate an unhealthy position |

## Documentation

See [SDK Documentation](../../docs/SDK_DOCS.md) for full API reference.

## License

MIT
