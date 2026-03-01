/**
 * Web Worker script for off-main-thread proof generation.
 *
 * Receives serialized proof inputs via postMessage, generates proofs
 * using ProofGenerator, and sends results + progress events back.
 *
 * Supports 'initialize' with options, proof generation, and 'destroyCircuit'.
 */

import { ProofGenerator } from '../proof-generator.js';
import type { ProofGeneratorOptions } from '../proof-generator.js';
import { deserializeProofInput, serializeProofInput } from '../serialization.js';
import type { ProofResult, ProofProgress } from '@privacy-defi/core';

export interface WorkerRequest {
  id: number;
  method:
    | 'initialize'
    | 'generateDepositProof'
    | 'generateBorrowProof'
    | 'generateRepayProof'
    | 'generateWithdrawProof'
    | 'generateLiquidateProof'
    | 'destroyCircuit';
  args: unknown;
  /** Options for initialize — passed to ProofGenerator constructor. */
  options?: ProofGeneratorOptions;
}

export interface WorkerResponse {
  id: number;
  type: 'result' | 'progress' | 'error';
  data?: unknown;
  error?: string;
}

let generator: ProofGenerator | null = null;

/** Map NoirProver stages to granular progress percentages. */
function createProgressReporter(id: number) {
  return (progress: ProofProgress) => {
    // Remap stages to overall percentages for the worker consumer
    let percent = progress.percent;
    const stage = progress.stage;
    if (stage === 'loading') {
      percent = Math.round(progress.percent * 0.1); // 0-10%
    } else if (stage === 'witness') {
      percent = 10 + Math.round((progress.percent / 100) * 25); // 10-35%
    } else if (stage === 'proving') {
      percent = 35 + Math.round((progress.percent / 100) * 60); // 35-95%
    } else if (stage === 'done') {
      percent = 100;
    }

    self.postMessage({
      id,
      type: 'progress',
      data: { stage, percent, circuitId: progress.circuitId, detail: progress.detail },
    } satisfies WorkerResponse);
  };
}

async function handleMessage(request: WorkerRequest): Promise<void> {
  const { id, method, args, options } = request;

  try {
    // Send preparing progress
    self.postMessage({
      id,
      type: 'progress',
      data: { stage: 'preparing', percent: 0 },
    } satisfies WorkerResponse);

    if (method === 'initialize') {
      generator = new ProofGenerator(options ?? {});
      await generator.initialize();
      self.postMessage({
        id,
        type: 'result',
        data: null,
      } satisfies WorkerResponse);
      return;
    }

    if (method === 'destroyCircuit') {
      if (generator) {
        await generator.destroyCircuit(args as number);
      }
      self.postMessage({ id, type: 'result', data: null } satisfies WorkerResponse);
      return;
    }

    if (!generator) {
      generator = new ProofGenerator();
      await generator.initialize();
    }

    const deserializedArgs = deserializeProofInput(args);
    const onProgress = createProgressReporter(id);

    let result: ProofResult;
    switch (method) {
      case 'generateDepositProof':
        result = await generator.generateDepositProof(
          deserializedArgs as Parameters<ProofGenerator['generateDepositProof']>[0],
          onProgress,
        );
        break;
      case 'generateBorrowProof':
        result = await generator.generateBorrowProof(
          deserializedArgs as Parameters<ProofGenerator['generateBorrowProof']>[0],
          onProgress,
        );
        break;
      case 'generateRepayProof':
        result = await generator.generateRepayProof(
          deserializedArgs as Parameters<ProofGenerator['generateRepayProof']>[0],
          onProgress,
        );
        break;
      case 'generateWithdrawProof':
        result = await generator.generateWithdrawProof(
          deserializedArgs as Parameters<ProofGenerator['generateWithdrawProof']>[0],
          onProgress,
        );
        break;
      case 'generateLiquidateProof':
        result = await generator.generateLiquidateProof(
          deserializedArgs as Parameters<ProofGenerator['generateLiquidateProof']>[0],
          onProgress,
        );
        break;
      default:
        throw new Error(`Unknown method: ${method}`);
    }

    // Send done progress
    self.postMessage({
      id,
      type: 'progress',
      data: { stage: 'done', percent: 100 },
    } satisfies WorkerResponse);

    // Send serialized result
    self.postMessage({
      id,
      type: 'result',
      data: serializeProofInput(result),
    } satisfies WorkerResponse);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({ id, type: 'error', error: message } satisfies WorkerResponse);
  }
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  handleMessage(event.data);
};
