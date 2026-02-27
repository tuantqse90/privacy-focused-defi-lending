import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { NotesList } from '../../src/components/NotesList.js';

const mockNotes = [
  {
    commitment: '0xaaa111222333444555666777888999000aaabbbcccdddeeefff000111' as `0x${string}`,
    owner: '0xbbb' as `0x${string}`,
    asset: '0xccc111222333444555666777888999000aaabbbcc' as `0x${string}`,
    amount: 1000000000000000000n,
    debt: 500000000000000000n,
    debtAsset: '0xddd' as `0x${string}`,
    protocol: 0,
    nonce: 1n,
    status: 'active' as const,
    leafIndex: 0,
  },
  {
    commitment: '0xbbb111222333444555666777888999000aaabbbcccdddeeefff000222' as `0x${string}`,
    owner: '0xbbb' as `0x${string}`,
    asset: '0xccc111222333444555666777888999000aaabbbcc' as `0x${string}`,
    amount: 2000000000000000000n,
    debt: 0n,
    debtAsset: '0x0000000000000000000000000000000000000000' as `0x${string}`,
    protocol: 0,
    nonce: 2n,
    status: 'spent' as const,
    leafIndex: 1,
  },
];

describe('NotesList', () => {
  it('renders notes', () => {
    render(<NotesList notes={mockNotes} />);
    expect(screen.getByTestId('notes-list')).toBeDefined();
    const rows = screen.getAllByTestId('note-row');
    expect(rows).toHaveLength(2);
  });

  it('shows empty state', () => {
    render(<NotesList notes={[]} />);
    expect(screen.getByTestId('notes-empty')).toBeDefined();
  });

  it('displays status badges', () => {
    render(<NotesList notes={mockNotes} />);
    const badges = document.querySelectorAll('.status-badge');
    expect(badges).toHaveLength(2);
  });

  it('calls onSelect when row is clicked', () => {
    const onSelect = vi.fn();
    render(<NotesList notes={mockNotes} onSelect={onSelect} />);
    const rows = screen.getAllByTestId('note-row');
    fireEvent.click(rows[0]);
    expect(onSelect).toHaveBeenCalledWith(mockNotes[0]);
  });

  it('highlights selected row', () => {
    const onSelect = vi.fn();
    render(
      <NotesList
        notes={mockNotes}
        onSelect={onSelect}
        selectedCommitment={mockNotes[0].commitment}
      />,
    );
    const rows = screen.getAllByTestId('note-row');
    expect(rows[0].className).toContain('note-row-selected');
    expect(rows[1].className).not.toContain('note-row-selected');
  });

  it('supports keyboard navigation with Enter', () => {
    const onSelect = vi.fn();
    render(<NotesList notes={mockNotes} onSelect={onSelect} />);
    const rows = screen.getAllByTestId('note-row');
    fireEvent.keyDown(rows[0], { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(mockNotes[0]);
  });
});
