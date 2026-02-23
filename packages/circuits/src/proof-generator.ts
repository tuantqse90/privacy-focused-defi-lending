/**
 * ProofGenerator — stub implementation returning mock proofs.
 *
 * When Noir WASM is available, replace the internal generate* methods
 * with actual circuit calls. The public API and PI ordering stays the same.
 */

import type {
  ProofResult,
  DepositProofInput,
  BorrowProofInput,
  RepayProofInput,
  WithdrawProofInput,
  LiquidateProofInput,
} from '@privacy-defi/core';
import { CIRCUIT_IDS, ProofError } from '@privacy-defi/core';
import { formatPublicInputs } from './utils.js';
import { CIRCUIT_METADATA } from './circuit-info.js';

/** Mock proof bytes (64 zero bytes). Real proofs are ~2KB. */
const MOCK_PROOF = `0x${'00'.repeat(64)}` as `0x${string}`;

export class ProofGenerator {
  private _initialized = false;

  /** Initialize the proof generator (preload WASM circuits). */
  async initialize(): Promise<void> {
    // Stub: no WASM to load. In production, this loads Noir WASM.
    this._initialized = true;
  }

  /** Check if the generator is ready. */
  get isInitialized(): boolean {
    return this._initialized;
  }

  /**
   * Generate a deposit proof.
   * PI ordering (4): commitment, amount, asset, protocol
   */
  async generateDepositProof(input: DepositProofInput): Promise<ProofResult> {
    this.ensureInitialized();
    const publicInputs = formatPublicInputs([
      input.commitment,
      input.amount,
      input.asset,
      input.protocol,
    ]);
    this.validatePICount(CIRCUIT_IDS.DEPOSIT, publicInputs);
    return { proof: MOCK_PROOF, publicInputs };
  }

  /**
   * Generate a borrow proof.
   * PI ordering (11): merkleRoot, nullifier, newCommitment, borrowAmount,
   *   recipient, protocolId, priceC, priceD, lt, relayerFee, maxRelayerFee
   */
  async generateBorrowProof(input: BorrowProofInput): Promise<ProofResult> {
    this.ensureInitialized();
    const publicInputs = formatPublicInputs([
      input.merklePath.root,
      // In real impl, nullifier is computed inside circuit. Stub computes it externally.
      input.merklePath.root, // placeholder for nullifier (would be computed in circuit)
      input.merklePath.root, // placeholder for newCommitment (would be computed in circuit)
      input.borrowAmount,
      input.recipient,
      input.note.protocol,
      input.priceCollateral,
      input.priceDebt,
      input.liquidationThreshold,
      input.relayerFee,
      input.maxRelayerFee,
    ]);
    this.validatePICount(CIRCUIT_IDS.BORROW, publicInputs);
    return { proof: MOCK_PROOF, publicInputs };
  }

  /**
   * Generate a repay proof.
   * PI ordering (7): merkleRoot, nullifier, newCommitment, protocolId,
   *   repayAmount, relayerFee, maxRelayerFee
   */
  async generateRepayProof(input: RepayProofInput): Promise<ProofResult> {
    this.ensureInitialized();
    const publicInputs = formatPublicInputs([
      input.merklePath.root,
      input.merklePath.root, // placeholder nullifier
      input.merklePath.root, // placeholder newCommitment
      input.note.protocol,
      input.repayAmount,
      input.relayerFee,
      input.maxRelayerFee,
    ]);
    this.validatePICount(CIRCUIT_IDS.REPAY, publicInputs);
    return { proof: MOCK_PROOF, publicInputs };
  }

  /**
   * Generate a withdraw proof.
   * PI ordering (12): merkleRoot, nullifier, newCommitment, withdrawAmount,
   *   recipient, protocolId, priceC, priceD, lt, relayerFee, maxRelayerFee, isFullWithdrawal
   */
  async generateWithdrawProof(input: WithdrawProofInput): Promise<ProofResult> {
    this.ensureInitialized();
    const publicInputs = formatPublicInputs([
      input.merklePath.root,
      input.merklePath.root, // placeholder nullifier
      input.merklePath.root, // placeholder newCommitment
      input.withdrawAmount,
      input.recipient,
      input.note.protocol,
      input.priceCollateral,
      input.priceDebt,
      input.liquidationThreshold,
      input.relayerFee,
      input.maxRelayerFee,
      input.isFullWithdrawal,
    ]);
    this.validatePICount(CIRCUIT_IDS.WITHDRAW, publicInputs);
    return { proof: MOCK_PROOF, publicInputs };
  }

  /**
   * Generate a liquidation proof.
   * PI ordering (12): merkleRoot, nullifier, newCommitment, liquidationAmount,
   *   debtToCover, protocolId, liquidatorAddress, priceC, priceD, lt, bonus, closeFactor
   */
  async generateLiquidateProof(input: LiquidateProofInput): Promise<ProofResult> {
    this.ensureInitialized();
    const publicInputs = formatPublicInputs([
      input.merklePath.root,
      input.merklePath.root, // placeholder nullifier
      input.merklePath.root, // placeholder newCommitment
      input.liquidationAmount,
      input.debtToCover,
      input.note.protocol,
      input.liquidatorAddress,
      input.priceCollateral,
      input.priceDebt,
      input.liquidationThreshold,
      input.bonus,
      input.closeFactor,
    ]);
    this.validatePICount(CIRCUIT_IDS.LIQUIDATE, publicInputs);
    return { proof: MOCK_PROOF, publicInputs };
  }

  /** Get estimated proving time for a circuit. */
  getEstimatedProvingTime(circuitId: number): number {
    const meta = CIRCUIT_METADATA[circuitId];
    if (!meta) throw new ProofError(`Unknown circuit ID: ${circuitId}`);
    return meta.estimatedProvingTimeMs;
  }

  private ensureInitialized(): void {
    if (!this._initialized) {
      throw new ProofError('ProofGenerator not initialized. Call initialize() first.');
    }
  }

  private validatePICount(circuitId: number, publicInputs: `0x${string}`[]): void {
    const expected = CIRCUIT_METADATA[circuitId]?.publicInputCount;
    if (expected !== undefined && publicInputs.length !== expected) {
      throw new ProofError(
        `Circuit ${circuitId} expects ${expected} public inputs, got ${publicInputs.length}`,
      );
    }
  }
}
