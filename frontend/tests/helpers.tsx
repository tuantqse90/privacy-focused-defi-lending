import React from 'react';
import { render } from '@testing-library/react';
import { PrivacyProvider } from '@privacy-defi/react';
import type { PrivacyClientConfig } from '@privacy-defi/sdk';
import { ToastProvider } from '../src/context/ToastContext.js';

const TEST_CONFIG: PrivacyClientConfig = {
  rpcUrl: 'http://localhost:8545',
  vaultAddress: '0x5FbDB2315678afecb367f032d93F642f64180aa3' as `0x${string}`,
  positionManagerAddress: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512' as `0x${string}`,
  relayerUrl: 'http://localhost:3001',
  indexerUrl: 'http://localhost:4000/graphql',
};

export function renderWithProviders(ui: React.ReactElement) {
  return render(
    <PrivacyProvider config={TEST_CONFIG}>
      <ToastProvider>
        {ui}
      </ToastProvider>
    </PrivacyProvider>,
  );
}

export { TEST_CONFIG };
