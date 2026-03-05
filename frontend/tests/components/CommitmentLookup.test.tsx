import '../../tests/setup.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { CommitmentLookup } from '../../src/components/CommitmentLookup.js';

const mockResult = {
  commitment: '0xabc123',
  status: 'active',
  blockNumber: 100,
  txHash: '0x' + 'ab'.repeat(32),
  hasEncryptedData: true,
  storageMode: 'full',
  keyVersion: 1,
};

describe('CommitmentLookup', () => {
  it('renders search input and button', () => {
    render(<CommitmentLookup onSearch={vi.fn()} />);
    expect(screen.getByTestId('commitment-input')).toBeDefined();
    expect(screen.getByTestId('commitment-search-btn')).toBeDefined();
  });

  it('disables button when query is empty', () => {
    render(<CommitmentLookup onSearch={vi.fn()} />);
    const btn = screen.getByTestId('commitment-search-btn') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it('shows not found when search returns null', async () => {
    const onSearch = vi.fn().mockResolvedValue(null);
    render(<CommitmentLookup onSearch={onSearch} />);

    fireEvent.change(screen.getByTestId('commitment-input'), { target: { value: '0xabc' } });
    fireEvent.click(screen.getByTestId('commitment-search-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('commitment-not-found')).toBeDefined();
    });
  });

  it('shows result card when search returns data', async () => {
    const onSearch = vi.fn().mockResolvedValue(mockResult);
    render(<CommitmentLookup onSearch={onSearch} />);

    fireEvent.change(screen.getByTestId('commitment-input'), { target: { value: '0xabc' } });
    fireEvent.click(screen.getByTestId('commitment-search-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('commitment-result')).toBeDefined();
    });
  });

  it('renders explorer link in result', async () => {
    const onSearch = vi.fn().mockResolvedValue(mockResult);
    render(<CommitmentLookup onSearch={onSearch} />);

    fireEvent.change(screen.getByTestId('commitment-input'), { target: { value: '0xabc' } });
    fireEvent.click(screen.getByTestId('commitment-search-btn'));

    await waitFor(() => {
      const link = screen.getByTestId('commitment-result').querySelector('a');
      expect(link?.getAttribute('href')).toContain('explorer.monad.xyz/tx/');
    });
  });

  it('triggers search on Enter key', async () => {
    const onSearch = vi.fn().mockResolvedValue(null);
    render(<CommitmentLookup onSearch={onSearch} />);

    const input = screen.getByTestId('commitment-input');
    fireEvent.change(input, { target: { value: '0xabc' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledWith('0xabc');
    });
  });
});
