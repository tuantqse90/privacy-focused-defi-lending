import { describe, it, expect, vi } from 'vitest';
import { withRetry } from '../src/retry.js';

function mockResponse(status: number, body: unknown = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: `Status ${status}`,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as Response;
}

describe('withRetry', () => {
  it('should return result on success', async () => {
    const fn = vi.fn().mockResolvedValue(mockResponse(200, { data: 'ok' }));
    const result = await withRetry(fn, (r) => r.json(), { maxAttempts: 3, baseDelay: 1 });
    expect(result).toEqual({ data: 'ok' });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('should retry on 503 and succeed', async () => {
    const fn = vi.fn()
      .mockResolvedValueOnce(mockResponse(503))
      .mockResolvedValueOnce(mockResponse(200, { ok: true }));
    const result = await withRetry(fn, (r) => r.json(), { maxAttempts: 3, baseDelay: 1 });
    expect(result).toEqual({ ok: true });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('should throw after max attempts', async () => {
    const fn = vi.fn().mockResolvedValue(mockResponse(503));
    await expect(
      withRetry(fn, (r) => r.json(), { maxAttempts: 2, baseDelay: 1 }),
    ).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
