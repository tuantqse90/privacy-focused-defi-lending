/**
 * VaultClient — viem write client for PrivacyVault contract.
 */

import type { WalletClient, PublicClient, Hash } from 'viem';
import { PRIVACY_VAULT_ABI, PRIVACY_VAULT_DEPOSIT_WITH_ENCRYPTED_ABI, ERC20_ABI } from './abis.js';

export class VaultClient {
  constructor(
    private vaultAddress: `0x${string}`,
    private publicClient: PublicClient,
    private walletClient: WalletClient,
  ) {}

  /** Deposit collateral into a privacy note. */
  async deposit(
    commitment: `0x${string}`,
    amount: bigint,
    asset: `0x${string}`,
    protocolId: number,
    proof: `0x${string}`,
    publicInputs: `0x${string}`[],
    encryptedData?: `0x${string}`,
  ): Promise<Hash> {
    const account = this.walletClient.account;
    if (!account) throw new Error('Wallet account not connected');

    // Approve token transfer
    await this.walletClient.writeContract({
      address: asset,
      abi: ERC20_ABI,
      functionName: 'approve',
      args: [this.vaultAddress, amount],
      account,
      chain: this.walletClient.chain,
    });

    // Execute deposit (with or without encrypted data)
    if (encryptedData) {
      return this.walletClient.writeContract({
        address: this.vaultAddress,
        abi: PRIVACY_VAULT_DEPOSIT_WITH_ENCRYPTED_ABI,
        functionName: 'deposit',
        args: [commitment, amount, asset, BigInt(protocolId), proof, publicInputs, encryptedData],
        account,
        chain: this.walletClient.chain,
      });
    }

    return this.walletClient.writeContract({
      address: this.vaultAddress,
      abi: PRIVACY_VAULT_ABI,
      functionName: 'deposit',
      args: [commitment, amount, asset, BigInt(protocolId), proof, publicInputs],
      account,
      chain: this.walletClient.chain,
    });
  }

  /** Borrow against a privacy note (direct, not relayed). */
  async borrow(
    proof: `0x${string}`,
    publicInputs: `0x${string}`[],
  ): Promise<Hash> {
    const account = this.walletClient.account;
    if (!account) throw new Error('Wallet account not connected');

    return this.walletClient.writeContract({
      address: this.vaultAddress,
      abi: PRIVACY_VAULT_ABI,
      functionName: 'borrow',
      args: [proof, publicInputs],
      account,
      chain: this.walletClient.chain,
    });
  }

  /** Repay debt on a privacy note (direct, not relayed). */
  async repay(
    proof: `0x${string}`,
    publicInputs: `0x${string}`[],
    repayAmount: bigint,
    repayAsset: `0x${string}`,
  ): Promise<Hash> {
    const account = this.walletClient.account;
    if (!account) throw new Error('Wallet account not connected');

    // Approve repay token transfer
    await this.walletClient.writeContract({
      address: repayAsset,
      abi: ERC20_ABI,
      functionName: 'approve',
      args: [this.vaultAddress, repayAmount],
      account,
      chain: this.walletClient.chain,
    });

    return this.walletClient.writeContract({
      address: this.vaultAddress,
      abi: PRIVACY_VAULT_ABI,
      functionName: 'repay',
      args: [proof, publicInputs, repayAmount, repayAsset],
      account,
      chain: this.walletClient.chain,
    });
  }

  /** Withdraw collateral from a privacy note (direct, not relayed). */
  async withdraw(
    proof: `0x${string}`,
    publicInputs: `0x${string}`[],
  ): Promise<Hash> {
    const account = this.walletClient.account;
    if (!account) throw new Error('Wallet account not connected');

    return this.walletClient.writeContract({
      address: this.vaultAddress,
      abi: PRIVACY_VAULT_ABI,
      functionName: 'withdraw',
      args: [proof, publicInputs],
      account,
      chain: this.walletClient.chain,
    });
  }
}
