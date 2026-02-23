/**
 * Commitment, owner, and nullifier computation.
 * Must match circuits/lib/src/lib.nr exactly.
 *
 * - compute_commitment(owner, asset, amount, debt, debt_asset, protocol, nonce)
 *   = pedersen_hash([owner, asset, amount, debt, debt_asset, protocol, nonce])
 *
 * - compute_owner(secret_key) = pedersen_hash([secret_key])
 *
 * - compute_nullifier(key, commitment, action_nonce)
 *   = pedersen_hash([key, commitment, action_nonce])
 */

import { pedersenHash } from './pedersen.js';

/** Pad a bigint to 32-byte hex. */
function bigintToBytes32(value: bigint): `0x${string}` {
  return `0x${value.toString(16).padStart(64, '0')}` as `0x${string}`;
}

/** Pad an address (20 bytes) to 32-byte hex. */
function addressToBytes32(addr: `0x${string}`): `0x${string}` {
  return `0x${addr.slice(2).padStart(64, '0')}` as `0x${string}`;
}

/** Pad a number to 32-byte hex. */
function numberToBytes32(n: number): `0x${string}` {
  return `0x${n.toString(16).padStart(64, '0')}` as `0x${string}`;
}

/**
 * Compute the owner field from a secret key.
 * owner = pedersen_hash([secret_key])
 */
export function computeOwner(secretKey: `0x${string}`): `0x${string}` {
  const key = secretKey.length === 66 ? secretKey : (`0x${secretKey.slice(2).padStart(64, '0')}` as `0x${string}`);
  return pedersenHash([key]);
}

/**
 * Compute the UTXO note commitment.
 * commitment = pedersen_hash([owner, asset, amount, debt, debt_asset, protocol, nonce])
 */
export function computeCommitment(params: {
  owner: `0x${string}`;
  asset: `0x${string}`;
  amount: bigint;
  debt: bigint;
  debtAsset: `0x${string}`;
  protocol: number;
  nonce: bigint;
}): `0x${string}` {
  const inputs: `0x${string}`[] = [
    params.owner.length === 66 ? params.owner : (`0x${params.owner.slice(2).padStart(64, '0')}` as `0x${string}`),
    addressToBytes32(params.asset),
    bigintToBytes32(params.amount),
    bigintToBytes32(params.debt),
    addressToBytes32(params.debtAsset),
    numberToBytes32(params.protocol),
    bigintToBytes32(params.nonce),
  ];
  return pedersenHash(inputs);
}

/**
 * Compute the nullifier for spending a note.
 * nullifier = pedersen_hash([secret_key, commitment, action_nonce])
 */
export function computeNullifier(
  secretKey: `0x${string}`,
  commitment: `0x${string}`,
  actionNonce: bigint,
): `0x${string}` {
  const key = secretKey.length === 66 ? secretKey : (`0x${secretKey.slice(2).padStart(64, '0')}` as `0x${string}`);
  const comm = commitment.length === 66 ? commitment : (`0x${commitment.slice(2).padStart(64, '0')}` as `0x${string}`);
  return pedersenHash([key, comm, bigintToBytes32(actionNonce)]);
}

export { bigintToBytes32, addressToBytes32, numberToBytes32 };
