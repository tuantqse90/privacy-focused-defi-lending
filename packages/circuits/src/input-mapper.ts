/**
 * Input mapper — converts TypeScript proof input types to flat
 * Record<string, string> for Noir witness generation.
 *
 * Noir expects all inputs as decimal string field elements.
 * Hex addresses/hashes → BigInt → decimal string.
 * Arrays (merkle path) → indexed keys: `siblings_0`, `siblings_1`, etc.
 */

import type {
  DepositProofInput,
  BorrowProofInput,
  RepayProofInput,
  WithdrawProofInput,
  LiquidateProofInput,
} from '@privacy-defi/core';

/** Convert a hex string (0x-prefixed or not) to decimal string. */
export function hexToDecimal(hex: string): string {
  const stripped = hex.startsWith('0x') ? hex.slice(2) : hex;
  return BigInt('0x' + stripped).toString(10);
}

/** Convert a bigint to decimal string. */
function bigintToDecimal(value: bigint): string {
  return value.toString(10);
}

/** Convert a boolean to "0" or "1". */
function boolToDecimal(value: boolean): string {
  return value ? '1' : '0';
}

/** Map Merkle path arrays to indexed keys. */
function mapMerklePath(
  siblings: `0x${string}`[],
  pathIndices: number[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (let i = 0; i < siblings.length; i++) {
    result[`siblings_${i}`] = hexToDecimal(siblings[i]);
    result[`path_indices_${i}`] = pathIndices[i].toString(10);
  }
  return result;
}

/**
 * Map deposit proof inputs to Noir witness format.
 *
 * Noir circuit signature:
 *   fn main(secret_key, amount, asset, protocol, nonce) -> (commitment)
 * Public inputs: commitment, amount, asset, protocol
 */
export function mapDepositInputs(
  input: DepositProofInput & { owner?: `0x${string}`; nonce?: bigint; secretKey?: `0x${string}` },
): Record<string, string> {
  const mapped: Record<string, string> = {
    amount: bigintToDecimal(input.amount),
    asset: hexToDecimal(input.asset),
    protocol: input.protocol.toString(10),
  };

  if (input.secretKey) {
    mapped['secret_key'] = hexToDecimal(input.secretKey);
  }
  if (input.nonce !== undefined) {
    mapped['nonce'] = bigintToDecimal(input.nonce);
  }
  if (input.owner) {
    mapped['owner'] = hexToDecimal(input.owner);
  }

  return mapped;
}

/**
 * Map borrow proof inputs to Noir witness format.
 */
export function mapBorrowInputs(input: BorrowProofInput): Record<string, string> {
  return {
    // Private inputs
    secret_key: hexToDecimal(input.secretKey),
    owner: hexToDecimal(input.note.owner),
    asset: hexToDecimal(input.note.asset),
    amount: bigintToDecimal(input.note.amount),
    debt: bigintToDecimal(input.note.debt),
    debt_asset: hexToDecimal(input.note.debtAsset),
    protocol: input.note.protocol.toString(10),
    nonce: bigintToDecimal(input.note.nonce),
    new_nonce: bigintToDecimal(input.newNonce),
    action_nonce: bigintToDecimal(input.actionNonce),
    leaf_index: input.leafIndex.toString(10),
    ...mapMerklePath(input.merklePath.siblings, input.merklePath.pathIndices),
    // Public inputs
    merkle_root: hexToDecimal(input.merklePath.root),
    borrow_amount: bigintToDecimal(input.borrowAmount),
    recipient: hexToDecimal(input.recipient),
    price_collateral: bigintToDecimal(input.priceCollateral),
    price_debt: bigintToDecimal(input.priceDebt),
    liquidation_threshold: bigintToDecimal(input.liquidationThreshold),
    relayer_fee: bigintToDecimal(input.relayerFee),
    max_relayer_fee: bigintToDecimal(input.maxRelayerFee),
  };
}

/**
 * Map repay proof inputs to Noir witness format.
 */
export function mapRepayInputs(input: RepayProofInput): Record<string, string> {
  return {
    secret_key: hexToDecimal(input.secretKey),
    owner: hexToDecimal(input.note.owner),
    asset: hexToDecimal(input.note.asset),
    amount: bigintToDecimal(input.note.amount),
    debt: bigintToDecimal(input.note.debt),
    debt_asset: hexToDecimal(input.note.debtAsset),
    protocol: input.note.protocol.toString(10),
    nonce: bigintToDecimal(input.note.nonce),
    new_nonce: bigintToDecimal(input.newNonce),
    action_nonce: bigintToDecimal(input.actionNonce),
    leaf_index: input.leafIndex.toString(10),
    ...mapMerklePath(input.merklePath.siblings, input.merklePath.pathIndices),
    merkle_root: hexToDecimal(input.merklePath.root),
    repay_amount: bigintToDecimal(input.repayAmount),
    relayer_fee: bigintToDecimal(input.relayerFee),
    max_relayer_fee: bigintToDecimal(input.maxRelayerFee),
  };
}

/**
 * Map withdraw proof inputs to Noir witness format.
 */
export function mapWithdrawInputs(input: WithdrawProofInput): Record<string, string> {
  return {
    secret_key: hexToDecimal(input.secretKey),
    owner: hexToDecimal(input.note.owner),
    asset: hexToDecimal(input.note.asset),
    amount: bigintToDecimal(input.note.amount),
    debt: bigintToDecimal(input.note.debt),
    debt_asset: hexToDecimal(input.note.debtAsset),
    protocol: input.note.protocol.toString(10),
    nonce: bigintToDecimal(input.note.nonce),
    new_nonce: bigintToDecimal(input.newNonce),
    action_nonce: bigintToDecimal(input.actionNonce),
    leaf_index: input.leafIndex.toString(10),
    ...mapMerklePath(input.merklePath.siblings, input.merklePath.pathIndices),
    merkle_root: hexToDecimal(input.merklePath.root),
    withdraw_amount: bigintToDecimal(input.withdrawAmount),
    recipient: hexToDecimal(input.recipient),
    price_collateral: bigintToDecimal(input.priceCollateral),
    price_debt: bigintToDecimal(input.priceDebt),
    liquidation_threshold: bigintToDecimal(input.liquidationThreshold),
    relayer_fee: bigintToDecimal(input.relayerFee),
    max_relayer_fee: bigintToDecimal(input.maxRelayerFee),
    is_full_withdrawal: boolToDecimal(input.isFullWithdrawal),
  };
}

/**
 * Map liquidate proof inputs to Noir witness format.
 */
export function mapLiquidateInputs(input: LiquidateProofInput): Record<string, string> {
  return {
    secret_key: hexToDecimal(input.secretKey),
    owner: hexToDecimal(input.note.owner),
    asset: hexToDecimal(input.note.asset),
    amount: bigintToDecimal(input.note.amount),
    debt: bigintToDecimal(input.note.debt),
    debt_asset: hexToDecimal(input.note.debtAsset),
    protocol: input.note.protocol.toString(10),
    nonce: bigintToDecimal(input.note.nonce),
    new_nonce: bigintToDecimal(input.newNonce),
    action_nonce: bigintToDecimal(input.actionNonce),
    leaf_index: input.leafIndex.toString(10),
    ...mapMerklePath(input.merklePath.siblings, input.merklePath.pathIndices),
    merkle_root: hexToDecimal(input.merklePath.root),
    liquidation_amount: bigintToDecimal(input.liquidationAmount),
    debt_to_cover: bigintToDecimal(input.debtToCover),
    liquidator_address: hexToDecimal(input.liquidatorAddress),
    price_collateral: bigintToDecimal(input.priceCollateral),
    price_debt: bigintToDecimal(input.priceDebt),
    liquidation_threshold: bigintToDecimal(input.liquidationThreshold),
    bonus: bigintToDecimal(input.bonus),
    close_factor: bigintToDecimal(input.closeFactor),
  };
}
