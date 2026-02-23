/** Convert a bigint to 0x-prefixed 32-byte hex string. */
export function bigintToHex(value: bigint): `0x${string}` {
  return `0x${value.toString(16).padStart(64, '0')}` as `0x${string}`;
}

/** Convert a 0x-prefixed hex string to bigint. */
export function hexToBigint(hex: string): bigint {
  const stripped = hex.startsWith('0x') ? hex.slice(2) : hex;
  return BigInt('0x' + stripped);
}

/** Format an array of values as bytes32 public inputs. */
export function formatPublicInputs(values: (bigint | `0x${string}` | number | boolean)[]): `0x${string}`[] {
  return values.map((v) => {
    if (typeof v === 'boolean') {
      return bigintToHex(v ? 1n : 0n);
    }
    if (typeof v === 'number') {
      return bigintToHex(BigInt(v));
    }
    if (typeof v === 'bigint') {
      return bigintToHex(v);
    }
    // Already hex string — normalize to 32 bytes
    const stripped = v.startsWith('0x') ? v.slice(2) : v;
    return `0x${stripped.padStart(64, '0')}` as `0x${string}`;
  });
}
