import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore, TX_HISTORY_MAX } from '../../src/store/useAppStore.js';

describe('useAppStore', () => {
  beforeEach(() => {
    // Reset Zustand store between tests
    useAppStore.setState({
      secretKey: '',
      currentPage: 'dashboard',
      txHistory: [],
      lastSyncedBlock: 0,
      onboardingCompleted: {},
      seenFeatures: {},
      language: 'en',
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

  it('deduplicates txHistory entries by txHash', () => {
    useAppStore.getState().addTx({
      type: 'deposit',
      txHash: '0xaaa',
      timestamp: 1000,
      status: 'confirmed',
    });
    useAppStore.getState().addTx({
      type: 'deposit',
      txHash: '0xaaa',
      timestamp: 2000,
      status: 'confirmed',
    });
    expect(useAppStore.getState().txHistory).toHaveLength(1);
  });

  it('manages lastSyncedBlock', () => {
    expect(useAppStore.getState().lastSyncedBlock).toBe(0);

    useAppStore.getState().setLastSyncedBlock(42);
    expect(useAppStore.getState().lastSyncedBlock).toBe(42);
  });

  it('defaults theme to dark', () => {
    expect(useAppStore.getState().theme).toBe('dark');
  });

  it('toggles theme between dark and light', () => {
    expect(useAppStore.getState().theme).toBe('dark');

    useAppStore.getState().toggleTheme();
    expect(useAppStore.getState().theme).toBe('light');

    useAppStore.getState().toggleTheme();
    expect(useAppStore.getState().theme).toBe('dark');
  });

  it('marks onboarding complete for an address', () => {
    expect(useAppStore.getState().onboardingCompleted).toEqual({});

    useAppStore.getState().markOnboardingComplete('0xAbC123');
    expect(useAppStore.getState().onboardingCompleted['0xabc123']).toBe(true);
  });

  it('marks feature as seen', () => {
    expect(useAppStore.getState().seenFeatures).toEqual({});

    useAppStore.getState().markFeatureSeen('denomination-selector');
    expect(useAppStore.getState().seenFeatures['denomination-selector']).toBe(true);
  });

  it('preserves existing onboarding state when marking new', () => {
    useAppStore.getState().markOnboardingComplete('0xaaa');
    useAppStore.getState().markOnboardingComplete('0xbbb');
    expect(useAppStore.getState().onboardingCompleted['0xaaa']).toBe(true);
    expect(useAppStore.getState().onboardingCompleted['0xbbb']).toBe(true);
  });

  it('defaults language to en', () => {
    expect(useAppStore.getState().language).toBe('en');
  });

  it('sets language', () => {
    useAppStore.getState().setLanguage('ja');
    expect(useAppStore.getState().language).toBe('ja');

    useAppStore.getState().setLanguage('ko');
    expect(useAppStore.getState().language).toBe('ko');
  });

  it('caps txHistory at TX_HISTORY_MAX entries', () => {
    for (let i = 0; i < 250; i++) {
      useAppStore.getState().addTx({
        type: 'deposit',
        txHash: `0x${i.toString(16).padStart(4, '0')}`,
        timestamp: i,
        status: 'confirmed',
      });
    }
    const history = useAppStore.getState().txHistory;
    expect(history).toHaveLength(TX_HISTORY_MAX);
    // Newest first
    expect(history[0].txHash).toBe(`0x${(249).toString(16).padStart(4, '0')}`);
  });
});
