import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { formatAmount, formatAddress, shortenHex, parseAmount, getExplorerTxUrl, timeAgo } from '../../src/utils/format.js';

describe('formatAmount', () => {
  it('formats whole numbers', () => {
    expect(formatAmount(1000000000000000000n)).toBe('1');
    expect(formatAmount(0n)).toBe('0');
  });

  it('formats fractional amounts', () => {
    expect(formatAmount(1500000000000000000n)).toBe('1.5');
    expect(formatAmount(100000000000000n)).toBe('0.0001');
  });

  it('trims trailing zeros', () => {
    expect(formatAmount(1100000000000000000n)).toBe('1.1');
  });
});

describe('formatAddress', () => {
  it('shortens a full address', () => {
    expect(formatAddress('0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2')).toBe('0xC02a...6Cc2');
  });

  it('returns short addresses unchanged', () => {
    expect(formatAddress('0xabcde')).toBe('0xabcde');
  });
});

describe('parseAmount', () => {
  it('parses whole numbers', () => {
    expect(parseAmount('1')).toBe(1000000000000000000n);
    expect(parseAmount('100')).toBe(100000000000000000000n);
  });

  it('parses fractional amounts', () => {
    expect(parseAmount('1.5')).toBe(1500000000000000000n);
    expect(parseAmount('0.001')).toBe(1000000000000000n);
  });

  it('handles zero and empty', () => {
    expect(parseAmount('0')).toBe(0n);
    expect(parseAmount('')).toBe(0n);
  });
});

describe('shortenHex', () => {
  it('shortens long hex strings', () => {
    expect(shortenHex('0xabcdef1234567890abcdef1234567890abcdef12')).toBe('0xabcdef...cdef12');
  });
});

describe('getExplorerTxUrl', () => {
  it('builds correct Monad explorer URL', () => {
    expect(getExplorerTxUrl('0xabc123')).toBe('https://explorer.monad.xyz/tx/0xabc123');
  });

  it('handles full tx hash', () => {
    const hash = '0x' + 'ab'.repeat(32);
    expect(getExplorerTxUrl(hash)).toBe(`https://explorer.monad.xyz/tx/${hash}`);
  });
});

describe('timeAgo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-04T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns "just now" for recent timestamps', () => {
    expect(timeAgo(Date.now() - 30_000)).toBe('just now');
  });

  it('returns minutes ago', () => {
    expect(timeAgo(Date.now() - 5 * 60_000)).toBe('5m ago');
  });

  it('returns hours ago', () => {
    expect(timeAgo(Date.now() - 2 * 3600_000)).toBe('2h ago');
  });

  it('returns days ago', () => {
    expect(timeAgo(Date.now() - 3 * 86400_000)).toBe('3d ago');
  });
});
