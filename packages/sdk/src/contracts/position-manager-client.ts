/**
 * PositionManagerClient — viem read client for PositionManager contract.
 */

import type { PublicClient } from 'viem';
import { POSITION_MANAGER_ABI } from './abis.js';

export class PositionManagerClient {
  constructor(
    private address: `0x${string}`,
    private publicClient: PublicClient,
  ) {}

  /** Get the current Merkle root. */
  async getRoot(): Promise<`0x${string}`> {
    return this.publicClient.readContract({
      address: this.address,
      abi: POSITION_MANAGER_ABI,
      functionName: 'getRoot',
    });
  }

  /** Check if a root is in the history (last 100 roots). */
  async isKnownRoot(root: `0x${string}`): Promise<boolean> {
    return this.publicClient.readContract({
      address: this.address,
      abi: POSITION_MANAGER_ABI,
      functionName: 'isKnownRoot',
      args: [root],
    });
  }

  /** Check if a nullifier has been used. */
  async isNullified(nullifier: `0x${string}`): Promise<boolean> {
    return this.publicClient.readContract({
      address: this.address,
      abi: POSITION_MANAGER_ABI,
      functionName: 'isNullified',
      args: [nullifier],
    });
  }

  /** Get the next leaf index (total number of insertions). */
  async getLeafIndex(): Promise<bigint> {
    return this.publicClient.readContract({
      address: this.address,
      abi: POSITION_MANAGER_ABI,
      functionName: 'getLeafIndex',
    });
  }
}
