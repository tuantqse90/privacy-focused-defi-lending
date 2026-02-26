/**
 * Web Worker script for off-main-thread proof generation.
 *
 * Receives serialized proof inputs via postMessage, generates proofs
 * using ProofGenerator, and sends results + progress events back.
 */

import { ProofGenerator } from '../proof-generator.js';
import { deserializeProofInput, serializeProofInput } from '../serialization.js';
import type { ProofResult } from '@privacy-defi/core';

export interface WorkerRequest {
  id: number;
  method: 'initialize' | 'generateDepositProof' | 'generateBorrowProof' | 'generateRepayProof' | 'generateWithdrawProof' | 'generateLiquidateProof';
  args: unknown;
}

export interface WorkerResponse {
  id: number;
  type: 'result' | 'progress' | 'error';
  data?: unknown;
  error?: string;
}

const generator = new ProofGenerator();

async function handleMessage(request: WorkerRequest): Promise<void> {
  const { id, method, args } = request;

  try {
    // Send preparing progress
    self.postMessage({ id, type: 'progress', data: { stage: 'preparing', percent: 0 } } satisfies WorkerResponse);

    if (method === 'initialize') {
      await generator.initialize();
      self.postMessage({ id, type: 'result', data: null } satisfies WorkerResponse);
      return;
    }

    const deserializedArgs = deserializeProofInput(args);

    // Send proving progress
    self.postMessage({ id, type: 'progress', data: { stage: 'proving', percent: 10 } } satisfies WorkerResponse);

    let result: ProofResult;
    switch (method) {
      case 'generateDepositProof':
        result = await generator.generateDepositProof(deserializedArgs as Parameters<ProofGenerator['generateDepositProof']>[0]);
        break;
      case 'generateBorrowProof':
        result = await generator.generateBorrowProof(deserializedArgs as Parameters<ProofGenerator['generateBorrowProof']>[0]);
        break;
      case 'generateRepayProof':
        result = await generator.generateRepayProof(deserializedArgs as Parameters<ProofGenerator['generateRepayProof']>[0]);
        break;
      case 'generateWithdrawProof':
        result = await generator.generateWithdrawProof(deserializedArgs as Parameters<ProofGenerator['generateWithdrawProof']>[0]);
        break;
      case 'generateLiquidateProof':
        result = await generator.generateLiquidateProof(deserializedArgs as Parameters<ProofGenerator['generateLiquidateProof']>[0]);
        break;
      default:
        throw new Error(`Unknown method: ${method}`);
    }

    // Send done progress
    self.postMessage({ id, type: 'progress', data: { stage: 'done', percent: 100 } } satisfies WorkerResponse);

    // Send serialized result (ProofResult contains no bigints, but serialize for safety)
    self.postMessage({ id, type: 'result', data: serializeProofInput(result) } satisfies WorkerResponse);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({ id, type: 'error', error: message } satisfies WorkerResponse);
  }
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  handleMessage(event.data);
};
