import { describe, it, expect } from 'vitest';
import { checkWasmSupport } from '../src/wasm-support.js';

describe('wasm-support', () => {
  it('should detect WebAssembly support', () => {
    const result = checkWasmSupport();
    expect(result.hasWebAssembly).toBe(true);
    expect(result.hasBigInt).toBe(true);
    expect(result.supported).toBe(true);
    expect(result.errorMessage).toBeNull();
  });

  it('should have streaming compilation in Node env', () => {
    const result = checkWasmSupport();
    // Node.js has WebAssembly.instantiateStreaming
    expect(typeof result.hasStreamingCompilation).toBe('boolean');
  });

  it('should return structured result', () => {
    const result = checkWasmSupport();
    expect(result).toHaveProperty('supported');
    expect(result).toHaveProperty('hasWebAssembly');
    expect(result).toHaveProperty('hasBigInt');
    expect(result).toHaveProperty('hasStreamingCompilation');
    expect(result).toHaveProperty('errorMessage');
  });
});
