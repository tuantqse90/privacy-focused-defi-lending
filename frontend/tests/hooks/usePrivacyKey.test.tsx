import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAccount, useWalletClient } from 'wagmi';
import { keccak256, toHex } from 'viem';
import { usePrivacyKey } from '../../src/hooks/usePrivacyKey.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('usePrivacyKey', () => {
  beforeEach(() => {
    // Mark test wallets as onboarding-completed so auto-derive is not suppressed
    useAppStore.setState({
      secretKey: '', walletAddress: null, currentPage: 'dashboard',
      txHistory: [], lastSyncedBlock: 0,
      onboardingCompleted: {
        ['0x' + '11'.repeat(20)]: true,
        ['0x' + '22'.repeat(20)]: true,
      },
      seenFeatures: {},
    });
    vi.mocked(useAccount).mockReturnValue({
      address: undefined,
      isConnected: false,
      chainId: undefined,
    } as any);
    vi.mocked(useWalletClient).mockReturnValue({
      data: undefined,
    } as any);
  });

  it('returns idle status when not connected', () => {
    const { result } = renderHook(() => usePrivacyKey());
    expect(result.current.status).toBe('idle');
    expect(result.current.isConnected).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('auto-derives key on connect', async () => {
    const mockSignMessage = vi.fn().mockResolvedValue('0xmocksignature');
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useWalletClient).mockReturnValue({
      data: { signMessage: mockSignMessage },
    } as any);

    const { result } = renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(result.current.status).toBe('derived');
    });

    expect(mockSignMessage).toHaveBeenCalledWith({
      message: expect.stringContaining('ShadowLend Privacy Key v1'),
      account: '0x' + '11'.repeat(20),
    });
    expect(useAppStore.getState().secretKey).toBeTruthy();
  });

  it('sets error on signature rejection', async () => {
    const mockSignMessage = vi.fn().mockRejectedValue(new Error('User rejected'));
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useWalletClient).mockReturnValue({
      data: { signMessage: mockSignMessage },
    } as any);

    const { result } = renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });

    expect(result.current.error).toBe('User rejected');
  });

  it('clears state on disconnect', async () => {
    const mockSignMessage = vi.fn().mockResolvedValue('0xmocksignature');
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useWalletClient).mockReturnValue({
      data: { signMessage: mockSignMessage },
    } as any);

    const { result, rerender } = renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(result.current.status).toBe('derived');
    });

    // Simulate disconnect
    vi.mocked(useAccount).mockReturnValue({
      address: undefined,
      isConnected: false,
      chainId: undefined,
    } as any);
    vi.mocked(useWalletClient).mockReturnValue({
      data: undefined,
    } as any);

    rerender();

    await waitFor(() => {
      expect(result.current.status).toBe('idle');
    });
    expect(result.current.isConnected).toBe(false);
  });

  it('does not re-derive for same wallet+chain', async () => {
    const mockSignMessage = vi.fn().mockResolvedValue('0xmocksignature');
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useWalletClient).mockReturnValue({
      data: { signMessage: mockSignMessage },
    } as any);

    const { result, rerender } = renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(result.current.status).toBe('derived');
    });

    // Rerender with same props
    rerender();

    // Should still be derived, sign called only once
    expect(mockSignMessage).toHaveBeenCalledTimes(1);
  });

  it('includes chain ID and address in sign message', async () => {
    const addr = '0x' + '22'.repeat(20);
    const mockSignMessage = vi.fn().mockResolvedValue('0xmocksignature');
    vi.mocked(useAccount).mockReturnValue({
      address: addr,
      isConnected: true,
      chainId: 10143,
    } as any);
    vi.mocked(useWalletClient).mockReturnValue({
      data: { signMessage: mockSignMessage },
    } as any);

    renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(mockSignMessage).toHaveBeenCalled();
    });

    const callArgs = mockSignMessage.mock.calls[0][0];
    expect(callArgs.message).toContain('Chain: 10143');
    expect(callArgs.message).toContain(`Address: ${addr}`);
  });

  it('exposes deriveKey for manual re-derivation', async () => {
    const mockSignMessage = vi.fn().mockResolvedValue('0xmocksig');
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useWalletClient).mockReturnValue({
      data: { signMessage: mockSignMessage },
    } as any);

    const { result } = renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(result.current.status).toBe('derived');
    });

    expect(typeof result.current.deriveKey).toBe('function');
  });
});
