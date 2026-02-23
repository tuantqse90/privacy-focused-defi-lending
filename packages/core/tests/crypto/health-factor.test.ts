import { describe, it, expect } from 'vitest';
import { computeHealthFactor, isHealthy } from '../../src/crypto/health-factor.js';
import { SCALE_FACTOR } from '../../src/constants.js';

// In the circuit convention:
// - amounts in wei (e.g., 100e18 for 100 tokens)
// - prices in 18-decimal fixed point (e.g., 2000e18 for $2000)
// - lt as fraction * SCALE_FACTOR (e.g., 80% = 8e17)
// Formula: collateral * priceC * lt >= debt * priceD * SCALE_FACTOR

const ETH = SCALE_FACTOR; // 1 token = 1e18 wei

describe('computeHealthFactor', () => {
  it('should return healthy for well-collateralized position', () => {
    // 100 ETH @ $2000, 50000 USDC debt @ $1, LT=80%
    // num = 100e18 * 2000e18 * 8e17 = 1.6e59
    // den = 50000e18 * 1e18 * 1e18 = 5e58 → HF ≈ 3.2
    const result = computeHealthFactor(
      100n * ETH,         // 100 ETH
      2000n * ETH,        // $2000 per ETH
      50000n * ETH,       // 50000 USDC debt
      1n * ETH,           // $1 per USDC
      (SCALE_FACTOR * 80n) / 100n, // 80% LT as fraction * 1e18
    );
    expect(result.isHealthy).toBe(true);
    expect(result.healthFactor).toBeGreaterThan(1);
  });

  it('should return unhealthy for under-collateralized position', () => {
    // 1 ETH @ $100, 200 USDC debt @ $1, LT=80%
    // num = 1e18 * 100e18 * 8e17 = 8e55
    // den = 200e18 * 1e18 * 1e18 = 2e56 → HF = 0.4
    const result = computeHealthFactor(
      1n * ETH,
      100n * ETH,
      200n * ETH,
      1n * ETH,
      (SCALE_FACTOR * 80n) / 100n,
    );
    expect(result.isHealthy).toBe(false);
    expect(result.healthFactor).toBeLessThan(1);
  });

  it('should return healthy with zero debt', () => {
    const result = computeHealthFactor(
      100n * ETH,
      2000n * ETH,
      0n,
      1n * ETH,
      (SCALE_FACTOR * 80n) / 100n,
    );
    expect(result.isHealthy).toBe(true);
    expect(result.healthFactor).toBe(Infinity);
  });

  it('should handle boundary case (exact 1.0 HF)', () => {
    // Design: collateral * priceC * lt == debt * priceD * SCALE_FACTOR
    // 125 * 1e18 * 1e18 * 8e17 == 100 * 1e18 * 1e18 * 1e18
    // LHS: 125 * 8e53 = 1e56
    // RHS: 100 * 1e54 = 1e56 ✓
    const result = computeHealthFactor(
      125n * ETH,
      1n * ETH,
      100n * ETH,
      1n * ETH,
      (SCALE_FACTOR * 80n) / 100n,
    );
    expect(result.isHealthy).toBe(true);
    expect(result.healthFactor).toBeCloseTo(1.0, 2);
  });

  it('should work with isHealthy shorthand', () => {
    const lt80 = (SCALE_FACTOR * 80n) / 100n;
    expect(isHealthy(100n * ETH, 2000n * ETH, 50000n * ETH, 1n * ETH, lt80)).toBe(true);
    expect(isHealthy(1n * ETH, 100n * ETH, 200n * ETH, 1n * ETH, lt80)).toBe(false);
  });
});
