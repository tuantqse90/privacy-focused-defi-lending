/**
 * Device capability detection for mobile-optimized proof generation.
 *
 * Determines thread count, memory constraints, and concurrency limits
 * based on the runtime environment (mobile vs desktop, RAM, CPU cores).
 */

export interface DeviceCapabilities {
  /** Whether the device is detected as mobile. */
  isMobile: boolean;
  /** Recommended number of WASM threads (1 on mobile, up to 4 on desktop). */
  recommendedThreads: number;
  /** Maximum concurrent proof generations. */
  maxConcurrency: number;
  /** Whether SharedArrayBuffer is available (required for multi-threading). */
  hasSharedArrayBuffer: boolean;
  /** Estimated device memory in GB (if available via navigator.deviceMemory). */
  estimatedMemoryGB: number | null;
  /** Whether to destroy WASM backend after each proof to save memory. */
  shouldDestroyAfterProof: boolean;
}

/** Check if the user agent indicates a mobile device. */
export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
}

/** Check if SharedArrayBuffer is available (requires COOP/COEP headers). */
export function hasSharedArrayBuffer(): boolean {
  return typeof SharedArrayBuffer !== 'undefined';
}

/** Get the number of logical CPU cores. */
function getCoreCount(): number {
  if (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) {
    return navigator.hardwareConcurrency;
  }
  return 2; // conservative default
}

/** Get estimated device memory in GB (Chrome-only API). */
function getDeviceMemory(): number | null {
  if (typeof navigator !== 'undefined' && 'deviceMemory' in navigator) {
    return (navigator as { deviceMemory?: number }).deviceMemory ?? null;
  }
  return null;
}

/**
 * Detect device capabilities and recommend proving parameters.
 *
 * Mobile strategy: single thread, destroy WASM after each proof (50-100MB per instance).
 * Desktop strategy: keep backends alive for reuse, up to 4 threads.
 */
export function detectDeviceCapabilities(): DeviceCapabilities {
  const mobile = isMobileDevice();
  const sharedArrayBufferAvailable = hasSharedArrayBuffer();
  const cores = getCoreCount();
  const memoryGB = getDeviceMemory();

  // Mobile: always single-threaded, always destroy after proof
  if (mobile) {
    return {
      isMobile: true,
      recommendedThreads: 1,
      maxConcurrency: 1,
      hasSharedArrayBuffer: sharedArrayBufferAvailable,
      estimatedMemoryGB: memoryGB,
      shouldDestroyAfterProof: true,
    };
  }

  // Desktop: multi-thread if SharedArrayBuffer available
  const threads = sharedArrayBufferAvailable ? Math.min(cores, 4) : 1;

  // Low memory desktop (< 4GB) — still destroy after proof
  const lowMemory = memoryGB !== null && memoryGB < 4;

  return {
    isMobile: false,
    recommendedThreads: threads,
    maxConcurrency: lowMemory ? 1 : Math.min(2, Math.floor(cores / 2)),
    hasSharedArrayBuffer: sharedArrayBufferAvailable,
    estimatedMemoryGB: memoryGB,
    shouldDestroyAfterProof: lowMemory,
  };
}
