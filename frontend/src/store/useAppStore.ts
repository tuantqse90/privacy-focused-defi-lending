import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Page = 'dashboard' | 'deposit' | 'borrow' | 'repay' | 'withdraw' | 'explorer' | 'docs' | 'settings';

export interface TxHistoryEntry {
  type: string;
  txHash: string;
  timestamp: number;
  status: 'pending' | 'confirmed' | 'failed';
}

export const TX_HISTORY_MAX = 200;

export type Theme = 'dark' | 'light';

export interface AppState {
  secretKey: string;
  walletAddress: string | null;
  currentPage: Page;
  txHistory: TxHistoryEntry[];
  lastSyncedBlock: number;
  theme: Theme;
  sidebarCollapsed: boolean;
  /** Tracks which wallet addresses have completed onboarding. */
  onboardingCompleted: Record<string, boolean>;
  /** Tracks which feature highlights have been seen. */
  seenFeatures: Record<string, boolean>;
  /** Preferred display language (persisted). */
  language: string;
  setSecretKey: (key: string) => void;
  clearSecretKey: () => void;
  setWalletAddress: (address: string) => void;
  clearWallet: () => void;
  setPage: (page: Page) => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  addTx: (entry: TxHistoryEntry) => void;
  updateTxStatus: (txHash: string, status: TxHistoryEntry['status']) => void;
  setLastSyncedBlock: (block: number) => void;
  markOnboardingComplete: (address: string) => void;
  markFeatureSeen: (featureId: string) => void;
  setLanguage: (lang: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      secretKey: '',
      walletAddress: null,
      currentPage: 'dashboard',
      txHistory: [],
      lastSyncedBlock: 0,
      theme: 'dark',
      sidebarCollapsed: false,
      onboardingCompleted: {},
      seenFeatures: {},
      language: 'en',

      setSecretKey: (key: string) => set({ secretKey: key }),
      clearSecretKey: () => set({ secretKey: '' }),
      setWalletAddress: (address: string) => set({ walletAddress: address }),
      clearWallet: () => set({ secretKey: '', walletAddress: null }),
      setPage: (page: Page) => set({ currentPage: page }),
      toggleTheme: () => set((state) => ({ theme: state.theme === 'dark' ? 'light' : 'dark' })),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

      addTx: (entry: TxHistoryEntry) =>
        set((state) => ({
          txHistory: state.txHistory.some((tx) => tx.txHash === entry.txHash)
            ? state.txHistory
            : [entry, ...state.txHistory].slice(0, TX_HISTORY_MAX),
        })),

      updateTxStatus: (txHash: string, status: TxHistoryEntry['status']) =>
        set((state) => ({
          txHistory: state.txHistory.map((tx) =>
            tx.txHash === txHash ? { ...tx, status } : tx,
          ),
        })),

      setLastSyncedBlock: (block: number) => set({ lastSyncedBlock: block }),

      markOnboardingComplete: (address: string) =>
        set((state) => ({
          onboardingCompleted: { ...state.onboardingCompleted, [address.toLowerCase()]: true },
        })),

      markFeatureSeen: (featureId: string) =>
        set((state) => ({
          seenFeatures: { ...state.seenFeatures, [featureId]: true },
        })),

      setLanguage: (lang: string) => set({ language: lang }),
    }),
    {
      name: 'privacy-defi-app',
      partialize: (state) => ({
        txHistory: state.txHistory,
        lastSyncedBlock: state.lastSyncedBlock,
        theme: state.theme,
        onboardingCompleted: state.onboardingCompleted,
        seenFeatures: state.seenFeatures,
        language: state.language,
      }),
    },
  ),
);
