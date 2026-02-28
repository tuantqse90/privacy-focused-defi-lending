import React from 'react';
import { useTokenBalance } from '../hooks/useTokenBalance.js';
import { formatAmount } from '../utils/format.js';

export interface TokenBalanceProps {
  tokenAddress: `0x${string}`;
  symbol: string;
  decimals?: number;
}

export function TokenBalance({ tokenAddress, symbol, decimals = 4 }: TokenBalanceProps) {
  const { balance, isLoading } = useTokenBalance(tokenAddress, symbol);

  return (
    <span className="font-mono text-sm" data-testid="token-balance">
      {isLoading ? (
        <span className="skeleton skeleton-inline" />
      ) : (
        <>
          {balance !== undefined ? formatAmount(balance, decimals) : '0'} {symbol}
        </>
      )}
    </span>
  );
}
