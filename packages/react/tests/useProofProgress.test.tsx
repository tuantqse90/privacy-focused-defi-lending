import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useProofProgress } from '../src/hooks/useProofProgress.js';

describe('useProofProgress', () => {
  it('starts with idle state', () => {
    const { result } = renderHook(() => useProofProgress());
    expect(result.current.isProving).toBe(false);
    expect(result.current.progress).toBeNull();
    expect(result.current.activeCircuit).toBeNull();
    expect(result.current.estimatedTimeRemaining).toBeNull();
  });

  it('tracks proof progress via callback', () => {
    const { result } = renderHook(() => useProofProgress());

    let callback: ReturnType<typeof result.current.createProgressCallback>;
    act(() => {
      callback = result.current.createProgressCallback();
    });

    act(() => {
      callback({ stage: 'preparing', percent: 0 });
    });
    expect(result.current.isProving).toBe(true);
    expect(result.current.progress?.stage).toBe('preparing');
    expect(result.current.progress?.percent).toBe(0);

    act(() => {
      callback({ stage: 'proving', percent: 50, circuitId: 1, estimatedTimeMs: 3000 });
    });
    expect(result.current.isProving).toBe(true);
    expect(result.current.progress?.stage).toBe('proving');
    expect(result.current.activeCircuit).toBe(1);
    expect(result.current.estimatedTimeRemaining).toBe(3000);

    act(() => {
      callback({ stage: 'done', percent: 100 });
    });
    expect(result.current.isProving).toBe(false);
    expect(result.current.progress?.stage).toBe('done');
  });

  it('resets progress state', () => {
    const { result } = renderHook(() => useProofProgress());

    let callback: ReturnType<typeof result.current.createProgressCallback>;
    act(() => {
      callback = result.current.createProgressCallback();
    });
    act(() => {
      callback({ stage: 'proving', percent: 50, circuitId: 2 });
    });
    expect(result.current.isProving).toBe(true);

    act(() => {
      result.current.resetProgress();
    });
    expect(result.current.isProving).toBe(false);
    expect(result.current.progress).toBeNull();
    expect(result.current.activeCircuit).toBeNull();
  });

  it('createProgressCallback returns stable function', () => {
    const { result } = renderHook(() => useProofProgress());
    const cb1 = result.current.createProgressCallback;
    const cb2 = result.current.createProgressCallback;
    expect(cb1).toBe(cb2);
  });
});
