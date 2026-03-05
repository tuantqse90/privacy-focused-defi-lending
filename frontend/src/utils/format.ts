/**
 * Format a bigint amount to human-readable string with decimals.
 * @param amount Amount in wei (18 decimals)
 * @param decimals Number of decimal places to show (default 4)
 */
export function formatAmount(amount: bigint, decimals = 4): string {
  const divisor = 10n ** 18n;
  const whole = amount / divisor;
  const fraction = amount % divisor;

  if (fraction === 0n) return whole.toString();

  const fractionStr = fraction.toString().padStart(18, '0').slice(0, decimals);
  // Remove trailing zeros
  const trimmed = fractionStr.replace(/0+$/, '');
  if (!trimmed) return whole.toString();
  return `${whole}.${trimmed}`;
}

/**
 * Format an address with checksum-style display (first 6 + last 4).
 */
export function formatAddress(address: string): string {
  if (address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/**
 * Shorten a hex string for display.
 */
export function shortenHex(hex: string, chars = 6): string {
  if (hex.length <= chars * 2 + 2) return hex;
  return `${hex.slice(0, chars + 2)}...${hex.slice(-chars)}`;
}

/**
 * Build a Monad explorer URL for a transaction hash.
 */
export function getExplorerTxUrl(txHash: string): string {
  return `https://explorer.monad.xyz/tx/${txHash}`;
}

/**
 * Format a timestamp into a human-readable relative time string.
 */
export function timeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

/**
 * Parse a human-readable amount string to bigint (18 decimals).
 */
export function parseAmount(value: string): bigint {
  const trimmed = value.trim();
  if (!trimmed || trimmed === '0') return 0n;

  const parts = trimmed.split('.');
  const whole = BigInt(parts[0]);

  if (parts.length === 1) return whole * 10n ** 18n;

  const fractionStr = parts[1].slice(0, 18).padEnd(18, '0');
  const fraction = BigInt(fractionStr);

  return whole * 10n ** 18n + fraction;
}
