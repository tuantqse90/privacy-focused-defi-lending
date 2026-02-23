/**
 * Wire-format types matching the Python relayer Pydantic models.
 * These use snake_case to match the API exactly.
 */

/** Request body for POST /relay */
export interface RelayRequestWire {
  operation_type: string;
  proof: string;
  public_inputs: string[];
  relayer_fee: string;
}

/** Response from POST /relay */
export interface RelayResponseWire {
  tx_hash: string;
  status: string;
}

/** Response from GET /status/{tx_hash} */
export interface TxStatusResponseWire {
  tx_hash: string;
  status: string;
  block_number: number | null;
  gas_used: number | null;
}

/** Response from GET /fee-estimate */
export interface FeeEstimateResponseWire {
  operation_type: string;
  estimated_gas: number;
  gas_price_wei: number;
  fee_wei: number;
}

/** Error response from the API */
export interface ErrorResponseWire {
  error: string;
  code: number;
  detail: string | null;
}

/** Health check response from GET /health */
export interface HealthResponseWire {
  status: string;
}
