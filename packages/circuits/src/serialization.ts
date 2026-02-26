/**
 * Serialization helpers for bigint values across Web Worker boundaries.
 *
 * structuredClone (used by postMessage) cannot handle bigint values.
 * We use a sentinel prefix "__bigint__:" to encode/decode them.
 */

const BIGINT_PREFIX = '__bigint__:';

/** Deep-convert bigint values to sentinel strings for postMessage transfer. */
export function serializeProofInput<T>(input: T): T {
  if (typeof input === 'bigint') {
    return `${BIGINT_PREFIX}${input.toString()}` as unknown as T;
  }
  if (typeof input === 'boolean' || typeof input === 'number' || typeof input === 'string' || input === null || input === undefined) {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => serializeProofInput(item)) as unknown as T;
  }
  if (typeof input === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      result[key] = serializeProofInput(value);
    }
    return result as T;
  }
  return input;
}

/** Deep-convert sentinel strings back to bigint values after postMessage transfer. */
export function deserializeProofInput<T>(input: T): T {
  if (typeof input === 'string' && input.startsWith(BIGINT_PREFIX)) {
    return BigInt(input.slice(BIGINT_PREFIX.length)) as unknown as T;
  }
  if (typeof input === 'boolean' || typeof input === 'number' || typeof input === 'string' || input === null || input === undefined) {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => deserializeProofInput(item)) as unknown as T;
  }
  if (typeof input === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      result[key] = deserializeProofInput(value);
    }
    return result as T;
  }
  return input;
}
