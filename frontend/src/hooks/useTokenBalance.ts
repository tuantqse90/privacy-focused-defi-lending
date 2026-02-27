import { useAccount, useReadContract } from 'wagmi';
import { ERC20_ABI } from '@privacy-defi/sdk';

export interface UseTokenBalanceResult {
  balance: bigint | undefined;
  isLoading: boolean;
  symbol: string;
}

export function useTokenBalance(
  tokenAddress: `0x${string}` | undefined,
  symbol: string,
): UseTokenBalanceResult {
  const { address } = useAccount();

  const { data, isLoading } = useReadContract({
    address: tokenAddress,
    abi: ERC20_ABI,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    query: {
      enabled: !!tokenAddress && !!address,
    },
  });

  return {
    balance: data as bigint | undefined,
    isLoading,
    symbol,
  };
}
