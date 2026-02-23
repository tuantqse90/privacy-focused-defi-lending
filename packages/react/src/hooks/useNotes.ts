import { useState, useEffect, useCallback } from 'react';
import { type Note, NoteStatus } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export interface UseNotesResult {
  notes: Note[];
  activeNotes: Note[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useNotes(): UseNotesResult {
  const { client } = usePrivacyContext();
  const [notes, setNotes] = useState<Note[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [fetchCount, setFetchCount] = useState(0);

  const refetch = useCallback(() => {
    setFetchCount((c) => c + 1);
  }, []);

  useEffect(() => {
    if (!client) {
      setNotes([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      const allNotes = client.getNotes();
      setNotes(allNotes);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsLoading(false);
    }
  }, [client, fetchCount]);

  const activeNotes = notes.filter((n) => n.status === NoteStatus.Active);

  return { notes, activeNotes, isLoading, error, refetch };
}
