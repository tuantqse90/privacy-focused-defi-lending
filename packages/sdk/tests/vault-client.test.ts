import { describe, it, expect, vi } from 'vitest';
import { VaultClient } from '../src/contracts/vault-client.js';

// Create minimal mock viem clients
function createMocks() {
  const writeContractMock = vi.fn().mockResolvedValue('0xtxhash' as `0x${string}`);
  const walletClient = {
    account: { address: '0xuser' as `0x${string}` },
    chain: { id: 1 },
    writeContract: writeContractMock,
  };
  const publicClient = {};
  return { walletClient, publicClient, writeContractMock };
}

describe('VaultClient', () => {
  it('should call deposit with correct args', async () => {
    const { walletClient, publicClient, writeContractMock } = createMocks();
    const vault = new VaultClient(
      '0xvault' as `0x${string}`,
      publicClient as any,
      walletClient as any,
    );

    const commitment = '0x0000000000000000000000000000000000000000000000000000000000000001' as `0x${string}`;
    const txHash = await vault.deposit(
      commitment,
      1000n,
      '0xtoken' as `0x${string}`,
      0,
      '0xproof' as `0x${string}`,
      [commitment],
    );

    expect(txHash).toBe('0xtxhash');
    // First call: approve, second call: deposit
    expect(writeContractMock).toHaveBeenCalledTimes(2);
    expect(writeContractMock.mock.calls[0][0].functionName).toBe('approve');
    expect(writeContractMock.mock.calls[1][0].functionName).toBe('deposit');
  });

  it('should call borrow with proof and public inputs', async () => {
    const { walletClient, publicClient, writeContractMock } = createMocks();
    const vault = new VaultClient('0xvault' as `0x${string}`, publicClient as any, walletClient as any);

    await vault.borrow('0xproof' as `0x${string}`, ['0x01' as `0x${string}`]);
    expect(writeContractMock).toHaveBeenCalledTimes(1);
    expect(writeContractMock.mock.calls[0][0].functionName).toBe('borrow');
  });

  it('should throw if no account connected', async () => {
    const walletClient = { account: undefined, chain: { id: 1 }, writeContract: vi.fn() };
    const vault = new VaultClient('0xvault' as `0x${string}`, {} as any, walletClient as any);

    await expect(
      vault.deposit('0x01' as `0x${string}`, 100n, '0xtoken' as `0x${string}`, 0, '0x' as `0x${string}`, []),
    ).rejects.toThrow('Wallet account not connected');
  });
});
