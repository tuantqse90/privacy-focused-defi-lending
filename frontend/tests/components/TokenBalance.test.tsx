import '../../tests/setup.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

let mockBalance: bigint | undefined = undefined;
let mockIsLoading = false;

vi.mock('../../src/hooks/useTokenBalance.js', () => ({
  useTokenBalance: () => ({ balance: mockBalance, isLoading: mockIsLoading }),
}));

import { TokenBalance } from '../../src/components/TokenBalance.js';

describe('TokenBalance', () => {
  it('shows skeleton when loading', () => {
    mockIsLoading = true;
    mockBalance = undefined;
    render(<TokenBalance tokenAddress={'0x' + 'aa'.repeat(20) as `0x${string}`} symbol="WETH" />);
    const el = screen.getByTestId('token-balance');
    expect(el.querySelector('.skeleton')).toBeDefined();
  });

  it('shows formatted balance with symbol', () => {
    mockIsLoading = false;
    mockBalance = 1500000000000000000n;
    render(<TokenBalance tokenAddress={'0x' + 'aa'.repeat(20) as `0x${string}`} symbol="WETH" />);
    expect(screen.getByTestId('token-balance').textContent).toContain('1.5');
    expect(screen.getByTestId('token-balance').textContent).toContain('WETH');
  });

  it('shows 0 when balance is undefined', () => {
    mockIsLoading = false;
    mockBalance = undefined;
    render(<TokenBalance tokenAddress={'0x' + 'aa'.repeat(20) as `0x${string}`} symbol="USDC" />);
    expect(screen.getByTestId('token-balance').textContent).toContain('0');
    expect(screen.getByTestId('token-balance').textContent).toContain('USDC');
  });
});
