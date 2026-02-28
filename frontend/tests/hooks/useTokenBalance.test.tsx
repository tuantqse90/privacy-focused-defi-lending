import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useAccount, useReadContract } from 'wagmi';
import { useTokenBalance } from '../../src/hooks/useTokenBalance.js';

describe('useTokenBalance', () => {
  beforeEach(() => {
    vi.mocked(useAccount).mockReturnValue({
      address: '0x' + '11'.repeat(20),
      isConnected: true,
      chainId: 143,
    } as any);
    vi.mocked(useReadContract).mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
    } as any);
  });

  it('returns undefined balance when loading', () => {
    vi.mocked(useReadContract).mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null,
    } as any);

    const { result } = renderHook(() =>
      useTokenBalance('0x' + 'aa'.repeat(20) as `0x${string}`, 'WETH'),
    );

    expect(result.current.balance).toBeUndefined();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.symbol).toBe('WETH');
  });

  it('returns balance when data is available', () => {
    vi.mocked(useReadContract).mockReturnValue({
      data: 1000000000000000000n,
      isLoading: false,
      error: null,
    } as any);

    const { result } = renderHook(() =>
      useTokenBalance('0x' + 'aa'.repeat(20) as `0x${string}`, 'WETH'),
    );

    expect(result.current.balance).toBe(1000000000000000000n);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.symbol).toBe('WETH');
  });

  it('passes correct symbol through', () => {
    const { result } = renderHook(() =>
      useTokenBalance('0x' + 'bb'.repeat(20) as `0x${string}`, 'USDC'),
    );

    expect(result.current.symbol).toBe('USDC');
  });

  it('calls useReadContract with balanceOf', () => {
    renderHook(() =>
      useTokenBalance('0x' + 'aa'.repeat(20) as `0x${string}`, 'WETH'),
    );

    expect(useReadContract).toHaveBeenCalledWith(
      expect.objectContaining({
        functionName: 'balanceOf',
      }),
    );
  });

  it('disables query when no token address', () => {
    renderHook(() => useTokenBalance(undefined, 'WETH'));

    expect(useReadContract).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({
          enabled: false,
        }),
      }),
    );
  });

  it('disables query when no wallet connected', () => {
    vi.mocked(useAccount).mockReturnValue({
      address: undefined,
      isConnected: false,
      chainId: undefined,
    } as any);

    renderHook(() =>
      useTokenBalance('0x' + 'aa'.repeat(20) as `0x${string}`, 'WETH'),
    );

    expect(useReadContract).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({
          enabled: false,
        }),
      }),
    );
  });
});
