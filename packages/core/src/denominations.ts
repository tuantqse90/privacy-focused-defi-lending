/**
 * Denomination sets for privacy-preserving deposits.
 *
 * Fixed denominations ensure that many depositors use identical amounts,
 * creating anonymity sets where deposit→withdrawal linkage is infeasible.
 */

/** Asset class determines which denomination tiers apply. */
export enum AssetClass {
  /** ETH/WETH (18 decimals) */
  ETH = 'ETH',
  /** Stablecoins like USDC/USDT (6 decimals) */
  STABLECOIN = 'STABLECOIN',
  /** General ERC-20 tokens (18 decimals) */
  ERC20 = 'ERC20',
}

/** ETH/WETH denomination tiers: 0.1, 1, 10, 100 ETH (18 decimals). */
export const ETH_DENOMINATIONS: readonly bigint[] = [
  100000000000000000n,   // 0.1 ETH
  1000000000000000000n,  // 1 ETH
  10000000000000000000n, // 10 ETH
  100000000000000000000n, // 100 ETH
] as const;

/** Stablecoin denomination tiers: 100, 1000, 10000, 100000 (6 decimals). */
export const STABLECOIN_DENOMINATIONS: readonly bigint[] = [
  100000000n,     // 100 USDC/USDT
  1000000000n,    // 1,000 USDC/USDT
  10000000000n,   // 10,000 USDC/USDT
  100000000000n,  // 100,000 USDC/USDT
] as const;

/** General ERC-20 denomination tiers: 0.1, 1, 10, 100 tokens (18 decimals). */
export const ERC20_DENOMINATIONS: readonly bigint[] = [
  100000000000000000n,   // 0.1 tokens
  1000000000000000000n,  // 1 token
  10000000000000000000n, // 10 tokens
  100000000000000000000n, // 100 tokens
] as const;

/** Map from asset class to its denomination set. */
export const DENOMINATION_SETS: Record<AssetClass, readonly bigint[]> = {
  [AssetClass.ETH]: ETH_DENOMINATIONS,
  [AssetClass.STABLECOIN]: STABLECOIN_DENOMINATIONS,
  [AssetClass.ERC20]: ERC20_DENOMINATIONS,
};

/**
 * Checks whether an amount matches an allowed denomination for the given asset class.
 */
export function isValidDenomination(amount: bigint, assetClass: AssetClass): boolean {
  return DENOMINATION_SETS[assetClass].includes(amount);
}

/**
 * Returns the closest valid denomination for the given amount and asset class.
 * Returns `null` if no denominations exist for the asset class.
 */
export function closestDenomination(amount: bigint, assetClass: AssetClass): bigint | null {
  const denoms = DENOMINATION_SETS[assetClass];
  if (denoms.length === 0) return null;

  let closest = denoms[0];
  let minDiff = amount >= closest ? amount - closest : closest - amount;

  for (let i = 1; i < denoms.length; i++) {
    const diff = amount >= denoms[i] ? amount - denoms[i] : denoms[i] - amount;
    if (diff < minDiff) {
      minDiff = diff;
      closest = denoms[i];
    }
  }

  return closest;
}

/**
 * Decomposes an amount into the fewest number of valid denomination deposits.
 *
 * Uses a greedy algorithm (largest denomination first).
 * Returns `null` if the amount cannot be exactly represented by the available denominations.
 *
 * @example
 * decomposeDenominations(11_100000000000000000n, AssetClass.ETH)
 * // → [10000000000000000000n, 1000000000000000000n, 100000000000000000n]
 * // (10 ETH + 1 ETH + 0.1 ETH)
 */
export function decomposeDenominations(
  amount: bigint,
  assetClass: AssetClass,
): bigint[] | null {
  const denoms = [...DENOMINATION_SETS[assetClass]].sort((a, b) => (b > a ? 1 : b < a ? -1 : 0));
  const result: bigint[] = [];
  let remaining = amount;

  for (const denom of denoms) {
    while (remaining >= denom) {
      result.push(denom);
      remaining -= denom;
    }
  }

  return remaining === 0n ? result : null;
}
