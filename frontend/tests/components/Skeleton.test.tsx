import '../../tests/setup.js';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { SkeletonBox, SkeletonKPICard, SkeletonTable } from '../../src/components/Skeleton.js';

describe('SkeletonBox', () => {
  it('renders with skeleton class', () => {
    render(<SkeletonBox />);
    const el = screen.getByTestId('skeleton-box');
    expect(el.className).toContain('skeleton');
  });
});

describe('SkeletonKPICard', () => {
  it('renders glass-card with skeleton children', () => {
    render(<SkeletonKPICard />);
    const card = screen.getByTestId('skeleton-kpi-card');
    expect(card.className).toContain('glass-card');
    const skeletons = card.querySelectorAll('.skeleton');
    expect(skeletons.length).toBe(2);
  });
});

describe('SkeletonTable', () => {
  it('renders default 5 rows and 4 cols', () => {
    render(<SkeletonTable />);
    const table = screen.getByTestId('skeleton-table');
    const rows = table.querySelectorAll('tbody tr');
    expect(rows.length).toBe(5);
    const headerCells = table.querySelectorAll('thead th');
    expect(headerCells.length).toBe(4);
  });

  it('respects custom rows and cols', () => {
    render(<SkeletonTable rows={3} cols={2} />);
    const table = screen.getByTestId('skeleton-table');
    const rows = table.querySelectorAll('tbody tr');
    expect(rows.length).toBe(3);
    const headerCells = table.querySelectorAll('thead th');
    expect(headerCells.length).toBe(2);
  });
});
