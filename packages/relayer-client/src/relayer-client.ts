/**
 * RelayerClient — HTTP client for the Python relayer service.
 * Maps between camelCase SDK types and snake_case wire format.
 */

import type {
  RelayerConfig,
  RelayResponse,
  TxStatus,
  FeeEstimate,
  OperationType,
} from '@privacy-defi/core';
import { RelayerError } from '@privacy-defi/core';
import type {
  RelayRequestWire,
  RelayResponseWire,
  TxStatusResponseWire,
  FeeEstimateResponseWire,
  HealthResponseWire,
} from './api-types.js';
import { withRetry } from './retry.js';

export class RelayerClient {
  private baseUrl: string;
  private timeout: number;
  private maxRetries: number;
  private retryBaseDelay: number;

  constructor(config: RelayerConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.timeout = config.timeout ?? 30000;
    this.maxRetries = config.maxRetries ?? 3;
    this.retryBaseDelay = config.retryBaseDelay ?? 1000;
  }

  /** Update the relayer URL at runtime. */
  setRelayerUrl(url: string): void {
    this.baseUrl = url.replace(/\/$/, '');
  }

  /**
   * Submit a relay request.
   * POST /relay { operation_type, proof, public_inputs, relayer_fee }
   */
  async relay(
    operationType: OperationType,
    proof: `0x${string}`,
    publicInputs: `0x${string}`[],
    relayerFee: bigint,
  ): Promise<RelayResponse> {
    const body: RelayRequestWire = {
      operation_type: operationType,
      proof,
      public_inputs: publicInputs,
      relayer_fee: relayerFee.toString(),
    };

    const wire = await this.post<RelayResponseWire>('/relay', body);
    return {
      txHash: wire.tx_hash,
      status: wire.status,
    };
  }

  /**
   * Submit a batch of relay requests.
   * POST /batch-relay { operations: [...] }
   */
  async batchRelay(
    operations: Array<{
      operationType: OperationType;
      proof: `0x${string}`;
      publicInputs: `0x${string}`[];
      relayerFee: bigint;
    }>,
  ): Promise<RelayResponse[]> {
    const body = {
      operations: operations.map((op) => ({
        operation_type: op.operationType,
        proof: op.proof,
        public_inputs: op.publicInputs,
        relayer_fee: op.relayerFee.toString(),
      })),
    };

    const wire = await this.post<{ results: RelayResponseWire[] }>('/batch-relay', body);
    return wire.results.map((r) => ({
      txHash: r.tx_hash,
      status: r.status,
    }));
  }

  /**
   * Check transaction status.
   * GET /status/{txHash}
   */
  async getStatus(txHash: string): Promise<TxStatus> {
    const wire = await this.get<TxStatusResponseWire>(`/status/${txHash}`);
    return {
      txHash: wire.tx_hash,
      status: wire.status as TxStatus['status'],
      blockNumber: wire.block_number ?? undefined,
      gasUsed: wire.gas_used ?? undefined,
    };
  }

  /**
   * Get fee estimate for an operation type.
   * GET /fee-estimate?operation_type=X
   */
  async estimateFee(operationType: OperationType): Promise<FeeEstimate> {
    const wire = await this.get<FeeEstimateResponseWire>(
      `/fee-estimate?operation_type=${operationType}`,
    );
    return {
      operationType: wire.operation_type,
      estimatedGas: wire.estimated_gas,
      gasPriceWei: wire.gas_price_wei,
      feeWei: wire.fee_wei,
    };
  }

  /**
   * Health check.
   * GET /health
   */
  async getHealth(): Promise<{ status: string }> {
    return this.get<HealthResponseWire>('/health');
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    return withRetry(
      () =>
        fetch(`${this.baseUrl}${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(this.timeout),
        }),
      (res) => res.json() as Promise<T>,
      { maxAttempts: this.maxRetries, baseDelay: this.retryBaseDelay },
    );
  }

  private async get<T>(path: string): Promise<T> {
    return withRetry(
      () =>
        fetch(`${this.baseUrl}${path}`, {
          method: 'GET',
          signal: AbortSignal.timeout(this.timeout),
        }),
      (res) => res.json() as Promise<T>,
      { maxAttempts: this.maxRetries, baseDelay: this.retryBaseDelay },
    );
  }
}
