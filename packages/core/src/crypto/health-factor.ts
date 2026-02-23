/**
 * Health factor computation matching circuits/lib/src/lib.nr assert_health_factor.
 *
 * HF = (collateral * priceCollateral * liquidationThreshold) / (debt * priceDebt * SCALE_FACTOR)
 *
 * A position is healthy if HF >= 1.0 (i.e., numerator >= denominator).
 * The circuit asserts: collateral * price_c * lt >= debt * price_d * SCALE_FACTOR
 */

import { SCALE_FACTOR } from '../constants.js';

/** Health factor result with both raw bigint and human-readable values. */
export interface HealthFactorResult {
  /** Raw numerator: collateral * priceCollateral * liquidationThreshold */
  numerator: bigint;
  /** Raw denominator: debt * priceDebt * SCALE_FACTOR */
  denominator: bigint;
  /** Health factor as a number (scaled to 4 decimals). Zero debt means Infinity. */
  healthFactor: number;
  /** Whether the position is healthy (HF >= 1.0). */
  isHealthy: boolean;
}

/**
 * Compute the health factor for a position.
 *
 * @param collateral - Collateral amount in wei
 * @param priceCollateral - Collateral price (18 decimals)
 * @param debt - Debt amount in wei
 * @param priceDebt - Debt price (18 decimals)
 * @param liquidationThreshold - LT in basis points (e.g., 8000 = 80%)
 * @returns Health factor result
 */
export function computeHealthFactor(
  collateral: bigint,
  priceCollateral: bigint,
  debt: bigint,
  priceDebt: bigint,
  liquidationThreshold: bigint,
): HealthFactorResult {
  if (debt === 0n) {
    return {
      numerator: collateral * priceCollateral * liquidationThreshold,
      denominator: 0n,
      healthFactor: Infinity,
      isHealthy: true,
    };
  }

  const numerator = collateral * priceCollateral * liquidationThreshold;
  const denominator = debt * priceDebt * SCALE_FACTOR;

  // HF = numerator / denominator, scaled to 4 decimal places
  const healthFactor = denominator > 0n
    ? Number((numerator * 10000n) / denominator) / 10000
    : Infinity;

  return {
    numerator,
    denominator,
    healthFactor,
    isHealthy: numerator >= denominator,
  };
}

/**
 * Check if a position is healthy.
 * Shorthand for computeHealthFactor(...).isHealthy.
 */
export function isHealthy(
  collateral: bigint,
  priceCollateral: bigint,
  debt: bigint,
  priceDebt: bigint,
  liquidationThreshold: bigint,
): boolean {
  return computeHealthFactor(collateral, priceCollateral, debt, priceDebt, liquidationThreshold).isHealthy;
}
