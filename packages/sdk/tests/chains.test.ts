import { describe, it, expect } from 'vitest';
import { monad } from '../src/chains.js';

describe('Chain definitions', () => {
  it('should define Monad testnet with correct properties', () => {
    expect(monad.id).toBe(10143);
    expect(monad.name).toBe('Monad Testnet');
    expect(monad.nativeCurrency.symbol).toBe('MON');
    expect(monad.nativeCurrency.decimals).toBe(18);
    expect(monad.testnet).toBe(true);
  });
});
