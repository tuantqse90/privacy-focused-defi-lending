/**
 * NoirProver — wraps @noir-lang/noir_js + @noir-lang/backend_barretenberg
 * for real Ultraplonk proof generation.
 *
 * Per-circuit lazy initialization. Mobile: destroy backend after each proof
 * to cap memory at ~100MB peak. Desktop: keep backends alive for reuse.
 */

import type { ProgressCallback, ProofResult } from '@privacy-defi/core';
import type { CircuitArtifact } from './artifact-cache.js';
import { ArtifactCache } from './artifact-cache.js';

/** Noir WASM types (dynamically imported). */
interface NoirInstance {
  init: () => Promise<void>;
  execute: (inputs: Record<string, string>) => Promise<{ witness: Uint8Array }>;
  destroy: () => void;
}

interface BarretenbergBackendInstance {
  generateProof: (witness: Uint8Array) => Promise<{
    proof: Uint8Array;
    publicInputs: string[];
  }>;
  destroy: () => Promise<void>;
}

export interface NoirProverOptions {
  /** Base URL for circuit artifact JSON files. */
  circuitArtifactBaseUrl?: string;
  /** Number of WASM threads (1 for mobile, up to 4 for desktop). */
  threads?: number;
  /** Whether to destroy WASM backend after each proof to save memory. */
  destroyAfterProof?: boolean;
}

interface CircuitInstance {
  noir: NoirInstance;
  backend: BarretenbergBackendInstance;
}

export class NoirProver {
  private artifactCache: ArtifactCache;
  private circuits = new Map<number, CircuitInstance>();
  private threads: number;
  private destroyAfterProof: boolean;

  constructor(options: NoirProverOptions = {}) {
    this.artifactCache = new ArtifactCache(options.circuitArtifactBaseUrl);
    this.threads = options.threads ?? 1;
    this.destroyAfterProof = options.destroyAfterProof ?? false;
  }

  /**
   * Generate a proof for the given circuit.
   *
   * @param circuitId - Circuit identifier (from CIRCUIT_IDS)
   * @param inputs - Witness inputs as flat string map (field elements as decimal strings)
   * @param onProgress - Optional progress callback
   * @returns Proof result with hex-encoded proof and public inputs
   */
  async prove(
    circuitId: number,
    inputs: Record<string, string>,
    onProgress?: ProgressCallback,
  ): Promise<ProofResult> {
    onProgress?.({ stage: 'loading', percent: 0, circuitId });

    // Load or reuse circuit instance
    const instance = await this.getOrInitCircuit(circuitId);
    onProgress?.({ stage: 'loading', percent: 10, circuitId });

    // Execute witness generation
    onProgress?.({ stage: 'witness', percent: 20, circuitId });
    const { witness } = await instance.noir.execute(inputs);
    onProgress?.({ stage: 'witness', percent: 35, circuitId });

    // Generate proof
    onProgress?.({ stage: 'proving', percent: 40, circuitId });
    const { proof: proofBytes, publicInputs: piStrings } =
      await instance.backend.generateProof(witness);
    onProgress?.({ stage: 'proving', percent: 95, circuitId });

    // Format output
    const proof = `0x${Array.from(proofBytes, (b) => b.toString(16).padStart(2, '0')).join('')}` as `0x${string}`;
    const publicInputs = piStrings.map((pi) => {
      // Noir outputs PI as hex strings (0x-prefixed, 32 bytes)
      const hex = pi.startsWith('0x') ? pi.slice(2) : BigInt(pi).toString(16);
      return `0x${hex.padStart(64, '0')}` as `0x${string}`;
    });

    // Destroy backend on mobile to free ~50-100MB
    if (this.destroyAfterProof) {
      await this.destroyCircuit(circuitId);
    }

    onProgress?.({ stage: 'done', percent: 100, circuitId });

    return { proof, publicInputs };
  }

  /** Destroy a specific circuit instance to free WASM memory. */
  async destroyCircuit(circuitId: number): Promise<void> {
    const instance = this.circuits.get(circuitId);
    if (instance) {
      instance.noir.destroy();
      await instance.backend.destroy();
      this.circuits.delete(circuitId);
    }
  }

  /** Destroy all circuit instances. */
  async destroyAll(): Promise<void> {
    for (const [id] of this.circuits) {
      await this.destroyCircuit(id);
    }
  }

  /** Clear the artifact cache. */
  async clearCache(): Promise<void> {
    await this.artifactCache.clear();
  }

  // ---- Private ----

  private async getOrInitCircuit(circuitId: number): Promise<CircuitInstance> {
    const existing = this.circuits.get(circuitId);
    if (existing) return existing;

    // Fetch artifact
    const artifact = await this.artifactCache.get(circuitId);

    // Dynamically import Noir WASM modules (optional peer dependencies)
    const [{ Noir }, { BarretenbergBackend }] = await Promise.all([
      import('@noir-lang/noir_js'),
      import('@noir-lang/backend_barretenberg'),
    ]);

    const backend = new BarretenbergBackend(artifact, { threads: this.threads });
    const noir = new Noir(artifact);
    await noir.init();

    const instance: CircuitInstance = { noir, backend };
    this.circuits.set(circuitId, instance);
    return instance;
  }
}
