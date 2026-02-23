import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('useAppStore', () => {
  beforeEach(() => {
    // Reset Zustand store between tests
    useAppStore.setState({
      secretKey: '',
      currentPage: 'dashboard',
      txHistory: [],
    });
  });

  it('sets and clears secret key', () => {
    useAppStore.getState().setSecretKey('0xabc');
    expect(useAppStore.getState().secretKey).toBe('0xabc');

    useAppStore.getState().clearSecretKey();
    expect(useAppStore.getState().secretKey).toBe('');
  });

  it('navigates between pages', () => {
    expect(useAppStore.getState().currentPage).toBe('dashboard');

    useAppStore.getState().setPage('deposit');
    expect(useAppStore.getState().currentPage).toBe('deposit');

    useAppStore.getState().setPage('settings');
    expect(useAppStore.getState().currentPage).toBe('settings');
  });

  it('manages transaction history', () => {
    expect(useAppStore.getState().txHistory).toHaveLength(0);

    useAppStore.getState().addTx({
      type: 'deposit',
      txHash: '0xaaa',
      timestamp: 1000,
      status: 'pending',
    });
    expect(useAppStore.getState().txHistory).toHaveLength(1);
    expect(useAppStore.getState().txHistory[0].status).toBe('pending');

    useAppStore.getState().updateTxStatus('0xaaa', 'confirmed');
    expect(useAppStore.getState().txHistory[0].status).toBe('confirmed');
  });
});
