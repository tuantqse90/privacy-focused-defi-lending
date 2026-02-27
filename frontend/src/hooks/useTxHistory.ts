import { useCallback } from 'react';
import { MerkleTreeClient } from '@privacy-defi/sdk';
import { useAppStore } from '../store/useAppStore.js';
import { DEFAULT_CONFIG } from '../config.js';

export function useTxHistory() {
  const { txHistory, lastSyncedBlock, addTx, setLastSyncedBlock } = useAppStore();

  const fetchEvents = useCallback(async () => {
    try {
      const client = new MerkleTreeClient(DEFAULT_CONFIG.indexerUrl);
      const events = await client.getEvents(lastSyncedBlock, 100);

      let maxBlock = lastSyncedBlock;
      for (const event of events) {
        const eventType = event.eventType.toLowerCase();
        addTx({
          type: eventType,
          txHash: event.txHash,
          timestamp: Date.now(),
          status: 'confirmed',
        });
        if (event.blockNumber > maxBlock) {
          maxBlock = event.blockNumber;
        }
      }

      if (maxBlock > lastSyncedBlock) {
        setLastSyncedBlock(maxBlock + 1);
      }
    } catch {
      // Silently fail — indexer may be unavailable
    }
  }, [lastSyncedBlock, addTx, setLastSyncedBlock]);

  return { txHistory, fetchEvents };
}
