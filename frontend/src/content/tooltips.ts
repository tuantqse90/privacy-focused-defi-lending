/**
 * Educational tooltip content for ShadowLend UI.
 * Each tooltip has a title and description explaining a privacy/DeFi concept.
 */

import { useTranslation } from 'react-i18next';

export interface TooltipContent {
  title: string;
  description: string;
}

/** Static tooltip map for backward compatibility with non-component code. */
export const TOOLTIPS: Record<string, TooltipContent> = {
  anonymitySet: {
    title: 'Anonymity Set',
    description:
      'The number of active notes using the same denomination tier. More users in your tier means stronger privacy — an observer cannot distinguish your deposit from others.',
  },
  healthFactor: {
    title: 'Health Factor',
    description:
      'Ratio of your collateral value to borrowed debt. Below 1.0, your position may be liquidated. The ZK circuit proves your position is healthy without revealing exact amounts.',
  },
  denominations: {
    title: 'Fixed Denominations',
    description:
      'Deposits use fixed amounts (0.1, 1, 10, 100 ETH) so every deposit in a tier looks identical on-chain. This prevents amount-based correlation attacks.',
  },
  nullifier: {
    title: 'Nullifier',
    description:
      'A unique value derived from your secret key and note. When you spend a note, the nullifier is published to prevent double-spending — without revealing which note was spent.',
  },
  merkleTree: {
    title: 'Merkle Tree',
    description:
      'An append-only tree storing all note commitments. Your ZK proof shows your note exists in the tree without revealing which leaf it occupies.',
  },
  privacyKey: {
    title: 'Privacy Key',
    description:
      'Derived from your wallet signature. Used to create note commitments and generate ZK proofs. It never leaves your browser and cannot be recovered by anyone else.',
  },
  zkProof: {
    title: 'ZK Proof',
    description:
      'A Zero-Knowledge proof demonstrates that your transaction is valid (correct ownership, sufficient collateral) without revealing the underlying values.',
  },
  relayer: {
    title: 'Relayer',
    description:
      'A gasless relay service that submits your transactions on-chain. The relayer cannot see your private data — only the proof and public inputs.',
  },
  freshAddress: {
    title: 'Fresh Address',
    description:
      'Use a new Ethereum address for withdrawals to break the link between your deposit and withdrawal. This maximizes your transaction privacy.',
  },
  noteStatus: {
    title: 'Note Status',
    description:
      'Active notes hold your funds and can be used for borrowing or withdrawal. Spent notes have been nullified (consumed) in a transaction.',
  },
};

/**
 * React hook that returns localized tooltip content for a given key.
 * Falls back to the static TOOLTIPS map if the key is not found in the locale.
 */
export function useTooltip(key: string): TooltipContent {
  const { t } = useTranslation('tooltips');
  return {
    title: t(`${key}.title`),
    description: t(`${key}.description`),
  };
}
