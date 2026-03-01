/**
 * Integration tests for real Noir WASM proof generation.
 *
 * These tests exercise the full NoirProver pipeline against actual compiled
 * circuit artifacts located in frontend/public/circuits/.
 *
 * Gated by NOIR_WASM_TEST=true environment variable. Without it, the entire
 * suite is skipped — this avoids CI failures when @noir-lang WASM packages
 * are not installed or when running quick local test iterations.
 *
 * Typical invocation:
 *   NOIR_WASM_TEST=true pnpm --filter @privacy-defi/circuits test
 */

import { describe, it, expect, afterAll, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CIRCUIT_IDS, PI_COUNTS } from '@privacy-defi/core';
import { computeOwner, computeCommitment } from '@privacy-defi/core';
import { NoirProver } from '../src/noir-prover.js';
import { ArtifactCache } from '../src/artifact-cache.js';
import type { CircuitArtifact } from '../src/artifact-cache.js';
import { hexToDecimal, mapDepositInputs } from '../src/input-mapper.js';
import type { ProofProgress } from '@privacy-defi/core';

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROJECT_ROOT = resolve(__dirname, '..', '..', '..');
const ARTIFACTS_DIR = resolve(PROJECT_ROOT, 'frontend', 'public', 'circuits');

const CIRCUIT_FILES: Record<number, string> = {
  [CIRCUIT_IDS.DEPOSIT]: resolve(ARTIFACTS_DIR, 'deposit.json'),
  [CIRCUIT_IDS.BORROW]: resolve(ARTIFACTS_DIR, 'borrow.json'),
  [CIRCUIT_IDS.REPAY]: resolve(ARTIFACTS_DIR, 'repay.json'),
  [CIRCUIT_IDS.WITHDRAW]: resolve(ARTIFACTS_DIR, 'withdraw.json'),
  [CIRCUIT_IDS.LIQUIDATE]: resolve(ARTIFACTS_DIR, 'liquidate.json'),
};

const CIRCUIT_NAMES_MAP: Record<number, string> = {
  [CIRCUIT_IDS.DEPOSIT]: 'deposit',
  [CIRCUIT_IDS.BORROW]: 'borrow',
  [CIRCUIT_IDS.REPAY]: 'repay',
  [CIRCUIT_IDS.WITHDRAW]: 'withdraw',
  [CIRCUIT_IDS.LIQUIDATE]: 'liquidate',
};

// ---------------------------------------------------------------------------
// Env gate
// ---------------------------------------------------------------------------

const NOIR_WASM_ENABLED = process.env.NOIR_WASM_TEST === 'true';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Read a circuit artifact JSON from disk (no fetch required). */
function loadArtifactFromDisk(circuitId: number): CircuitArtifact {
  const filePath = CIRCUIT_FILES[circuitId];
  if (!filePath || !existsSync(filePath)) {
    throw new Error(`Circuit artifact not found: ${filePath}`);
  }
  return JSON.parse(readFileSync(filePath, 'utf-8')) as CircuitArtifact;
}

/**
 * Build a NoirProver whose ArtifactCache.get() reads from disk instead of
 * calling fetch(). This sidesteps the file:// URL limitation in Node.js
 * and the IndexedDB dependency (which does not exist in Node).
 */
function createDiskBackedProver(): NoirProver {
  const prover = new NoirProver({ threads: 1, destroyAfterProof: false });

  // Patch the private artifactCache to read from disk.
  // We construct a fresh ArtifactCache and override its get() method so that
  // it returns artifacts loaded directly from the filesystem.
  const diskCache = new ArtifactCache('/unused');
  const memoryStore = new Map<number, CircuitArtifact>();

  diskCache.get = async (circuitId: number): Promise<CircuitArtifact> => {
    const cached = memoryStore.get(circuitId);
    if (cached) return cached;
    const artifact = loadArtifactFromDisk(circuitId);
    memoryStore.set(circuitId, artifact);
    return artifact;
  };

  // Replace the private field. The cast is necessary because artifactCache
  // is private.
  (prover as unknown as { artifactCache: ArtifactCache }).artifactCache = diskCache;

  return prover;
}

// ---------------------------------------------------------------------------
// Test values matching the deposit circuit's Noir test_deposit_valid_commitment
// ---------------------------------------------------------------------------

// These mirror the Noir test values: owner = 0x1234, nonce = 0xabcd
const TEST_SECRET_KEY = '0x0000000000000000000000000000000000000000000000000000000000001234' as `0x${string}`;
const TEST_OWNER_HEX = computeOwner(TEST_SECRET_KEY);
const TEST_NONCE = 42n;
const TEST_AMOUNT = 1000000000000000000n; // 1 ETH in wei
const TEST_ASSET = '0x000000000000000000000000000000000000000000000000000000000000dead' as `0x${string}`;
const TEST_PROTOCOL = 0;
const ZERO_ADDR = '0x0000000000000000000000000000000000000000000000000000000000000000' as `0x${string}`;

// Compute the expected commitment using the same Poseidon hash the circuit uses.
const TEST_COMMITMENT = computeCommitment({
  owner: TEST_OWNER_HEX,
  asset: TEST_ASSET,
  amount: TEST_AMOUNT,
  debt: 0n,
  debtAsset: ZERO_ADDR,
  protocol: TEST_PROTOCOL,
  nonce: TEST_NONCE,
});

// ===========================================================================
// Suite 1: Artifact structure validation (always runs, no WASM needed)
// ===========================================================================

describe('Circuit artifact structure (disk)', () => {
  it.each(Object.entries(CIRCUIT_NAMES_MAP))(
    'should load %s artifact with required fields',
    (idStr) => {
      const circuitId = Number(idStr);
      const filePath = CIRCUIT_FILES[circuitId];
      expect(existsSync(filePath), `Artifact file missing: ${filePath}`).toBe(true);

      const artifact = loadArtifactFromDisk(circuitId);

      // Noir compiled JSON must have a bytecode and abi
      expect(artifact).toHaveProperty('bytecode');
      expect(typeof artifact.bytecode).toBe('string');
      expect((artifact.bytecode as string).length).toBeGreaterThan(0);

      expect(artifact).toHaveProperty('abi');
      expect(typeof artifact.abi).toBe('object');
    },
  );

  it('should have correct parameter names in deposit artifact ABI', () => {
    const artifact = loadArtifactFromDisk(CIRCUIT_IDS.DEPOSIT);
    const abi = artifact.abi as { parameters: Array<{ name: string; type: { kind: string } }> };

    expect(abi.parameters).toBeDefined();
    expect(Array.isArray(abi.parameters)).toBe(true);

    const paramNames = abi.parameters.map((p) => p.name);
    // The deposit circuit takes: owner, nonce (private) + commitment, amount, asset, protocol (public)
    expect(paramNames).toContain('owner');
    expect(paramNames).toContain('nonce');
  });

  it('should have all 5 circuit artifacts present', () => {
    const ids = [
      CIRCUIT_IDS.DEPOSIT,
      CIRCUIT_IDS.BORROW,
      CIRCUIT_IDS.REPAY,
      CIRCUIT_IDS.WITHDRAW,
      CIRCUIT_IDS.LIQUIDATE,
    ];
    for (const id of ids) {
      expect(
        existsSync(CIRCUIT_FILES[id]),
        `Missing artifact for circuit ${CIRCUIT_NAMES_MAP[id]}`,
      ).toBe(true);
    }
  });
});

// ===========================================================================
// Suite 2: Input mapper integration (always runs, no WASM needed)
// ===========================================================================

describe('Input mapper with real values', () => {
  it('should map deposit inputs to decimal strings for Noir', () => {
    const mapped = mapDepositInputs({
      commitment: TEST_COMMITMENT,
      amount: TEST_AMOUNT,
      asset: TEST_ASSET,
      protocol: TEST_PROTOCOL,
      owner: TEST_OWNER_HEX,
      nonce: TEST_NONCE,
    });

    // All values must be decimal strings (Noir field elements)
    expect(mapped.amount).toBe(TEST_AMOUNT.toString(10));
    expect(mapped.asset).toBe(hexToDecimal(TEST_ASSET));
    expect(mapped.protocol).toBe(TEST_PROTOCOL.toString(10));
    expect(mapped.owner).toBe(hexToDecimal(TEST_OWNER_HEX));
    expect(mapped.nonce).toBe(TEST_NONCE.toString(10));

    // No value should contain 0x prefix (Noir expects pure decimal)
    for (const [, value] of Object.entries(mapped)) {
      expect(value).not.toMatch(/^0x/);
    }
  });

  it('should produce consistent owner from secret key', () => {
    const owner1 = computeOwner(TEST_SECRET_KEY);
    const owner2 = computeOwner(TEST_SECRET_KEY);
    expect(owner1).toBe(owner2);
    expect(owner1).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('should produce consistent commitment from same inputs', () => {
    const c1 = computeCommitment({
      owner: TEST_OWNER_HEX,
      asset: TEST_ASSET,
      amount: TEST_AMOUNT,
      debt: 0n,
      debtAsset: ZERO_ADDR,
      protocol: TEST_PROTOCOL,
      nonce: TEST_NONCE,
    });
    expect(c1).toBe(TEST_COMMITMENT);
    expect(c1).toMatch(/^0x[0-9a-f]{64}$/);
  });
});

// ===========================================================================
// Suite 3: Real WASM proving (only when NOIR_WASM_TEST=true)
// ===========================================================================

describe.skipIf(!NOIR_WASM_ENABLED)(
  'NoirProver real WASM proving (NOIR_WASM_TEST=true)',
  () => {
    let prover: NoirProver;

    // Allow up to 120s per test — WASM proof generation is slow,
    // especially on first run when Barretenberg must initialize.
    const PROVING_TIMEOUT = 120_000;

    // We create the prover once and reuse across tests to save init time.
    // afterAll cleans up WASM memory.
    prover = createDiskBackedProver();

    afterAll(async () => {
      await prover.destroyAll();
    });

    it(
      'should generate a valid deposit proof',
      async () => {
        // Build the witness inputs — must match the deposit circuit's main() signature:
        //   fn main(owner: Field, nonce: Field, commitment: pub Field, amount: pub Field, asset: pub Field, protocol: pub Field)
        const inputs: Record<string, string> = {
          owner: hexToDecimal(TEST_OWNER_HEX),
          nonce: TEST_NONCE.toString(10),
          commitment: hexToDecimal(TEST_COMMITMENT),
          amount: TEST_AMOUNT.toString(10),
          asset: hexToDecimal(TEST_ASSET),
          protocol: TEST_PROTOCOL.toString(10),
        };

        const result = await prover.prove(CIRCUIT_IDS.DEPOSIT, inputs);

        // Proof must be a 0x-prefixed hex string with non-trivial length
        expect(result.proof).toMatch(/^0x[0-9a-f]+$/);
        expect(result.proof.length).toBeGreaterThan(10);

        // Public inputs count must match PI_COUNTS for deposit (4)
        expect(result.publicInputs).toHaveLength(PI_COUNTS[CIRCUIT_IDS.DEPOSIT]);

        // Each public input must be a 0x-prefixed 32-byte hex string
        for (const pi of result.publicInputs) {
          expect(pi).toMatch(/^0x[0-9a-f]{64}$/);
        }
      },
      PROVING_TIMEOUT,
    );

    it(
      'should fire progress callbacks in correct order',
      async () => {
        const progressEvents: ProofProgress[] = [];
        const onProgress = vi.fn((p: ProofProgress) => {
          progressEvents.push({ ...p });
        });

        const inputs: Record<string, string> = {
          owner: hexToDecimal(TEST_OWNER_HEX),
          nonce: TEST_NONCE.toString(10),
          commitment: hexToDecimal(TEST_COMMITMENT),
          amount: TEST_AMOUNT.toString(10),
          asset: hexToDecimal(TEST_ASSET),
          protocol: TEST_PROTOCOL.toString(10),
        };

        await prover.prove(CIRCUIT_IDS.DEPOSIT, inputs, onProgress);

        // The callback must have been called multiple times
        expect(onProgress).toHaveBeenCalled();
        expect(progressEvents.length).toBeGreaterThanOrEqual(4);

        // Verify stage ordering: loading -> witness -> proving -> done
        const stages = progressEvents.map((e) => e.stage);
        const expectedOrder = ['loading', 'witness', 'proving', 'done'];
        const seenOrder: string[] = [];
        for (const stage of stages) {
          if (seenOrder.length === 0 || seenOrder[seenOrder.length - 1] !== stage) {
            seenOrder.push(stage);
          }
        }
        // seenOrder should be a subsequence containing all expected stages in order
        let idx = 0;
        for (const expected of expectedOrder) {
          const found = seenOrder.indexOf(expected, idx);
          expect(found, `Expected stage '${expected}' after index ${idx}, got order: [${seenOrder.join(', ')}]`).toBeGreaterThanOrEqual(idx);
          idx = found + 1;
        }

        // First event should be loading at 0%
        expect(progressEvents[0].stage).toBe('loading');
        expect(progressEvents[0].percent).toBe(0);

        // Last event should be done at 100%
        const last = progressEvents[progressEvents.length - 1];
        expect(last.stage).toBe('done');
        expect(last.percent).toBe(100);

        // All events should reference the correct circuit ID
        for (const event of progressEvents) {
          expect(event.circuitId).toBe(CIRCUIT_IDS.DEPOSIT);
        }

        // Percent should be monotonically non-decreasing
        for (let i = 1; i < progressEvents.length; i++) {
          expect(
            progressEvents[i].percent,
            `Progress went backwards at index ${i}: ${progressEvents[i - 1].percent} -> ${progressEvents[i].percent}`,
          ).toBeGreaterThanOrEqual(progressEvents[i - 1].percent);
        }
      },
      PROVING_TIMEOUT,
    );

    it(
      'should reject invalid witness inputs (wrong commitment)',
      async () => {
        // Use a deliberately wrong commitment — the circuit should reject it
        const badCommitment = '0x' + '1'.repeat(64);
        const inputs: Record<string, string> = {
          owner: hexToDecimal(TEST_OWNER_HEX),
          nonce: TEST_NONCE.toString(10),
          commitment: hexToDecimal(badCommitment as `0x${string}`),
          amount: TEST_AMOUNT.toString(10),
          asset: hexToDecimal(TEST_ASSET),
          protocol: TEST_PROTOCOL.toString(10),
        };

        await expect(prover.prove(CIRCUIT_IDS.DEPOSIT, inputs)).rejects.toThrow();
      },
      PROVING_TIMEOUT,
    );

    it(
      'should reject zero amount (circuit constraint)',
      async () => {
        // The deposit circuit asserts amount != 0
        const zeroAmountCommitment = computeCommitment({
          owner: TEST_OWNER_HEX,
          asset: TEST_ASSET,
          amount: 0n,
          debt: 0n,
          debtAsset: ZERO_ADDR,
          protocol: TEST_PROTOCOL,
          nonce: TEST_NONCE,
        });

        const inputs: Record<string, string> = {
          owner: hexToDecimal(TEST_OWNER_HEX),
          nonce: TEST_NONCE.toString(10),
          commitment: hexToDecimal(zeroAmountCommitment),
          amount: '0',
          asset: hexToDecimal(TEST_ASSET),
          protocol: TEST_PROTOCOL.toString(10),
        };

        await expect(prover.prove(CIRCUIT_IDS.DEPOSIT, inputs)).rejects.toThrow();
      },
      PROVING_TIMEOUT,
    );

    it(
      'should reuse cached circuit instance on second proof',
      async () => {
        const inputs: Record<string, string> = {
          owner: hexToDecimal(TEST_OWNER_HEX),
          nonce: TEST_NONCE.toString(10),
          commitment: hexToDecimal(TEST_COMMITMENT),
          amount: TEST_AMOUNT.toString(10),
          asset: hexToDecimal(TEST_ASSET),
          protocol: TEST_PROTOCOL.toString(10),
        };

        // First proof (may init circuit)
        const result1 = await prover.prove(CIRCUIT_IDS.DEPOSIT, inputs);

        // Second proof (should reuse cached instance — faster)
        const result2 = await prover.prove(CIRCUIT_IDS.DEPOSIT, inputs);

        // Both should produce valid proofs
        expect(result1.proof).toMatch(/^0x[0-9a-f]+$/);
        expect(result2.proof).toMatch(/^0x[0-9a-f]+$/);
        expect(result1.publicInputs).toHaveLength(PI_COUNTS[CIRCUIT_IDS.DEPOSIT]);
        expect(result2.publicInputs).toHaveLength(PI_COUNTS[CIRCUIT_IDS.DEPOSIT]);

        // Public inputs should be identical (same witness)
        expect(result2.publicInputs).toEqual(result1.publicInputs);
      },
      PROVING_TIMEOUT,
    );

    it(
      'should clean up with destroyAll without error',
      async () => {
        // Create a fresh prover, prove something, then destroy
        const ephemeralProver = createDiskBackedProver();

        const inputs: Record<string, string> = {
          owner: hexToDecimal(TEST_OWNER_HEX),
          nonce: TEST_NONCE.toString(10),
          commitment: hexToDecimal(TEST_COMMITMENT),
          amount: TEST_AMOUNT.toString(10),
          asset: hexToDecimal(TEST_ASSET),
          protocol: TEST_PROTOCOL.toString(10),
        };

        await ephemeralProver.prove(CIRCUIT_IDS.DEPOSIT, inputs);

        // destroyAll should not throw
        await expect(ephemeralProver.destroyAll()).resolves.toBeUndefined();

        // destroyAll on an already-destroyed prover should also be safe
        await expect(ephemeralProver.destroyAll()).resolves.toBeUndefined();
      },
      PROVING_TIMEOUT,
    );

    it(
      'should work with destroyAfterProof=true',
      async () => {
        const autoDestroyProver = createDiskBackedProver();
        // Patch destroyAfterProof to true
        (autoDestroyProver as unknown as { destroyAfterProof: boolean }).destroyAfterProof = true;

        const inputs: Record<string, string> = {
          owner: hexToDecimal(TEST_OWNER_HEX),
          nonce: TEST_NONCE.toString(10),
          commitment: hexToDecimal(TEST_COMMITMENT),
          amount: TEST_AMOUNT.toString(10),
          asset: hexToDecimal(TEST_ASSET),
          protocol: TEST_PROTOCOL.toString(10),
        };

        const result = await autoDestroyProver.prove(CIRCUIT_IDS.DEPOSIT, inputs);
        expect(result.proof).toMatch(/^0x[0-9a-f]+$/);
        expect(result.publicInputs).toHaveLength(PI_COUNTS[CIRCUIT_IDS.DEPOSIT]);

        // The internal circuits map should be empty after destroyAfterProof
        const circuits = (autoDestroyProver as unknown as { circuits: Map<number, unknown> }).circuits;
        expect(circuits.size).toBe(0);

        // A second proof should still work (re-initializes the circuit)
        const result2 = await autoDestroyProver.prove(CIRCUIT_IDS.DEPOSIT, inputs);
        expect(result2.proof).toMatch(/^0x[0-9a-f]+$/);

        await autoDestroyProver.destroyAll();
      },
      PROVING_TIMEOUT,
    );
  },
);
