import { vi } from 'vitest';

// Default mock for @privacy-defi/sdk
vi.mock('@privacy-defi/sdk', () => ({
  PrivacyClient: class {
    async connect() {}
    get isConnected() { return true; }
    getNotes() { return []; }
    async syncNotes() {}
    async deposit() {
      return {
        txHash: '0x' as `0x${string}`,
        proof: '0xdeadbeef' as `0x${string}`,
        publicInputs: ['0x' + '00'.repeat(32)] as `0x${string}`[],
        commitment: '0x' + 'ab'.repeat(32) as `0x${string}`,
        newNote: {},
      };
    }
    async borrow() {
      return {
        txHash: '0x' as `0x${string}`,
        proof: '0xdeadbeef' as `0x${string}`,
        publicInputs: ['0x' + '00'.repeat(32)] as `0x${string}`[],
        newNote: {},
        nullifiedCommitment: '0x0',
      };
    }
    async repay() {
      return {
        txHash: '0x' as `0x${string}`,
        proof: '0xdeadbeef' as `0x${string}`,
        publicInputs: ['0x' + '00'.repeat(32)] as `0x${string}`[],
        newNote: {},
        nullifiedCommitment: '0x0',
      };
    }
    async withdraw() {
      return {
        txHash: '0x' as `0x${string}`,
        proof: '0xdeadbeef' as `0x${string}`,
        publicInputs: ['0x' + '00'.repeat(32)] as `0x${string}`[],
        nullifiedCommitment: '0x0',
      };
    }
    async liquidate() {
      return {
        txHash: '0x' as `0x${string}`,
        proof: '0xdeadbeef' as `0x${string}`,
        publicInputs: ['0x' + '00'.repeat(32)] as `0x${string}`[],
        nullifiedCommitment: '0x0',
      };
    }
    get viewKeyManager() { return null; }
  },
  MerkleTreeClient: class {
    async getLeafCount() { return 0; }
    async getEvents() { return []; }
  },
  NoteStatus: { Active: 'active', Spent: 'spent', Pending: 'pending' },
  computeHealthFactor: (c: bigint, pc: bigint, d: bigint, pd: bigint, lt: bigint) => {
    if (d === 0n) return { numerator: 0n, denominator: 0n, healthFactor: Infinity, isHealthy: true };
    const num = c * pc * lt;
    const den = d * pd * 1000000000000000000n;
    const hf = Number((num * 10000n) / den) / 10000;
    return { numerator: num, denominator: den, healthFactor: hf, isHealthy: num >= den };
  },
  PRIVACY_VAULT_ABI: [
    { type: 'function', name: 'deposit', inputs: [], outputs: [], stateMutability: 'nonpayable' },
    { type: 'function', name: 'borrow', inputs: [], outputs: [], stateMutability: 'nonpayable' },
    { type: 'function', name: 'repay', inputs: [], outputs: [], stateMutability: 'nonpayable' },
    { type: 'function', name: 'withdraw', inputs: [], outputs: [], stateMutability: 'nonpayable' },
  ],
  ERC20_ABI: [
    { type: 'function', name: 'approve', inputs: [], outputs: [], stateMutability: 'nonpayable' },
    { type: 'function', name: 'balanceOf', inputs: [{ name: 'account', type: 'address' }], outputs: [{ name: '', type: 'uint256' }], stateMutability: 'view' },
  ],
  AssetClass: { ETH: 'ETH', STABLECOIN: 'STABLECOIN', ERC20: 'ERC20' },
  ETH_DENOMINATIONS: [
    100000000000000000n,
    1000000000000000000n,
    10000000000000000000n,
    100000000000000000000n,
  ],
  STABLECOIN_DENOMINATIONS: [
    100000000n,
    1000000000n,
    10000000000n,
    100000000000n,
  ],
  ERC20_DENOMINATIONS: [
    100000000000000000n,
    1000000000000000000n,
    10000000000000000000n,
    100000000000000000000n,
  ],
  DENOMINATION_SETS: {
    ETH: [100000000000000000n, 1000000000000000000n, 10000000000000000000n, 100000000000000000000n],
    STABLECOIN: [100000000n, 1000000000n, 10000000000n, 100000000000n],
    ERC20: [100000000000000000n, 1000000000000000000n, 10000000000000000000n, 100000000000000000000n],
  },
  isValidDenomination: (amount: bigint, assetClass: string) => {
    const sets: Record<string, readonly bigint[]> = {
      ETH: [100000000000000000n, 1000000000000000000n, 10000000000000000000n, 100000000000000000000n],
      STABLECOIN: [100000000n, 1000000000n, 10000000000n, 100000000000n],
      ERC20: [100000000000000000n, 1000000000000000000n, 10000000000000000000n, 100000000000000000000n],
    };
    return (sets[assetClass] ?? []).includes(amount);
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
  const mockUseWalletClient = vi.fn(() => ({
    data: undefined as any,
  }));
  const mockUseDisconnect = vi.fn(() => ({
    disconnect: vi.fn(),
  }));
  const mockWriteContractAsync = vi.fn(async () => '0xmocktxhash' as `0x${string}`);
  const mockUseWriteContract = vi.fn(() => ({
    writeContractAsync: mockWriteContractAsync,
    data: undefined,
    isPending: false,
    error: null,
  }));
  const mockUseWaitForTransactionReceipt = vi.fn(() => ({
    data: undefined,
    isLoading: false,
    isSuccess: false,
    error: null,
  }));
  const mockUseReadContract = vi.fn(() => ({
    data: undefined,
    isLoading: false,
    error: null,
  }));
  return {
    useAccount: mockUseAccount,
    useSignMessage: mockUseSignMessage,
    useWalletClient: mockUseWalletClient,
    useDisconnect: mockUseDisconnect,
    useConnect: vi.fn(() => ({ connect: vi.fn(), connectors: [] })),
    useChainId: vi.fn(() => 143),
    useWriteContract: mockUseWriteContract,
    useWaitForTransactionReceipt: mockUseWaitForTransactionReceipt,
    useReadContract: mockUseReadContract,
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
