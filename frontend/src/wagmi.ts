import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { type Chain } from 'viem';
import { http } from 'wagmi';

function getEnv(key: string, fallback: string): string {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    return (import.meta.env[key] as string) ?? fallback;
  }
  return fallback;
}

export const monad = {
  id: 143,
  name: 'Monad',
  nativeCurrency: { name: 'MON', symbol: 'MON', decimals: 18 },
  rpcUrls: {
    default: {
      http: [getEnv('VITE_RPC_URL', 'https://rpc.monad.xyz')],
    },
  },
  blockExplorers: {
    default: { name: 'Monad Explorer', url: 'https://explorer.monad.xyz' },
  },
} as const satisfies Chain;

export const monadTestnet = {
  id: 10143,
  name: 'Monad Testnet',
  nativeCurrency: { name: 'MON', symbol: 'MON', decimals: 18 },
  rpcUrls: {
    default: {
      http: [getEnv('VITE_TESTNET_RPC_URL', 'https://testnet-rpc.monad.xyz')],
    },
  },
  blockExplorers: {
    default: { name: 'Monad Testnet Explorer', url: 'https://testnet.monadexplorer.com' },
  },
  testnet: true,
} as const satisfies Chain;

export const wagmiConfig = getDefaultConfig({
  appName: 'ShadowLend',
  projectId: getEnv('VITE_WALLETCONNECT_PROJECT_ID', 'shadowlend-dev'),
  chains: [monad, monadTestnet],
  transports: {
    [monad.id]: http(monad.rpcUrls.default.http[0]),
    [monadTestnet.id]: http(monadTestnet.rpcUrls.default.http[0]),
  },
});
