import '../setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { EmptyDashboard } from '../../src/components/EmptyDashboard.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('EmptyDashboard', () => {
  beforeEach(() => {
    useAppStore.setState({ currentPage: 'dashboard' });
  });

  it('renders empty state with CTA', () => {
    render(<EmptyDashboard />);
    expect(screen.getByTestId('empty-dashboard')).toBeDefined();
    expect(screen.getByText('empty.title')).toBeDefined();
    expect(screen.getByTestId('first-deposit-btn')).toBeDefined();
  });

  it('shows 3-step guide', () => {
    render(<EmptyDashboard />);
    expect(screen.getByText('empty.depositTitle')).toBeDefined();
    expect(screen.getByText('empty.borrowTitle')).toBeDefined();
    expect(screen.getByText('empty.withdrawTitle')).toBeDefined();
  });

  it('navigates to deposit page on CTA click', () => {
    render(<EmptyDashboard />);
    fireEvent.click(screen.getByTestId('first-deposit-btn'));
    expect(useAppStore.getState().currentPage).toBe('deposit');
  });
});
