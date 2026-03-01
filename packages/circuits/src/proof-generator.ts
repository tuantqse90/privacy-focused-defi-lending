/**
 * ProofGenerator — supports both mock and real (Noir WASM) proof generation.
 *
 * Default mode is 'mock' for backward compatibility. When mode is 'real',
 * uses NoirProver + ArtifactCache for actual Ultraplonk proving.
 */

import type {
  ProofResult,
  DepositProofInput,
  BorrowProofInput,
  RepayProofInput,
  WithdrawProofInput,
  LiquidateProofInput,
  ProgressCallback,
} from '@privacy-defi/core';
import { CIRCUIT_IDS, ProofError } from '@privacy-defi/core';
import { formatPublicInputs } from './utils.js';
import { CIRCUIT_METADATA } from './circuit-info.js';
import { NoirProver } from './noir-prover.js';
import type { NoirProverOptions } from './noir-prover.js';
import {
  mapDepositInputs,
  mapBorrowInputs,
  mapRepayInputs,
  mapWithdrawInputs,
  mapLiquidateInputs,
} from './input-mapper.js';

/** Mock proof bytes (64 zero bytes). Real proofs are ~2KB. */
const MOCK_PROOF = `0x${'00'.repeat(64)}` as `0x${string}`;

export interface ProofGeneratorOptions {
  /** Proving mode: 'mock' returns zero-byte proofs, 'real' uses Noir WASM. */
  mode?: 'mock' | 'real';
  /** Base URL for circuit artifact JSON files (only used in 'real' mode). */
  circuitArtifactBaseUrl?: string;
  /** Number of WASM threads (1 for mobile, up to 4 for desktop). */
  threads?: number;
  /** Whether to destroy WASM backend after each proof to save memory. */
  destroyAfterProof?: boolean;
}

export class ProofGenerator {
  private _initialized = false;
  private mode: 'mock' | 'real';
  private noirProver: NoirProver | null = null;
  private proverOptions: NoirProverOptions;

  constructor(options: ProofGeneratorOptions = {}) {
    this.mode = options.mode ?? 'mock';
    this.proverOptions = {
      circuitArtifactBaseUrl: options.circuitArtifactBaseUrl,
      threads: options.threads,
      destroyAfterProof: options.destroyAfterProof,
    };
  }

  /** Initialize the proof generator (creates NoirProver in real mode). */
  async initialize(): Promise<void> {
    if (this.mode === 'real') {
      this.noirProver = new NoirProver(this.proverOptions);
    }
    this._initialized = true;
  }

  /** Check if the generator is ready. */
  get isInitialized(): boolean {
    return this._initialized;
  }

  /** Get the current proving mode. */
  get provingMode(): 'mock' | 'real' {
    return this.mode;
  }

  /**
   * Generate a deposit proof.
   * PI ordering (4): commitment, amount, asset, protocol
   */
  async generateDepositProof(
    input: DepositProofInput,
    onProgress?: ProgressCallback,
  ): Promise<ProofResult> {
    this.ensureInitialized();

    if (this.mode === 'real' && this.noirProver) {
      const noirInputs = mapDepositInputs(input);
      return this.noirProver.prove(CIRCUIT_IDS.DEPOSIT, noirInputs, onProgress);
    }

    onProgress?.({ stage: 'preparing', percent: 0, circuitId: CIRCUIT_IDS.DEPOSIT });
    const publicInputs = formatPublicInputs([
      input.commitment,
      input.amount,
      input.asset,
      input.protocol,
    ]);
    this.validatePICount(CIRCUIT_IDS.DEPOSIT, publicInputs);
    onProgress?.({ stage: 'done', percent: 100, circuitId: CIRCUIT_IDS.DEPOSIT });
    return { proof: MOCK_PROOF, publicInputs };
  }

  /**
   * Generate a borrow proof.
   * PI ordering (11): merkleRoot, nullifier, newCommitment, borrowAmount,
   *   recipient, protocolId, priceC, priceD, lt, relayerFee, maxRelayerFee
   */
  async generateBorrowProof(
    input: BorrowProofInput,
    onProgress?: ProgressCallback,
  ): Promise<ProofResult> {
    this.ensureInitialized();

    if (this.mode === 'real' && this.noirProver) {
      const noirInputs = mapBorrowInputs(input);
      return this.noirProver.prove(CIRCUIT_IDS.BORROW, noirInputs, onProgress);
    }

    onProgress?.({ stage: 'preparing', percent: 0, circuitId: CIRCUIT_IDS.BORROW });
    const publicInputs = formatPublicInputs([
      input.merklePath.root,
      input.merklePath.root, // placeholder for nullifier
      input.merklePath.root, // placeholder for newCommitment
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
    onProgress?.({ stage: 'done', percent: 100, circuitId: CIRCUIT_IDS.BORROW });
    return { proof: MOCK_PROOF, publicInputs };
  }

  /**
   * Generate a repay proof.
   * PI ordering (7): merkleRoot, nullifier, newCommitment, protocolId,
   *   repayAmount, relayerFee, maxRelayerFee
   */
  async generateRepayProof(
    input: RepayProofInput,
    onProgress?: ProgressCallback,
  ): Promise<ProofResult> {
    this.ensureInitialized();

    if (this.mode === 'real' && this.noirProver) {
      const noirInputs = mapRepayInputs(input);
      return this.noirProver.prove(CIRCUIT_IDS.REPAY, noirInputs, onProgress);
    }

    onProgress?.({ stage: 'preparing', percent: 0, circuitId: CIRCUIT_IDS.REPAY });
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
    onProgress?.({ stage: 'done', percent: 100, circuitId: CIRCUIT_IDS.REPAY });
    return { proof: MOCK_PROOF, publicInputs };
  }

  /**
   * Generate a withdraw proof.
   * PI ordering (12): merkleRoot, nullifier, newCommitment, withdrawAmount,
   *   recipient, protocolId, priceC, priceD, lt, relayerFee, maxRelayerFee, isFullWithdrawal
   */
  async generateWithdrawProof(
    input: WithdrawProofInput,
    onProgress?: ProgressCallback,
  ): Promise<ProofResult> {
    this.ensureInitialized();

    if (this.mode === 'real' && this.noirProver) {
      const noirInputs = mapWithdrawInputs(input);
      return this.noirProver.prove(CIRCUIT_IDS.WITHDRAW, noirInputs, onProgress);
    }

    onProgress?.({ stage: 'preparing', percent: 0, circuitId: CIRCUIT_IDS.WITHDRAW });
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
    onProgress?.({ stage: 'done', percent: 100, circuitId: CIRCUIT_IDS.WITHDRAW });
    return { proof: MOCK_PROOF, publicInputs };
  }

  /**
   * Generate a liquidation proof.
   * PI ordering (12): merkleRoot, nullifier, newCommitment, liquidationAmount,
   *   debtToCover, protocolId, liquidatorAddress, priceC, priceD, lt, bonus, closeFactor
   */
  async generateLiquidateProof(
    input: LiquidateProofInput,
    onProgress?: ProgressCallback,
  ): Promise<ProofResult> {
    this.ensureInitialized();

    if (this.mode === 'real' && this.noirProver) {
      const noirInputs = mapLiquidateInputs(input);
      return this.noirProver.prove(CIRCUIT_IDS.LIQUIDATE, noirInputs, onProgress);
    }

    onProgress?.({ stage: 'preparing', percent: 0, circuitId: CIRCUIT_IDS.LIQUIDATE });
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
    onProgress?.({ stage: 'done', percent: 100, circuitId: CIRCUIT_IDS.LIQUIDATE });
    return { proof: MOCK_PROOF, publicInputs };
  }

  /** Get estimated proving time for a circuit. */
  getEstimatedProvingTime(circuitId: number): number {
    const meta = CIRCUIT_METADATA[circuitId];
    if (!meta) throw new ProofError(`Unknown circuit ID: ${circuitId}`);
    return meta.estimatedProvingTimeMs;
  }

  /** Destroy a specific circuit's WASM instance (real mode only). */
  async destroyCircuit(circuitId: number): Promise<void> {
    if (this.noirProver) {
      await this.noirProver.destroyCircuit(circuitId);
    }
  }

  /** Destroy all WASM resources. */
  async destroy(): Promise<void> {
    if (this.noirProver) {
      await this.noirProver.destroyAll();
      this.noirProver = null;
    }
    this._initialized = false;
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
