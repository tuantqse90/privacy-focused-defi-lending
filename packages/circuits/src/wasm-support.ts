/**
 * WebAssembly capability detection.
 *
 * Checks for WASM and BigInt support required by Noir WASM proving.
 * Returns actionable error messages when features are missing.
 */

export interface WasmSupportResult {
  /** Whether all required features are supported. */
  supported: boolean;
  /** Whether WebAssembly is available. */
  hasWebAssembly: boolean;
  /** Whether BigInt is available (required for field arithmetic). */
  hasBigInt: boolean;
  /** Whether WebAssembly.instantiateStreaming is available (preferred loading path). */
  hasStreamingCompilation: boolean;
  /** Human-readable error message if not supported. */
  errorMessage: string | null;
}

/**
 * Check if the runtime supports Noir WASM proving.
 *
 * Requirements:
 * - WebAssembly (basic instantiation)
 * - BigInt (field arithmetic in BN254)
 * - WebAssembly.instantiateStreaming (optional but preferred)
 */
export function checkWasmSupport(): WasmSupportResult {
  const hasWasm = typeof WebAssembly !== 'undefined';
  const hasBigIntSupport = typeof BigInt !== 'undefined';
  const hasStreaming =
    hasWasm && typeof WebAssembly.instantiateStreaming === 'function';

  const missing: string[] = [];

  if (!hasWasm) {
    missing.push(
      'WebAssembly is not supported. Please use a modern browser (Chrome 57+, Firefox 52+, Safari 11+).',
    );
  }

  if (!hasBigIntSupport) {
    missing.push(
      'BigInt is not supported. Please update your browser to a version that supports BigInt (Chrome 67+, Firefox 68+, Safari 14+).',
    );
  }

  return {
    supported: hasWasm && hasBigIntSupport,
    hasWebAssembly: hasWasm,
    hasBigInt: hasBigIntSupport,
    hasStreamingCompilation: hasStreaming,
    errorMessage: missing.length > 0 ? missing.join(' ') : null,
  };
}
