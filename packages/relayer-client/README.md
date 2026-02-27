# @privacy-defi/relayer-client

HTTP client for the ShadowLend privacy relayer — gasless transaction submission with retry logic.

## Install

```bash
pnpm add @privacy-defi/relayer-client
```

## Quick Start

```typescript
import { RelayerClient } from '@privacy-defi/relayer-client';

const relayer = new RelayerClient({
  url: 'https://relayer.shadowlend.io',
});

// Check relayer health
const health = await relayer.health();

// Estimate fee for a relay operation
const fee = await relayer.estimateFee('deposit');

// Submit a relay request (gasless)
const response = await relayer.relay({
  proof: proofBytes,
  publicInputs: inputs,
  circuitType: 'deposit',
});

// Poll for transaction status
const status = await relayer.getStatus(response.txHash);
```

## Key Exports

- **RelayerClient** — HTTP client with health checks, fee estimation, relay submission, status polling
- **withRetry** — Generic retry wrapper with exponential backoff
- **Types**: `RelayRequestWire`, `RelayResponseWire`, `TxStatusResponseWire`, `FeeEstimateResponseWire`

## Documentation

See [SDK Documentation](../../docs/SDK_DOCS.md) for full API reference.

## License

MIT
