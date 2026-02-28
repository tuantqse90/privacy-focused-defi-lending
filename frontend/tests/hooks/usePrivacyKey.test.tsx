import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAccount, useSignMessage } from 'wagmi';
import { keccak256, toHex } from 'viem';
import { usePrivacyKey } from '../../src/hooks/usePrivacyKey.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('usePrivacyKey', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '', walletAddress: null, currentPage: 'dashboard', txHistory: [], lastSyncedBlock: 0 });
    vi.mocked(useAccount).mockReturnValue({
      address: undefined,
      isConnected: false,
      chainId: undefined,
    } as any);
    vi.mocked(useSignMessage).mockReturnValue({
      signMessageAsync: vi.fn(),
    } as any);
  });

  it('returns idle status when not connected', () => {
    const { result } = renderHook(() => usePrivacyKey());
    expect(result.current.status).toBe('idle');
    expect(result.current.isConnected).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('auto-derives key on connect', async () => {
    const mockSign = vi.fn().mockResolvedValue('0xmocksignature');
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useSignMessage).mockReturnValue({
      signMessageAsync: mockSign,
    } as any);

    const { result } = renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(result.current.status).toBe('derived');
    });

    expect(mockSign).toHaveBeenCalledWith({
      message: expect.stringContaining('ShadowLend Privacy Key v1'),
    });
    expect(useAppStore.getState().secretKey).toBeTruthy();
  });

  it('sets error on signature rejection', async () => {
    const mockSign = vi.fn().mockRejectedValue(new Error('User rejected'));
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useSignMessage).mockReturnValue({
      signMessageAsync: mockSign,
    } as any);

    const { result } = renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(result.current.status).toBe('error');
    });

    expect(result.current.error).toBe('User rejected');
  });

  it('clears state on disconnect', async () => {
    const mockSign = vi.fn().mockResolvedValue('0xmocksignature');
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useSignMessage).mockReturnValue({
      signMessageAsync: mockSign,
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

    rerender();

    await waitFor(() => {
      expect(result.current.status).toBe('idle');
    });
    expect(result.current.isConnected).toBe(false);
  });

  it('does not re-derive for same wallet+chain', async () => {
    const mockSign = vi.fn().mockResolvedValue('0xmocksignature');
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useSignMessage).mockReturnValue({
      signMessageAsync: mockSign,
    } as any);

    const { result, rerender } = renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(result.current.status).toBe('derived');
    });

    // Rerender with same props
    rerender();

    // Should still be derived, sign called only once
    expect(mockSign).toHaveBeenCalledTimes(1);
  });

  it('includes chain ID and address in sign message', async () => {
    const addr = '0x' + '22'.repeat(20);
    const mockSign = vi.fn().mockResolvedValue('0xmocksignature');
    vi.mocked(useAccount).mockReturnValue({
      address: addr,
      isConnected: true,
      chainId: 10143,
    } as any);
    vi.mocked(useSignMessage).mockReturnValue({
      signMessageAsync: mockSign,
    } as any);

    renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(mockSign).toHaveBeenCalled();
    });

    const callArgs = mockSign.mock.calls[0][0];
    expect(callArgs.message).toContain('Chain: 10143');
    expect(callArgs.message).toContain(`Address: ${addr}`);
  });

  it('exposes deriveKey for manual re-derivation', async () => {
    const mockSign = vi.fn().mockResolvedValue('0xmocksig');
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useSignMessage).mockReturnValue({
      signMessageAsync: mockSign,
    } as any);

    const { result } = renderHook(() => usePrivacyKey());

    await waitFor(() => {
      expect(result.current.status).toBe('derived');
    });

    expect(typeof result.current.deriveKey).toBe('function');
  });
});
