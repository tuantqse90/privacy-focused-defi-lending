/**
 * Shared style constants extracted from form components.
 * Mobile-first: taller inputs, larger text to prevent iOS zoom, 48px touch targets.
 */

export const INPUT =
  'w-full max-w-lg px-3 py-3 sm:py-2 bg-monad-surface border border-monad-border rounded-lg text-monad-text font-mono text-base sm:text-sm focus:outline-none focus:border-monad-purple focus:ring-2 focus:ring-monad-purple/15';

export const BTN_PRIMARY =
  'px-5 py-2 min-h-[48px] sm:min-h-0 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all';

export const BTN_SECONDARY =
  'px-4 py-2 min-h-[48px] sm:min-h-0 rounded-lg text-sm font-medium bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors';
