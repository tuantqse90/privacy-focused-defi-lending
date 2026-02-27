import '../../tests/setup.js';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { ThemeToggle } from '../../src/components/ThemeToggle.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('ThemeToggle', () => {
  beforeEach(() => {
    useAppStore.setState({ theme: 'dark' });
  });

  it('renders with correct initial label', () => {
    render(<ThemeToggle />);
    expect(screen.getByTestId('theme-toggle').textContent).toBe('Light');
  });

  it('toggles to light theme on click', () => {
    render(<ThemeToggle />);
    fireEvent.click(screen.getByTestId('theme-toggle'));
    expect(useAppStore.getState().theme).toBe('light');
  });

  it('shows Dark label when in light mode', () => {
    useAppStore.setState({ theme: 'light' });
    render(<ThemeToggle />);
    expect(screen.getByTestId('theme-toggle').textContent).toBe('Dark');
  });

  it('toggles back to dark from light', () => {
    useAppStore.setState({ theme: 'light' });
    render(<ThemeToggle />);
    fireEvent.click(screen.getByTestId('theme-toggle'));
    expect(useAppStore.getState().theme).toBe('dark');
  });

  it('has correct aria-label', () => {
    render(<ThemeToggle />);
    expect(screen.getByTestId('theme-toggle').getAttribute('aria-label')).toBe('Switch to light mode');
  });
});
