import { RelayerError } from '@privacy-defi/core';

/** Options for retry behavior. */
export interface RetryOptions {
  /** Maximum number of attempts (default: 3). */
  maxAttempts?: number;
  /** Base delay in ms for exponential backoff (default: 1000). */
  baseDelay?: number;
  /** Maximum delay in ms (default: 10000). */
  maxDelay?: number;
  /** HTTP status codes that should trigger a retry (default: [429, 500, 502, 503, 504]). */
  retryableStatuses?: number[];
}

const DEFAULT_RETRYABLE = [429, 500, 502, 503, 504];

/**
 * Execute a fetch-based operation with exponential backoff retry.
 * Only retries on network errors or retryable HTTP status codes.
 */
export async function withRetry<T>(
  fn: () => Promise<Response>,
  parse: (res: Response) => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelay = options.baseDelay ?? 1000;
  const maxDelay = options.maxDelay ?? 10000;
  const retryable = options.retryableStatuses ?? DEFAULT_RETRYABLE;

  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fn();

      if (response.ok) {
        return await parse(response);
      }

      if (retryable.includes(response.status) && attempt < maxAttempts) {
        lastError = new RelayerError(
          `HTTP ${response.status}: ${response.statusText}`,
          response.status,
        );
        await sleep(Math.min(baseDelay * 2 ** (attempt - 1), maxDelay));
        continue;
      }

      // Non-retryable error or last attempt
      const body = await response.text().catch(() => 'Unknown error');
      throw new RelayerError(
        `HTTP ${response.status}: ${body}`,
        response.status,
      );
    } catch (error) {
      if (error instanceof RelayerError && !retryable.includes(error.statusCode ?? 0)) {
        throw error;
      }
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < maxAttempts) {
        await sleep(Math.min(baseDelay * 2 ** (attempt - 1), maxDelay));
        continue;
      }
    }
  }

  throw lastError ?? new RelayerError('Max retry attempts exceeded');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
