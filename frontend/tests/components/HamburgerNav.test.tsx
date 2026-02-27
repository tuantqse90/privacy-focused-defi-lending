import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { HamburgerNav } from '../../src/components/HamburgerNav.js';
import type { Page } from '../../src/store/useAppStore.js';

const NAV_ITEMS: { page: Page; label: string }[] = [
  { page: 'dashboard', label: 'Dashboard' },
  { page: 'deposit', label: 'Deposit' },
  { page: 'explorer', label: 'Explorer' },
  { page: 'settings', label: 'Settings' },
];

describe('HamburgerNav', () => {
  let onNavigate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onNavigate = vi.fn();
  });

  it('renders hamburger button', () => {
    render(<HamburgerNav items={NAV_ITEMS} currentPage="dashboard" onNavigate={onNavigate} />);
    expect(screen.getByTestId('hamburger-btn')).toBeDefined();
  });

  it('opens and shows menu items on click', () => {
    render(<HamburgerNav items={NAV_ITEMS} currentPage="dashboard" onNavigate={onNavigate} />);
    fireEvent.click(screen.getByTestId('hamburger-btn'));
    expect(screen.getByTestId('hamburger-menu')).toBeDefined();
    expect(screen.getByTestId('hamburger-item-dashboard')).toBeDefined();
    expect(screen.getByTestId('hamburger-item-explorer')).toBeDefined();
  });

  it('closes on item click and navigates', () => {
    render(<HamburgerNav items={NAV_ITEMS} currentPage="dashboard" onNavigate={onNavigate} />);
    fireEvent.click(screen.getByTestId('hamburger-btn'));
    fireEvent.click(screen.getByTestId('hamburger-item-explorer'));
    expect(onNavigate).toHaveBeenCalledWith('explorer');
    expect(screen.queryByTestId('hamburger-menu')).toBeNull();
  });

  it('closes on Escape key', () => {
    render(<HamburgerNav items={NAV_ITEMS} currentPage="dashboard" onNavigate={onNavigate} />);
    fireEvent.click(screen.getByTestId('hamburger-btn'));
    expect(screen.getByTestId('hamburger-menu')).toBeDefined();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('hamburger-menu')).toBeNull();
  });

  it('highlights active page', () => {
    render(<HamburgerNav items={NAV_ITEMS} currentPage="explorer" onNavigate={onNavigate} />);
    fireEvent.click(screen.getByTestId('hamburger-btn'));
    const explorerItem = screen.getByTestId('hamburger-item-explorer');
    expect(explorerItem.classList.contains('hamburger-item-active')).toBe(true);
  });

  it('toggles closed on second button click', () => {
    render(<HamburgerNav items={NAV_ITEMS} currentPage="dashboard" onNavigate={onNavigate} />);
    fireEvent.click(screen.getByTestId('hamburger-btn'));
    expect(screen.getByTestId('hamburger-menu')).toBeDefined();
    fireEvent.click(screen.getByTestId('hamburger-btn'));
    expect(screen.queryByTestId('hamburger-menu')).toBeNull();
  });
});
