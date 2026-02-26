/**
 * WorkerProofGenerator — runs proof generation in a Web Worker for non-blocking UI.
 *
 * Falls back to direct ProofGenerator when Worker is unavailable (Node.js, SSR, tests).
 */

import type {
  ProofResult,
  DepositProofInput,
  BorrowProofInput,
  RepayProofInput,
  WithdrawProofInput,
  LiquidateProofInput,
  ProgressCallback,
  ProofProgress,
} from '@privacy-defi/core';
import { ProofError } from '@privacy-defi/core';
import { ProofGenerator } from './proof-generator.js';
import { serializeProofInput, deserializeProofInput } from './serialization.js';
import type { WorkerRequest, WorkerResponse } from './worker/proof-worker.js';

export interface WorkerProofGeneratorOptions {
  /** URL for the worker script. */
  workerUrl?: string | URL;
  /** Maximum number of concurrent workers (default: 1). */
  maxConcurrency?: number;
  /** Force main-thread execution (for Node.js/SSR/tests). */
  forceMainThread?: boolean;
}

interface PendingRequest {
  resolve: (result: ProofResult) => void;
  reject: (error: Error) => void;
  onProgress?: ProgressCallback;
}

export class WorkerProofGenerator {
  private workers: Worker[] = [];
  private workerIndex = 0;
  private pendingRequests = new Map<number, PendingRequest>();
  private nextRequestId = 0;
  private fallbackGenerator: ProofGenerator | null = null;
  private useWorker: boolean;
  private maxConcurrency: number;
  private workerUrl?: string | URL;
  private _initialized = false;

  constructor(options: WorkerProofGeneratorOptions = {}) {
    this.maxConcurrency = options.maxConcurrency ?? 1;
    this.workerUrl = options.workerUrl;

    // Detect Worker availability
    if (options.forceMainThread || typeof Worker === 'undefined') {
      this.useWorker = false;
      this.fallbackGenerator = new ProofGenerator();
    } else {
      this.useWorker = true;
    }
  }

  /** Whether this generator is using a Web Worker or falling back to main thread. */
  get isUsingWorker(): boolean {
    return this.useWorker;
  }

  /** Check if the generator is ready. */
  get isInitialized(): boolean {
    return this._initialized;
  }

  /** Initialize the proof generator (and workers if applicable). */
  async initialize(): Promise<void> {
    if (this.useWorker) {
      // Create worker pool
      for (let i = 0; i < this.maxConcurrency; i++) {
        const worker = this.createWorker();
        this.workers.push(worker);
      }
      // Initialize all workers
      await Promise.all(
        this.workers.map((_, i) => this.sendToWorker(i, 'initialize', null)),
      );
    } else {
      await this.fallbackGenerator!.initialize();
    }
    this._initialized = true;
  }

  async generateDepositProof(input: DepositProofInput, onProgress?: ProgressCallback): Promise<ProofResult> {
    this.ensureInitialized();
    if (this.useWorker) {
      return this.sendToNextWorker('generateDepositProof', input, onProgress);
    }
    this.emitFallbackProgress(onProgress);
    return this.fallbackGenerator!.generateDepositProof(input);
  }

  async generateBorrowProof(input: BorrowProofInput, onProgress?: ProgressCallback): Promise<ProofResult> {
    this.ensureInitialized();
    if (this.useWorker) {
      return this.sendToNextWorker('generateBorrowProof', input, onProgress);
    }
    this.emitFallbackProgress(onProgress);
    return this.fallbackGenerator!.generateBorrowProof(input);
  }

  async generateRepayProof(input: RepayProofInput, onProgress?: ProgressCallback): Promise<ProofResult> {
    this.ensureInitialized();
    if (this.useWorker) {
      return this.sendToNextWorker('generateRepayProof', input, onProgress);
    }
    this.emitFallbackProgress(onProgress);
    return this.fallbackGenerator!.generateRepayProof(input);
  }

  async generateWithdrawProof(input: WithdrawProofInput, onProgress?: ProgressCallback): Promise<ProofResult> {
    this.ensureInitialized();
    if (this.useWorker) {
      return this.sendToNextWorker('generateWithdrawProof', input, onProgress);
    }
    this.emitFallbackProgress(onProgress);
    return this.fallbackGenerator!.generateWithdrawProof(input);
  }

  async generateLiquidateProof(input: LiquidateProofInput, onProgress?: ProgressCallback): Promise<ProofResult> {
    this.ensureInitialized();
    if (this.useWorker) {
      return this.sendToNextWorker('generateLiquidateProof', input, onProgress);
    }
    this.emitFallbackProgress(onProgress);
    return this.fallbackGenerator!.generateLiquidateProof(input);
  }

  /** Terminate all workers. Safe to call multiple times. */
  terminate(): void {
    for (const worker of this.workers) {
      worker.terminate();
    }
    this.workers = [];
    this.pendingRequests.clear();
    this._initialized = false;
  }

  private createWorker(): Worker {
    const url = this.workerUrl ?? new URL('./worker/proof-worker.js', import.meta.url);
    const worker = new Worker(url, { type: 'module' });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      this.handleWorkerMessage(event.data);
    };
    worker.onerror = (event) => {
      // Reject all pending requests on worker error
      for (const [id, pending] of this.pendingRequests) {
        pending.reject(new ProofError(`Worker error: ${event.message}`));
        this.pendingRequests.delete(id);
      }
    };
    return worker;
  }

  private handleWorkerMessage(response: WorkerResponse): void {
    const pending = this.pendingRequests.get(response.id);
    if (!pending) return;

    if (response.type === 'progress') {
      pending.onProgress?.(response.data as ProofProgress);
      return;
    }

    if (response.type === 'error') {
      this.pendingRequests.delete(response.id);
      pending.reject(new ProofError(response.error ?? 'Unknown worker error'));
      return;
    }

    if (response.type === 'result') {
      this.pendingRequests.delete(response.id);
      if (response.data === null) {
        // Initialize response
        pending.resolve(null as unknown as ProofResult);
      } else {
        pending.resolve(deserializeProofInput(response.data) as ProofResult);
      }
    }
  }

  private sendToWorker(workerIndex: number, method: WorkerRequest['method'], args: unknown): Promise<ProofResult> {
    return new Promise((resolve, reject) => {
      const id = this.nextRequestId++;
      this.pendingRequests.set(id, { resolve, reject });
      const request: WorkerRequest = { id, method, args: serializeProofInput(args) };
      this.workers[workerIndex].postMessage(request);
    });
  }

  private sendToNextWorker(method: WorkerRequest['method'], args: unknown, onProgress?: ProgressCallback): Promise<ProofResult> {
    return new Promise((resolve, reject) => {
      const id = this.nextRequestId++;
      this.pendingRequests.set(id, { resolve, reject, onProgress });
      const idx = this.workerIndex % this.workers.length;
      this.workerIndex++;
      const request: WorkerRequest = { id, method, args: serializeProofInput(args) };
      this.workers[idx].postMessage(request);
    });
  }

  private emitFallbackProgress(onProgress?: ProgressCallback): void {
    if (!onProgress) return;
    onProgress({ stage: 'preparing', percent: 0 });
    // In fallback mode, proving is synchronous (stub), so jump to done
    onProgress({ stage: 'done', percent: 100 });
  }

  private ensureInitialized(): void {
    if (!this._initialized) {
      throw new ProofError('WorkerProofGenerator not initialized. Call initialize() first.');
    }
  }
}
