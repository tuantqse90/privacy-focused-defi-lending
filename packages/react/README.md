# @privacy-defi/react

React hooks and context provider for ShadowLend — usePrivacy, useNotes, useProof, PrivacyProvider.

## Install

```bash
pnpm add @privacy-defi/react
```

## Quick Start

```tsx
import { PrivacyProvider, useDeposit, useNotes } from '@privacy-defi/react';

// Wrap your app with the provider
function App() {
  return (
    <PrivacyProvider config={{ rpcUrl: '...', vaultAddress: '...' }}>
      <DepositForm />
    </PrivacyProvider>
  );
}

// Use hooks in your components
function DepositForm() {
  const { deposit, isLoading, error } = useDeposit();
  const { notes, refresh } = useNotes();

  const handleDeposit = async () => {
    await deposit({ asset: '0x...', amount: 1000000000000000000n });
    refresh();
  };

  return <button onClick={handleDeposit} disabled={isLoading}>Deposit</button>;
}
```

## Key Exports

- **PrivacyProvider** — Context provider, wraps your app with SDK client
- **usePrivacyClient** — Access the underlying `PrivacyClient` instance
- **useNotes** — List, filter, and refresh user notes
- **useDeposit** — Deposit hook with loading/error state
- **useBorrow** — Borrow hook with loading/error state
- **useRepay** — Repay hook with loading/error state
- **useWithdraw** — Withdraw hook with loading/error state
- **useHealthFactor** — Monitor position health factor
- **useAnonymitySet** — Query anonymity set size and strength
- **useProofProgress** — Track ZK proof generation progress

## Documentation

See [SDK Documentation](../../docs/SDK_DOCS.md) for full API reference.

## License

MIT
