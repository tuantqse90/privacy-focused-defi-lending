import { describe, it, expect, vi } from 'vitest';
import { PositionManagerClient } from '../src/contracts/position-manager-client.js';

function createMockPublicClient(returns: unknown) {
  return {
    readContract: vi.fn().mockResolvedValue(returns),
  };
}

const PM_ADDRESS = '0x0000000000000000000000000000000000000001' as `0x${string}`;

describe('PositionManagerClient', () => {
  it('should read the current root', async () => {
    const root = '0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890' as `0x${string}`;
    const mock = createMockPublicClient(root);
    const client = new PositionManagerClient(PM_ADDRESS, mock as any);

    const result = await client.getRoot();
    expect(result).toBe(root);
    expect(mock.readContract).toHaveBeenCalledWith(
      expect.objectContaining({ functionName: 'getRoot' }),
    );
  });

  it('should check if a root is known', async () => {
    const mock = createMockPublicClient(true);
    const client = new PositionManagerClient(PM_ADDRESS, mock as any);

    const result = await client.isKnownRoot('0xabc' as `0x${string}`);
    expect(result).toBe(true);
    expect(mock.readContract).toHaveBeenCalledWith(
      expect.objectContaining({ functionName: 'isKnownRoot' }),
    );
  });

  it('should check nullifier status', async () => {
    const mock = createMockPublicClient(false);
    const client = new PositionManagerClient(PM_ADDRESS, mock as any);

    const result = await client.isNullified('0xdef' as `0x${string}`);
    expect(result).toBe(false);
    expect(mock.readContract).toHaveBeenCalledWith(
      expect.objectContaining({ functionName: 'isNullified' }),
    );
  });
});
