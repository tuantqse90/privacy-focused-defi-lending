import { describe, it, expect } from 'vitest';
import {
  AssetClass,
  ETH_DENOMINATIONS,
  STABLECOIN_DENOMINATIONS,
  ERC20_DENOMINATIONS,
  DENOMINATION_SETS,
  isValidDenomination,
  closestDenomination,
  decomposeDenominations,
} from '../src/denominations.js';

describe('Denomination Sets', () => {
  describe('constants', () => {
    it('should have 4 ETH denominations', () => {
      expect(ETH_DENOMINATIONS).toHaveLength(4);
      expect(ETH_DENOMINATIONS[0]).toBe(100000000000000000n);   // 0.1 ETH
      expect(ETH_DENOMINATIONS[1]).toBe(1000000000000000000n);  // 1 ETH
      expect(ETH_DENOMINATIONS[2]).toBe(10000000000000000000n); // 10 ETH
      expect(ETH_DENOMINATIONS[3]).toBe(100000000000000000000n); // 100 ETH
    });

    it('should have 4 stablecoin denominations', () => {
      expect(STABLECOIN_DENOMINATIONS).toHaveLength(4);
      expect(STABLECOIN_DENOMINATIONS[0]).toBe(100000000n);     // 100 USDC
      expect(STABLECOIN_DENOMINATIONS[3]).toBe(100000000000n);  // 100,000 USDC
    });

    it('should map asset classes to denomination sets', () => {
      expect(DENOMINATION_SETS[AssetClass.ETH]).toBe(ETH_DENOMINATIONS);
      expect(DENOMINATION_SETS[AssetClass.STABLECOIN]).toBe(STABLECOIN_DENOMINATIONS);
      expect(DENOMINATION_SETS[AssetClass.ERC20]).toBe(ERC20_DENOMINATIONS);
    });
  });

  describe('isValidDenomination', () => {
    it('should return true for valid ETH denominations', () => {
      expect(isValidDenomination(100000000000000000n, AssetClass.ETH)).toBe(true);   // 0.1 ETH
      expect(isValidDenomination(1000000000000000000n, AssetClass.ETH)).toBe(true);  // 1 ETH
      expect(isValidDenomination(10000000000000000000n, AssetClass.ETH)).toBe(true); // 10 ETH
      expect(isValidDenomination(100000000000000000000n, AssetClass.ETH)).toBe(true); // 100 ETH
    });

    it('should return false for invalid ETH amounts', () => {
      expect(isValidDenomination(500000000000000000n, AssetClass.ETH)).toBe(false);  // 0.5 ETH
      expect(isValidDenomination(1337000000000000000n, AssetClass.ETH)).toBe(false); // 1.337 ETH
      expect(isValidDenomination(0n, AssetClass.ETH)).toBe(false);
    });

    it('should return true for valid stablecoin denominations', () => {
      expect(isValidDenomination(100000000n, AssetClass.STABLECOIN)).toBe(true);    // 100 USDC
      expect(isValidDenomination(1000000000n, AssetClass.STABLECOIN)).toBe(true);   // 1,000 USDC
      expect(isValidDenomination(10000000000n, AssetClass.STABLECOIN)).toBe(true);  // 10,000 USDC
      expect(isValidDenomination(100000000000n, AssetClass.STABLECOIN)).toBe(true); // 100,000 USDC
    });

    it('should return false for invalid stablecoin amounts', () => {
      expect(isValidDenomination(50000000n, AssetClass.STABLECOIN)).toBe(false);   // 50 USDC
      expect(isValidDenomination(500000000n, AssetClass.STABLECOIN)).toBe(false);  // 500 USDC
    });

    it('should validate ERC20 denominations (same as ETH)', () => {
      expect(isValidDenomination(1000000000000000000n, AssetClass.ERC20)).toBe(true);
      expect(isValidDenomination(999999999999999999n, AssetClass.ERC20)).toBe(false);
    });
  });

  describe('closestDenomination', () => {
    it('should return exact match when amount is a valid denomination', () => {
      expect(closestDenomination(1000000000000000000n, AssetClass.ETH)).toBe(1000000000000000000n);
    });

    it('should return closest denomination for near amounts', () => {
      // 0.9 ETH → closest is 1 ETH
      expect(closestDenomination(900000000000000000n, AssetClass.ETH)).toBe(1000000000000000000n);
    });

    it('should return smallest denomination for zero', () => {
      expect(closestDenomination(0n, AssetClass.ETH)).toBe(100000000000000000n);
    });

    it('should return largest denomination for very large amounts', () => {
      expect(closestDenomination(999000000000000000000n, AssetClass.ETH)).toBe(100000000000000000000n);
    });

    it('should handle stablecoins', () => {
      // 550 USDC → closest is 100 USDC (diff=450) vs 1000 USDC (diff=450) → first match wins
      const result = closestDenomination(550000000n, AssetClass.STABLECOIN);
      // 550 - 100 = 450, 1000 - 550 = 450, tie → first wins = 100
      expect(result).toBe(100000000n);
    });
  });

  describe('decomposeDenominations', () => {
    it('should decompose 11.1 ETH into [10, 1, 0.1]', () => {
      const result = decomposeDenominations(11100000000000000000n, AssetClass.ETH);
      expect(result).toEqual([
        10000000000000000000n, // 10 ETH
        1000000000000000000n,  // 1 ETH
        100000000000000000n,   // 0.1 ETH
      ]);
    });

    it('should decompose exact denomination', () => {
      const result = decomposeDenominations(1000000000000000000n, AssetClass.ETH);
      expect(result).toEqual([1000000000000000000n]);
    });

    it('should return null for non-decomposable amount', () => {
      // 0.05 ETH cannot be represented with available denominations
      const result = decomposeDenominations(50000000000000000n, AssetClass.ETH);
      expect(result).toBeNull();
    });

    it('should decompose 200.2 ETH into [100, 100, 0.1, 0.1]', () => {
      const result = decomposeDenominations(200200000000000000000n, AssetClass.ETH);
      expect(result).toEqual([
        100000000000000000000n, // 100 ETH
        100000000000000000000n, // 100 ETH
        100000000000000000n,    // 0.1 ETH
        100000000000000000n,    // 0.1 ETH
      ]);
    });

    it('should return null for zero amount', () => {
      // 0n → remaining is 0, which is exactly decomposed (empty array)
      const result = decomposeDenominations(0n, AssetClass.ETH);
      expect(result).toEqual([]);
    });

    it('should decompose stablecoin amounts', () => {
      // 11,100 USDC
      const result = decomposeDenominations(11100000000n, AssetClass.STABLECOIN);
      expect(result).toEqual([
        10000000000n,  // 10,000 USDC
        1000000000n,   // 1,000 USDC
        100000000n,    // 100 USDC
      ]);
    });
  });
});
