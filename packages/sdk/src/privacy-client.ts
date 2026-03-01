/**
 * PrivacyClient — main orchestrator for the privacy-focused DeFi lending SDK.
 *
 * Coordinates between NoteManager, ProofGenerator, RelayerClient,
 * MerkleTreeClient, and on-chain contracts.
 */

import type {
  PrivacyClientConfig,
  Note,
  DepositParams,
  BorrowParams,
  RepayParams,
  WithdrawParams,
  LiquidateParams,
  OperationResult,
  FeeEstimate,
  MerklePath,
  PositionMetadata,
} from '@privacy-defi/core';
import {
  NoteStatus,
  OperationType,
  NoteManager,
  MemoryStorageAdapter,
  computeOwner,
  computeCommitment,
  computeNullifier,
  computeHealthFactor,
  ConfigError,
  InvalidDenominationError,
  ACTION_BORROW,
  ACTION_REPAY,
  ACTION_WITHDRAW,
  ACTION_LIQUIDATE,
  ECIESEncryptor,
  bytesToHex,
  hexToBytes,
  keccak256Raw,
  AssetClass,
  isValidDenomination,
  DENOMINATION_SETS,
} from '@privacy-defi/core';
import { ProofGenerator, WorkerProofGenerator } from '@privacy-defi/circuits';
import { RelayerClient } from '@privacy-defi/relayer-client';
import { MerkleTreeClient } from './merkle-tree-client.js';
import { ViewKeyManager } from './view-key-manager.js';

export class PrivacyClient {
  private config: PrivacyClientConfig;
  private noteManager: NoteManager;
  private proofGenerator: ProofGenerator;
  private workerProofGenerator: WorkerProofGenerator | null = null;
  private relayerClient: RelayerClient | null = null;
  private merkleTreeClient: MerkleTreeClient | null = null;
  private _encryptor: ECIESEncryptor | null = null;
  private _viewKeyManager: ViewKeyManager | null = null;
  private initialized = false;

  constructor(config: PrivacyClientConfig) {
    this.config = config;
    this.noteManager = new NoteManager(config.storage ?? new MemoryStorageAdapter());
    this.proofGenerator = new ProofGenerator({
      mode: config.proofMode ?? 'mock',
      circuitArtifactBaseUrl: config.circuitArtifactBaseUrl,
    });

    if (config.useWorker) {
      this.workerProofGenerator = new WorkerProofGenerator({
        workerUrl: config.proofWorkerUrl,
        maxConcurrency: config.maxProofConcurrency,
      });
    }

    if (config.relayerUrl) {
      this.relayerClient = new RelayerClient({ baseUrl: config.relayerUrl });
    }
    if (config.indexerUrl) {
      this.merkleTreeClient = new MerkleTreeClient(config.indexerUrl);
    }
  }

  /** Initialize the client (preload proof generator). */
  async connect(): Promise<void> {
    if (!this.config.vaultAddress) throw new ConfigError('vaultAddress is required');
    if (!this.config.positionManagerAddress) throw new ConfigError('positionManagerAddress is required');
    await this.proofGenerator.initialize();
    if (this.workerProofGenerator) {
      await this.workerProofGenerator.initialize();
    }
    this.initialized = true;

    if (this.config.liquidationPublicKey) {
      this._encryptor = new ECIESEncryptor(this.config.liquidationPublicKey);
    }

    if (this.config.viewKeySeed) {
      this._viewKeyManager = new ViewKeyManager();
      this._viewKeyManager.init(this.config.viewKeySeed);
    }
  }

  /** Get the ViewKeyManager instance (null if view key seed not configured). */
  get viewKeyManager(): ViewKeyManager | null {
    return this._viewKeyManager;
  }

  /** Check if the client is initialized. */
  get isConnected(): boolean {
    return this.initialized;
  }

  /**
   * Deposit collateral into a private note.
   * Creates a new UTXO note and generates a deposit proof.
   */
  async deposit(params: DepositParams): Promise<OperationResult> {
    this.ensureConnected();

    if (this.config.validateDenominations) {
      const assetClass = params.assetClass ?? AssetClass.ERC20;
      if (!isValidDenomination(params.amount, assetClass)) {
        throw new InvalidDenominationError(params.amount, DENOMINATION_SETS[assetClass]);
      }
    }

    const nonce = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));
    const owner = computeOwner(params.secretKey);
    const commitment = computeCommitment({
      owner,
      asset: params.asset,
      amount: params.amount,
      debt: 0n,
      debtAsset: '0x0000000000000000000000000000000000000000' as `0x${string}`,
      protocol: params.protocolId,
      nonce,
    });

    const depositInput = {
      commitment,
      amount: params.amount,
      asset: params.asset,
      protocol: params.protocolId,
    };
    const proofResult = this.workerProofGenerator
      ? await this.workerProofGenerator.generateDepositProof(depositInput, params.onProofProgress)
      : await this.proofGenerator.generateDepositProof(depositInput);

    // Create the note in local storage
    const note = this.noteManager.createNote({
      secretKey: params.secretKey,
      asset: params.asset,
      amount: params.amount,
      debt: 0n,
      debtAsset: '0x0000000000000000000000000000000000000000' as `0x${string}`,
      protocol: params.protocolId,
      nonce,
    });

    let encryptedData: `0x${string}` | undefined;
    if (this._encryptor) {
      const metadata: PositionMetadata = {
        owner: note.owner,
        asset: params.asset,
        amount: params.amount.toString(),
        debt: '0',
        debtAsset: '0x0000000000000000000000000000000000000000',
        protocol: params.protocolId,
        nonce: nonce.toString(),
      };
      const encrypted = await this._encryptor.encryptPosition(metadata);
      encryptedData = bytesToHex(encrypted) as `0x${string}`;
    }

    let viewKeyEncryptedData: `0x${string}` | undefined;
    if (this._viewKeyManager) {
      const viewMetadata: PositionMetadata = {
        owner: note.owner,
        asset: params.asset,
        amount: params.amount.toString(),
        debt: '0',
        debtAsset: '0x0000000000000000000000000000000000000000',
        protocol: params.protocolId,
        nonce: nonce.toString(),
      };
      viewKeyEncryptedData = this._viewKeyManager.encryptForViewKey(
        note.commitment,
        viewMetadata,
      );
    }

    // Off-chain mode: submit encrypted data to indexer and return hash
    let encryptedDataHash: `0x${string}` | undefined;
    if (encryptedData && this.config.encryptedDataMode === 'offchain') {
      encryptedDataHash = this.computeDataHash(encryptedData);
      await this.submitEncryptedDataToIndexer(note.commitment, encryptedData);
    }

    return {
      txHash: '0x' as `0x${string}`, // Placeholder — frontend submits on-chain via wagmi
      proof: proofResult.proof,
      publicInputs: proofResult.publicInputs,
      commitment,
      newNote: note,
      encryptedData,
      encryptedDataHash,
      viewKeyEncryptedData,
    };
  }

  /**
   * Batch deposit multiple notes in a single transaction for gas efficiency.
   * Creates multiple UTXO notes and generates deposit proofs for each.
   * Max 10 items. Does not support encrypted data — use single deposit for that.
   */
  async batchDeposit(paramsList: DepositParams[]): Promise<OperationResult[]> {
    this.ensureConnected();

    if (paramsList.length === 0) {
      throw new ConfigError('batchDeposit requires at least one deposit');
    }
    if (paramsList.length > 10) {
      throw new ConfigError('batchDeposit supports a maximum of 10 deposits');
    }

    const results: OperationResult[] = [];

    for (const params of paramsList) {
      if (this.config.validateDenominations) {
        const assetClass = params.assetClass ?? AssetClass.ERC20;
        if (!isValidDenomination(params.amount, assetClass)) {
          throw new InvalidDenominationError(params.amount, DENOMINATION_SETS[assetClass]);
        }
      }

      const nonce = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));
      const owner = computeOwner(params.secretKey);
      const commitment = computeCommitment({
        owner,
        asset: params.asset,
        amount: params.amount,
        debt: 0n,
        debtAsset: '0x0000000000000000000000000000000000000000' as `0x${string}`,
        protocol: params.protocolId,
        nonce,
      });

      const proofResult = await this.proofGenerator.generateDepositProof({
        commitment,
        amount: params.amount,
        asset: params.asset,
        protocol: params.protocolId,
      });

      const note = this.noteManager.createNote({
        secretKey: params.secretKey,
        asset: params.asset,
        amount: params.amount,
        debt: 0n,
        debtAsset: '0x0000000000000000000000000000000000000000' as `0x${string}`,
        protocol: params.protocolId,
        nonce,
      });

      results.push({
        txHash: proofResult.proof,
        newNote: note,
      });
    }

    return results;
  }

  /**
   * Borrow against a private note via relayer.
   * Nullifies the old note, creates a new note with updated debt.
   */
  async borrow(params: BorrowParams): Promise<OperationResult> {
    this.ensureConnected();

    const merklePath = await this.getMerklePath(params.note.leafIndex!);
    const newNonce = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));

    const borrowInput = {
      secretKey: params.secretKey,
      note: {
        owner: params.note.owner,
        asset: params.note.asset,
        amount: params.note.amount,
        debt: params.note.debt,
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: params.note.nonce,
      },
      newNonce,
      actionNonce: ACTION_BORROW,
      merklePath,
      leafIndex: params.note.leafIndex!,
      borrowAmount: params.borrowAmount,
      recipient: params.recipient,
      priceCollateral: 0n, // Would come from oracle
      priceDebt: 0n,
      liquidationThreshold: 0n,
      relayerFee: 0n,
      maxRelayerFee: params.maxRelayerFee,
    };
    const proofResult = this.workerProofGenerator
      ? await this.workerProofGenerator.generateBorrowProof(borrowInput, params.onProofProgress)
      : await this.proofGenerator.generateBorrowProof(borrowInput);

    let txHash: `0x${string}` = '0x' as `0x${string}`;
    if (this.relayerClient) {
      const response = await this.relayerClient.relay(
        OperationType.Borrow,
        proofResult.proof,
        proofResult.publicInputs,
        params.maxRelayerFee,
      );
      txHash = response.txHash as `0x${string}`;
    }

    // Mark old note spent, create new note
    this.noteManager.spendNote(params.note.commitment);
    const newNote = this.noteManager.createNote({
      secretKey: params.secretKey,
      asset: params.note.asset,
      amount: params.note.amount,
      debt: params.note.debt + params.borrowAmount,
      debtAsset: params.note.debtAsset,
      protocol: params.note.protocol,
      nonce: newNonce,
    });

    let encryptedData: `0x${string}` | undefined;
    if (this._encryptor) {
      const metadata: PositionMetadata = {
        owner: newNote.owner,
        asset: params.note.asset,
        amount: params.note.amount.toString(),
        debt: (params.note.debt + params.borrowAmount).toString(),
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: newNonce.toString(),
      };
      const encrypted = await this._encryptor.encryptPosition(metadata);
      encryptedData = bytesToHex(encrypted) as `0x${string}`;
    }

    let viewKeyEncryptedData: `0x${string}` | undefined;
    if (this._viewKeyManager) {
      const viewMetadata: PositionMetadata = {
        owner: newNote.owner,
        asset: params.note.asset,
        amount: params.note.amount.toString(),
        debt: (params.note.debt + params.borrowAmount).toString(),
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: newNonce.toString(),
      };
      viewKeyEncryptedData = this._viewKeyManager.encryptForViewKey(
        newNote.commitment,
        viewMetadata,
      );
    }

    let encryptedDataHash: `0x${string}` | undefined;
    if (encryptedData && this.config.encryptedDataMode === 'offchain') {
      encryptedDataHash = this.computeDataHash(encryptedData);
      await this.submitEncryptedDataToIndexer(newNote.commitment, encryptedData);
    }

    return {
      txHash,
      proof: proofResult.proof,
      publicInputs: proofResult.publicInputs,
      newNote,
      nullifiedCommitment: params.note.commitment,
      encryptedData,
      encryptedDataHash,
      viewKeyEncryptedData,
    };
  }

  /**
   * Repay debt on a private note via relayer.
   */
  async repay(params: RepayParams): Promise<OperationResult> {
    this.ensureConnected();

    const merklePath = await this.getMerklePath(params.note.leafIndex!);
    const newNonce = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));

    const repayInput = {
      secretKey: params.secretKey,
      note: {
        owner: params.note.owner,
        asset: params.note.asset,
        amount: params.note.amount,
        debt: params.note.debt,
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: params.note.nonce,
      },
      newNonce,
      actionNonce: ACTION_REPAY,
      merklePath,
      leafIndex: params.note.leafIndex!,
      repayAmount: params.repayAmount,
      relayerFee: 0n,
      maxRelayerFee: params.maxRelayerFee,
    };
    const proofResult = this.workerProofGenerator
      ? await this.workerProofGenerator.generateRepayProof(repayInput, params.onProofProgress)
      : await this.proofGenerator.generateRepayProof(repayInput);

    let txHash: `0x${string}` = '0x' as `0x${string}`;
    if (this.relayerClient) {
      const response = await this.relayerClient.relay(
        OperationType.Repay,
        proofResult.proof,
        proofResult.publicInputs,
        params.maxRelayerFee,
      );
      txHash = response.txHash as `0x${string}`;
    }

    this.noteManager.spendNote(params.note.commitment);
    const newDebt = params.note.debt - params.repayAmount;
    const actualDebt = newDebt > 0n ? newDebt : 0n;
    const newNote = this.noteManager.createNote({
      secretKey: params.secretKey,
      asset: params.note.asset,
      amount: params.note.amount,
      debt: actualDebt,
      debtAsset: params.note.debtAsset,
      protocol: params.note.protocol,
      nonce: newNonce,
    });

    let encryptedData: `0x${string}` | undefined;
    if (this._encryptor) {
      const metadata: PositionMetadata = {
        owner: newNote.owner,
        asset: params.note.asset,
        amount: params.note.amount.toString(),
        debt: actualDebt.toString(),
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: newNonce.toString(),
      };
      const encrypted = await this._encryptor.encryptPosition(metadata);
      encryptedData = bytesToHex(encrypted) as `0x${string}`;
    }

    let viewKeyEncryptedData: `0x${string}` | undefined;
    if (this._viewKeyManager && newNote) {
      const viewMetadata: PositionMetadata = {
        owner: newNote.owner,
        asset: params.note.asset,
        amount: params.note.amount.toString(),
        debt: actualDebt.toString(),
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: newNonce.toString(),
      };
      viewKeyEncryptedData = this._viewKeyManager.encryptForViewKey(
        newNote.commitment,
        viewMetadata,
      );
    }

    let encryptedDataHash: `0x${string}` | undefined;
    if (encryptedData && this.config.encryptedDataMode === 'offchain') {
      encryptedDataHash = this.computeDataHash(encryptedData);
      await this.submitEncryptedDataToIndexer(newNote.commitment, encryptedData);
    }

    return {
      txHash,
      proof: proofResult.proof,
      publicInputs: proofResult.publicInputs,
      newNote,
      nullifiedCommitment: params.note.commitment,
      encryptedData,
      encryptedDataHash,
      viewKeyEncryptedData,
    };
  }

  /**
   * Withdraw collateral from a private note via relayer.
   */
  async withdraw(params: WithdrawParams): Promise<OperationResult> {
    this.ensureConnected();

    const merklePath = await this.getMerklePath(params.note.leafIndex!);
    const newNonce = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));
    const isFullWithdrawal = params.withdrawAmount === params.note.amount;

    const withdrawInput = {
      secretKey: params.secretKey,
      note: {
        owner: params.note.owner,
        asset: params.note.asset,
        amount: params.note.amount,
        debt: params.note.debt,
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: params.note.nonce,
      },
      newNonce,
      actionNonce: ACTION_WITHDRAW,
      merklePath,
      leafIndex: params.note.leafIndex!,
      withdrawAmount: params.withdrawAmount,
      recipient: params.recipient,
      priceCollateral: 0n,
      priceDebt: 0n,
      liquidationThreshold: 0n,
      relayerFee: 0n,
      maxRelayerFee: params.maxRelayerFee,
      isFullWithdrawal,
    };
    const proofResult = this.workerProofGenerator
      ? await this.workerProofGenerator.generateWithdrawProof(withdrawInput, params.onProofProgress)
      : await this.proofGenerator.generateWithdrawProof(withdrawInput);

    let txHash: `0x${string}` = '0x' as `0x${string}`;
    if (this.relayerClient) {
      const response = await this.relayerClient.relay(
        OperationType.Withdraw,
        proofResult.proof,
        proofResult.publicInputs,
        params.maxRelayerFee,
      );
      txHash = response.txHash as `0x${string}`;
    }

    this.noteManager.spendNote(params.note.commitment);
    let newNote: Note | undefined;
    if (!isFullWithdrawal) {
      newNote = this.noteManager.createNote({
        secretKey: params.secretKey,
        asset: params.note.asset,
        amount: params.note.amount - params.withdrawAmount,
        debt: params.note.debt,
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: newNonce,
      });
    }

    let encryptedData: `0x${string}` | undefined;
    if (this._encryptor && newNote) {
      const metadata: PositionMetadata = {
        owner: newNote.owner,
        asset: params.note.asset,
        amount: (params.note.amount - params.withdrawAmount).toString(),
        debt: params.note.debt.toString(),
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: newNonce.toString(),
      };
      const encrypted = await this._encryptor.encryptPosition(metadata);
      encryptedData = bytesToHex(encrypted) as `0x${string}`;
    }

    let viewKeyEncryptedData: `0x${string}` | undefined;
    if (this._viewKeyManager && newNote) {
      const viewMetadata: PositionMetadata = {
        owner: newNote.owner,
        asset: params.note.asset,
        amount: (params.note.amount - params.withdrawAmount).toString(),
        debt: params.note.debt.toString(),
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: newNonce.toString(),
      };
      viewKeyEncryptedData = this._viewKeyManager.encryptForViewKey(
        newNote.commitment,
        viewMetadata,
      );
    }

    let encryptedDataHash: `0x${string}` | undefined;
    if (encryptedData && newNote && this.config.encryptedDataMode === 'offchain') {
      encryptedDataHash = this.computeDataHash(encryptedData);
      await this.submitEncryptedDataToIndexer(newNote.commitment, encryptedData);
    }

    return {
      txHash,
      proof: proofResult.proof,
      publicInputs: proofResult.publicInputs,
      newNote,
      nullifiedCommitment: params.note.commitment,
      encryptedData,
      encryptedDataHash,
      viewKeyEncryptedData,
    };
  }

  /**
   * Liquidate an unhealthy position via relayer.
   */
  async liquidate(params: LiquidateParams): Promise<OperationResult> {
    this.ensureConnected();

    const merklePath = await this.getMerklePath(params.note.leafIndex!);
    const newNonce = BigInt(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER));

    const liquidateInput = {
      secretKey: params.secretKey,
      note: {
        owner: params.note.owner,
        asset: params.note.asset,
        amount: params.note.amount,
        debt: params.note.debt,
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: params.note.nonce,
      },
      newNonce,
      actionNonce: ACTION_LIQUIDATE,
      merklePath,
      leafIndex: params.note.leafIndex!,
      liquidationAmount: params.liquidationAmount,
      debtToCover: params.debtToCover,
      liquidatorAddress: params.liquidatorAddress,
      priceCollateral: params.priceCollateral,
      priceDebt: params.priceDebt,
      liquidationThreshold: params.liquidationThreshold,
      bonus: params.bonus,
      closeFactor: params.closeFactor,
    };
    const proofResult = this.workerProofGenerator
      ? await this.workerProofGenerator.generateLiquidateProof(liquidateInput, params.onProofProgress)
      : await this.proofGenerator.generateLiquidateProof(liquidateInput);

    let txHash: `0x${string}` = '0x' as `0x${string}`;
    if (this.relayerClient) {
      const response = await this.relayerClient.relay(
        OperationType.Liquidate,
        proofResult.proof,
        proofResult.publicInputs,
        params.maxRelayerFee,
      );
      txHash = response.txHash as `0x${string}`;
    }

    this.noteManager.spendNote(params.note.commitment);
    const remainingAmount = params.note.amount - params.liquidationAmount;
    const remainingDebt = params.note.debt - params.debtToCover;
    let newNote: Note | undefined;
    if (remainingAmount > 0n) {
      newNote = this.noteManager.createNote({
        secretKey: params.secretKey,
        asset: params.note.asset,
        amount: remainingAmount,
        debt: remainingDebt > 0n ? remainingDebt : 0n,
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: newNonce,
      });
    }

    let encryptedData: `0x${string}` | undefined;
    if (this._encryptor && newNote) {
      const metadata: PositionMetadata = {
        owner: newNote.owner,
        asset: params.note.asset,
        amount: remainingAmount.toString(),
        debt: (remainingDebt > 0n ? remainingDebt : 0n).toString(),
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: newNonce.toString(),
      };
      const encrypted = await this._encryptor.encryptPosition(metadata);
      encryptedData = bytesToHex(encrypted) as `0x${string}`;
    }

    let viewKeyEncryptedData: `0x${string}` | undefined;
    if (this._viewKeyManager && newNote) {
      const viewMetadata: PositionMetadata = {
        owner: newNote.owner,
        asset: params.note.asset,
        amount: remainingAmount.toString(),
        debt: (remainingDebt > 0n ? remainingDebt : 0n).toString(),
        debtAsset: params.note.debtAsset,
        protocol: params.note.protocol,
        nonce: newNonce.toString(),
      };
      viewKeyEncryptedData = this._viewKeyManager.encryptForViewKey(
        newNote.commitment,
        viewMetadata,
      );
    }

    let encryptedDataHash: `0x${string}` | undefined;
    if (encryptedData && newNote && this.config.encryptedDataMode === 'offchain') {
      encryptedDataHash = this.computeDataHash(encryptedData);
      await this.submitEncryptedDataToIndexer(newNote.commitment, encryptedData);
    }

    return {
      txHash,
      proof: proofResult.proof,
      publicInputs: proofResult.publicInputs,
      newNote,
      nullifiedCommitment: params.note.commitment,
      encryptedData,
      encryptedDataHash,
      viewKeyEncryptedData,
    };
  }

  /** Get all notes managed by the client. */
  getNotes(status?: NoteStatus): Note[] {
    return this.noteManager.getNotes(status);
  }

  /** Compute health factor for a note given oracle prices. */
  getHealthFactor(
    note: Note,
    priceCollateral: bigint,
    priceDebt: bigint,
    liquidationThreshold: bigint,
  ) {
    return computeHealthFactor(
      note.amount,
      priceCollateral,
      note.debt,
      priceDebt,
      liquidationThreshold,
    );
  }

  /** Estimate relayer fee for an operation. */
  async estimateFee(operationType: OperationType): Promise<FeeEstimate> {
    this.ensureRelayer();
    return this.relayerClient!.estimateFee(operationType);
  }

  /** Save notes to storage (encrypted). */
  async saveNotes(password: string): Promise<void> {
    await this.noteManager.save(password);
  }

  /** Load notes from storage (encrypted). */
  async loadNotes(password: string): Promise<void> {
    await this.noteManager.load(password);
  }

  /** Sync notes with the on-chain state via the indexer. */
  async syncNotes(): Promise<void> {
    if (!this.merkleTreeClient) return;

    const pending = this.noteManager.getNotes(NoteStatus.Pending);
    const events = await this.merkleTreeClient.getEvents(0, 1000);

    for (const note of pending) {
      const depositEvent = events.find(
        (e) => e.eventType === 'Deposit' && e.commitment === note.commitment,
      );
      // Ideally we'd also check LeafInserted events, but this is sufficient for the stub
      if (depositEvent) {
        this.noteManager.confirmNote(note.commitment, depositEvent.logIndex, depositEvent.blockNumber);
      }
    }

    // Check for spent notes
    const active = this.noteManager.getNotes(NoteStatus.Active);
    for (const note of active) {
      const nullified = events.find(
        (e) => e.nullifier && e.commitment === note.commitment,
      );
      if (nullified) {
        this.noteManager.spendNote(note.commitment);
      }
    }
  }

  /** Submit encrypted data to the indexer (off-chain mode). */
  private async submitEncryptedDataToIndexer(
    commitment: `0x${string}`,
    encryptedData: `0x${string}`,
  ): Promise<void> {
    if (!this.config.indexerUrl) {
      throw new ConfigError('indexerUrl is required for offchain encrypted data submission');
    }
    // Derive the base URL (strip /graphql suffix if present)
    const baseUrl = this.config.indexerUrl.replace(/\/graphql\/?$/, '');
    const response = await fetch(`${baseUrl}/api/v1/encrypted-notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ commitment, encrypted_data: encryptedData }),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Failed to submit encrypted data to indexer: ${response.status} ${text}`);
    }
  }

  /** Compute keccak256 hash of hex-encoded data. */
  private computeDataHash(encryptedData: `0x${string}`): `0x${string}` {
    const bytes = hexToBytes(encryptedData as `0x${string}`);
    return keccak256Raw(bytes);
  }

  /** Get a Merkle path from the indexer. */
  private async getMerklePath(leafIndex: number): Promise<MerklePath> {
    if (!this.merkleTreeClient) {
      throw new ConfigError('indexerUrl is required for Merkle path retrieval');
    }
    return this.merkleTreeClient.getPath(leafIndex);
  }

  /** Clean up resources (terminates worker pool if active). */
  destroy(): void {
    this.workerProofGenerator?.terminate();
    this.workerProofGenerator = null;
    this.initialized = false;
  }

  private ensureConnected(): void {
    if (!this.initialized) {
      throw new ConfigError('Client not connected. Call connect() first.');
    }
  }

  private ensureRelayer(): void {
    if (!this.relayerClient) {
      throw new ConfigError('relayerUrl is required for relayed operations');
    }
  }
}
