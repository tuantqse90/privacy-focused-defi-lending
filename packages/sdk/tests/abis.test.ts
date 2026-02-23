import { describe, it, expect } from 'vitest';
import { PRIVACY_VAULT_ABI, POSITION_MANAGER_ABI, RELAYER_ABI, ERC20_ABI } from '../src/contracts/abis.js';

describe('Contract ABIs', () => {
  it('should have correct PrivacyVault function names', () => {
    const funcNames = PRIVACY_VAULT_ABI.filter((e) => e.type === 'function').map((e) => e.name);
    expect(funcNames).toContain('deposit');
    expect(funcNames).toContain('borrow');
    expect(funcNames).toContain('repay');
    expect(funcNames).toContain('withdraw');
    expect(funcNames).toContain('liquidate');
  });

  it('should have correct PositionManager, Relayer, and ERC20 ABIs', () => {
    const pmFuncs = POSITION_MANAGER_ABI.filter((e) => e.type === 'function').map((e) => e.name);
    expect(pmFuncs).toContain('getRoot');
    expect(pmFuncs).toContain('isKnownRoot');
    expect(pmFuncs).toContain('isNullified');
    expect(pmFuncs).toContain('getLeafIndex');

    const relayFuncs = RELAYER_ABI.filter((e) => e.type === 'function').map((e) => e.name);
    expect(relayFuncs).toContain('relay');

    const erc20Funcs = ERC20_ABI.filter((e) => e.type === 'function').map((e) => e.name);
    expect(erc20Funcs).toContain('approve');
    expect(erc20Funcs).toContain('balanceOf');
    expect(erc20Funcs).toContain('allowance');
  });
});
