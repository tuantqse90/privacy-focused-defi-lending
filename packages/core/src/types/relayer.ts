/** Operation types supported by the relayer. */
export enum OperationType {
  Borrow = 'borrow',
  Repay = 'repay',
  Withdraw = 'withdraw',
  Liquidate = 'liquidate',
}

/** Lending protocol identifiers. */
export enum Protocol {
  Morpho = 0,
  Curvance = 1,
  TownSquare = 2,
}

/** Request payload for the relay endpoint. */
export interface RelayRequest {
  operationType: OperationType;
  proof: `0x${string}`;
  publicInputs: `0x${string}`[];
  relayerFee: bigint;
}

/** Response from the relay endpoint. */
export interface RelayResponse {
  txHash: string;
  status: string;
}

/** Transaction status from the status endpoint. */
export interface TxStatus {
  txHash: string;
  status: 'pending' | 'confirmed' | 'failed' | 'not_found';
  blockNumber?: number;
  gasUsed?: number;
}

/** Fee estimate from the fee-estimate endpoint. */
export interface FeeEstimate {
  operationType: string;
  estimatedGas: number;
  gasPriceWei: number;
  feeWei: number;
}
