import type { PrivacyClientConfig } from '@privacy-defi/sdk';

export interface AppConfig {
  privacyClient: PrivacyClientConfig;
  indexerUrl: string;
  subgraphUrl: string;
}

function getEnv(key: string, fallback: string): string {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    return (import.meta.env[key] as string) ?? fallback;
  }
  return fallback;
}

function validateAddress(addr: string): `0x${string}` {
  if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
    throw new Error(`Invalid address: ${addr}`);
  }
  return addr as `0x${string}`;
}

export function getConfig(): AppConfig {
  const rpcUrl = getEnv('VITE_RPC_URL', 'http://localhost:8545');
  const vaultAddress = validateAddress(
    getEnv('VITE_VAULT_ADDRESS', '0x5FbDB2315678afecb367f032d93F642f64180aa3'),
  );
  const positionManagerAddress = validateAddress(
    getEnv('VITE_POSITION_MANAGER_ADDRESS', '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512'),
  );
  const relayerUrl = getEnv('VITE_RELAYER_URL', 'http://localhost:3001');
  const indexerUrl = getEnv('VITE_INDEXER_URL', 'http://localhost:4000/graphql');
  const subgraphUrl = getEnv('VITE_SUBGRAPH_URL', '');

  return {
    privacyClient: {
      rpcUrl,
      vaultAddress,
      positionManagerAddress,
      relayerUrl,
      indexerUrl,
    },
    indexerUrl,
    subgraphUrl,
  };
}

export const DEFAULT_CONFIG = getConfig();
