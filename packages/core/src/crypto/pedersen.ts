/**
 * Poseidon hash over BN254 scalar field.
 *
 * Replaces the keccak256 placeholder — now delegates to the full Poseidon
 * implementation in poseidon.ts, matching PoseidonT3.sol and Noir circuits.
 */

import { poseidonHash } from './poseidon.js';

/**
 * Hash field elements using Poseidon over BN254.
 * Matches the Noir circuit hash functions (hash_1 through hash_7).
 */
export { poseidonHash };

/**
 * Hash left and right children in the Merkle tree.
 * Matches PositionManager.sol _hashLeftRight (PoseidonT3).
 */
export function hashLeftRight(left: `0x${string}`, right: `0x${string}`): `0x${string}` {
  return poseidonHash([left, right]);
}

// ─────────────────────────────────────────────────────────────
// Byte utilities (kept for ecies.ts and other consumers)
// ─────────────────────────────────────────────────────────────

/** Convert hex string to Uint8Array. */
export function hexToBytes(hex: `0x${string}`): Uint8Array {
  const stripped = hex.slice(2);
  const padded = stripped.length % 2 === 0 ? stripped : '0' + stripped;
  const bytes = new Uint8Array(padded.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/** Convert Uint8Array to 0x-prefixed hex string. */
export function bytesToHex(bytes: Uint8Array): `0x${string}` {
  let hex = '0x';
  for (const b of bytes) {
    hex += b.toString(16).padStart(2, '0');
  }
  return hex as `0x${string}`;
}

// ─────────────────────────────────────────────────────────────
// keccak256 (kept for ECIES key derivation — not ZK-related)
// ─────────────────────────────────────────────────────────────

function keccak256(data: Uint8Array): `0x${string}` {
  const RC = [
    0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
    0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
    0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
    0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
    0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
    0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
  ];

  const ROTC = [
    1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44,
  ];

  const PI = [
    10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1,
  ];

  const MASK64 = 0xffffffffffffffffn;

  function rot64(x: bigint, n: number): bigint {
    return ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK64;
  }

  function keccakF(state: bigint[]): void {
    for (let round = 0; round < 24; round++) {
      const C = new Array<bigint>(5);
      for (let x = 0; x < 5; x++) {
        C[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
      }
      const D = new Array<bigint>(5);
      for (let x = 0; x < 5; x++) {
        D[x] = C[(x + 4) % 5] ^ rot64(C[(x + 1) % 5], 1);
      }
      for (let x = 0; x < 5; x++) {
        for (let y = 0; y < 5; y++) {
          state[x + 5 * y] = (state[x + 5 * y] ^ D[x]) & MASK64;
        }
      }

      const B = new Array<bigint>(25).fill(0n);
      B[0] = state[0];
      let current = state[1];
      for (let t = 0; t < 24; t++) {
        const idx = PI[t];
        B[idx] = rot64(current, ROTC[t]);
        current = state[idx];
      }

      for (let y = 0; y < 5; y++) {
        for (let x = 0; x < 5; x++) {
          state[x + 5 * y] = (B[x + 5 * y] ^ (~B[(x + 1) % 5 + 5 * y] & B[(x + 2) % 5 + 5 * y])) & MASK64;
        }
      }

      state[0] = (state[0] ^ RC[round]) & MASK64;
    }
  }

  const rate = 136;
  const blockCount = Math.floor(data.length / rate) + 1;
  const padded = new Uint8Array(blockCount * rate);
  padded.set(data);
  padded[data.length] = 0x01;
  padded[padded.length - 1] |= 0x80;

  const state = new Array<bigint>(25).fill(0n);
  for (let block = 0; block < blockCount; block++) {
    for (let i = 0; i < rate / 8; i++) {
      const offset = block * rate + i * 8;
      let lane = 0n;
      for (let b = 0; b < 8; b++) {
        lane |= BigInt(padded[offset + b]) << BigInt(b * 8);
      }
      state[i] ^= lane;
    }
    keccakF(state);
  }

  const result = new Uint8Array(32);
  for (let i = 0; i < 4; i++) {
    for (let b = 0; b < 8; b++) {
      result[i * 8 + b] = Number((state[i] >> BigInt(b * 8)) & 0xffn);
    }
  }

  return bytesToHex(result);
}

export { keccak256 as keccak256Raw };
