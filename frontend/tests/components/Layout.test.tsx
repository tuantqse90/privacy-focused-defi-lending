import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { useAppStore } from '../../src/store/useAppStore.js';

vi.mock('lucide-react', () => {
  const icon = (props: any) => <span {...props} />;
  return {
    LayoutDashboard: icon, ArrowDownToLine: icon, HandCoins: icon, RotateCcw: icon,
    ArrowUpFromLine: icon, Search: icon, FileText: icon, Settings: icon,
    PanelLeftClose: icon, PanelLeftOpen: icon, Moon: icon, Sun: icon, Globe: icon,
    MoreVertical: icon, X: icon,
  };
});

vi.mock('../../src/hooks/useAnalytics.js', () => ({
  useAnalytics: () => ({ track: vi.fn() }),
}));

import { Layout } from '../../src/components/Layout.js';

describe('Layout', () => {
  beforeEach(() => {
    useAppStore.setState({ currentPage: 'dashboard', theme: 'dark', sidebarCollapsed: false });
  });

  it('renders header and footer', () => {
    render(<Layout><div data-testid="child">Content</div></Layout>);
    expect(screen.getByTestId('app-header')).toBeDefined();
    expect(screen.getByText('Content')).toBeDefined();
  });

  it('renders sidebar with navigation buttons', () => {
    render(<Layout><div /></Layout>);
    expect(screen.getByTestId('sidebar')).toBeDefined();
    expect(screen.getByTestId('nav-dashboard')).toBeDefined();
    expect(screen.getByTestId('nav-deposit')).toBeDefined();
    expect(screen.getByTestId('nav-settings')).toBeDefined();
  });

  it('navigates on nav button click', () => {
    render(<Layout><div /></Layout>);
    fireEvent.click(screen.getByTestId('nav-deposit'));
    expect(useAppStore.getState().currentPage).toBe('deposit');
  });

  it('toggles theme', () => {
    render(<Layout><div /></Layout>);
    expect(useAppStore.getState().theme).toBe('dark');
    fireEvent.click(screen.getByTestId('theme-toggle'));
    expect(useAppStore.getState().theme).toBe('light');
  });

  it('toggles sidebar collapse', () => {
    render(<Layout><div /></Layout>);
    const initial = useAppStore.getState().sidebarCollapsed;
    fireEvent.click(screen.getByTestId('sidebar-toggle'));
    expect(useAppStore.getState().sidebarCollapsed).toBe(!initial);
  });

  it('renders mobile bottom nav', () => {
    render(<Layout><div /></Layout>);
    expect(screen.getByTestId('mobile-nav')).toBeDefined();
    expect(screen.getByTestId('mobile-nav-dashboard')).toBeDefined();
  });

  it('renders skip-to-content link', () => {
    render(<Layout><div /></Layout>);
    const link = document.querySelector('a[href="#main-content"]');
    expect(link).toBeDefined();
  });
});
