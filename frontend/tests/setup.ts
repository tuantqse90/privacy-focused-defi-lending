import { vi } from 'vitest';

// Default mock for @privacy-defi/sdk
vi.mock('@privacy-defi/sdk', () => ({
  PrivacyClient: class {
    async connect() {}
    get isConnected() { return true; }
    getNotes() { return []; }
    async deposit() { return { txHash: '0xmock', newNote: {} }; }
    async borrow() { return { txHash: '0xmock', newNote: {}, nullifiedCommitment: '0x0' }; }
    async repay() { return { txHash: '0xmock', newNote: {}, nullifiedCommitment: '0x0' }; }
    async withdraw() { return { txHash: '0xmock', nullifiedCommitment: '0x0' }; }
  },
  MerkleTreeClient: class {
    async getLeafCount() { return 0; }
  },
  NoteStatus: { Active: 'active', Spent: 'spent', Pending: 'pending' },
  computeHealthFactor: (c: bigint, pc: bigint, d: bigint, pd: bigint, lt: bigint) => {
    if (d === 0n) return { numerator: 0n, denominator: 0n, healthFactor: Infinity, isHealthy: true };
    const num = c * pc * lt;
    const den = d * pd * 1000000000000000000n;
    const hf = Number((num * 10000n) / den) / 10000;
    return { numerator: num, denominator: den, healthFactor: hf, isHealthy: num >= den };
  },
}));

// Mock wagmi
vi.mock('wagmi', () => {
  const mockUseAccount = vi.fn(() => ({
    address: undefined as string | undefined,
    isConnected: false,
    chainId: undefined as number | undefined,
  }));
  const mockUseSignMessage = vi.fn(() => ({
    signMessageAsync: vi.fn(),
  }));
  const mockUseDisconnect = vi.fn(() => ({
    disconnect: vi.fn(),
  }));
  return {
    useAccount: mockUseAccount,
    useSignMessage: mockUseSignMessage,
    useDisconnect: mockUseDisconnect,
    useConnect: vi.fn(() => ({ connect: vi.fn(), connectors: [] })),
    useChainId: vi.fn(() => 143),
    WagmiProvider: ({ children }: { children: React.ReactNode }) => children,
    createConfig: vi.fn(),
    http: vi.fn(),
  };
});

// Mock @rainbow-me/rainbowkit
vi.mock('@rainbow-me/rainbowkit', () => {
  const ConnectButton = () => null;
  ConnectButton.Custom = ({ children }: { children: (props: any) => React.ReactNode }) =>
    children({
      account: undefined,
      chain: undefined,
      openAccountModal: vi.fn(),
      openChainModal: vi.fn(),
      openConnectModal: vi.fn(),
      mounted: true,
    });
  return {
    ConnectButton,
    RainbowKitProvider: ({ children }: { children: React.ReactNode }) => children,
    darkTheme: vi.fn(() => ({})),
    getDefaultConfig: vi.fn(() => ({})),
  };
});

// Mock @tanstack/react-query
vi.mock('@tanstack/react-query', () => ({
  QueryClient: class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// Mock viem
vi.mock('viem', () => ({
  keccak256: vi.fn((data: string) => '0x' + 'ab'.repeat(32)),
  toHex: vi.fn((data: string) => data),
}));

// Mock wagmi config
vi.mock('../src/wagmi.js', () => ({
  wagmiConfig: {},
  monad: { id: 143, name: 'Monad' },
  monadTestnet: { id: 10143, name: 'Monad Testnet' },
}));
