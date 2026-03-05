import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import { axe } from 'vitest-axe';
import * as matchers from 'vitest-axe/matchers';
import { renderWithProviders } from '../helpers.js';
import { useAppStore } from '../../src/store/useAppStore.js';

expect.extend(matchers);

// Mock lucide-react for Layout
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

vi.mock('../../src/hooks/usePrivacyKey.js', () => ({
  usePrivacyKey: () => ({ status: 'idle', error: null, deriveKey: vi.fn(), isConnected: false }),
}));

import { LandingPage } from '../../src/pages/LandingPage.js';
import { ConnectForm } from '../../src/components/ConnectForm.js';
import { ShadowLogo } from '../../src/components/ShadowLogo.js';
import { WalletButton } from '../../src/components/WalletButton.js';
import { TxHistoryList } from '../../src/components/TxHistoryList.js';
import { Layout } from '../../src/components/Layout.js';

describe('Accessibility (axe)', () => {
  beforeEach(() => {
    useAppStore.setState({ currentPage: 'dashboard', theme: 'dark', sidebarCollapsed: false, language: 'en' });
  });

  it('LandingPage has no a11y violations', async () => {
    const { container } = renderWithProviders(<LandingPage />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('ConnectForm has no a11y violations', async () => {
    const { container } = render(<ConnectForm />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('ShadowLogo has no a11y violations', async () => {
    const { container } = render(<ShadowLogo />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('WalletButton has no a11y violations', async () => {
    const { container } = render(<WalletButton />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('TxHistoryList empty state has no a11y violations', async () => {
    const { container } = renderWithProviders(<TxHistoryList entries={[]} />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('TxHistoryList with entries has no a11y violations', async () => {
    const entries = [
      { type: 'deposit', txHash: '0x' + 'ab'.repeat(32), timestamp: Date.now(), status: 'confirmed' as const },
    ];
    const { container } = renderWithProviders(<TxHistoryList entries={entries} />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('Layout has no a11y violations', async () => {
    const { container } = render(
      <Layout><div>Content</div></Layout>,
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
