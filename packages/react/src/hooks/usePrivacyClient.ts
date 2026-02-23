import type { PrivacyClient } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export function usePrivacyClient(): PrivacyClient | null {
  const { client } = usePrivacyContext();
  return client;
}
