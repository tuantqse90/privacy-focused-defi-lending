import { create } from 'zustand';

export type Page = 'dashboard' | 'deposit' | 'borrow' | 'repay' | 'withdraw' | 'settings';

export interface TxHistoryEntry {
  type: string;
  txHash: string;
  timestamp: number;
  status: 'pending' | 'confirmed' | 'failed';
}

export interface AppState {
  secretKey: string;
  walletAddress: string | null;
  currentPage: Page;
  txHistory: TxHistoryEntry[];
  setSecretKey: (key: string) => void;
  clearSecretKey: () => void;
  setWalletAddress: (address: string) => void;
  clearWallet: () => void;
  setPage: (page: Page) => void;
  addTx: (entry: TxHistoryEntry) => void;
  updateTxStatus: (txHash: string, status: TxHistoryEntry['status']) => void;
}

export const useAppStore = create<AppState>((set) => ({
  secretKey: '',
  walletAddress: null,
  currentPage: 'dashboard',
  txHistory: [],

  setSecretKey: (key: string) => set({ secretKey: key }),
  clearSecretKey: () => set({ secretKey: '' }),
  setWalletAddress: (address: string) => set({ walletAddress: address }),
  clearWallet: () => set({ secretKey: '', walletAddress: null }),
  setPage: (page: Page) => set({ currentPage: page }),

  addTx: (entry: TxHistoryEntry) =>
    set((state) => ({ txHistory: [entry, ...state.txHistory] })),

  updateTxStatus: (txHash: string, status: TxHistoryEntry['status']) =>
    set((state) => ({
      txHistory: state.txHistory.map((tx) =>
        tx.txHash === txHash ? { ...tx, status } : tx,
      ),
    })),
}));
