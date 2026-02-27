import React, { useEffect } from 'react';
import type { Page } from '../store/useAppStore.js';
import { useAppStore } from '../store/useAppStore.js';
import { WalletButton } from './WalletButton.js';
import { ThemeToggle } from './ThemeToggle.js';

const NAV_ITEMS: { page: Page; label: string }[] = [
  { page: 'dashboard', label: 'Dashboard' },
  { page: 'deposit', label: 'Deposit' },
  { page: 'borrow', label: 'Borrow' },
  { page: 'repay', label: 'Repay' },
  { page: 'withdraw', label: 'Withdraw' },
  { page: 'settings', label: 'Settings' },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { currentPage, setPage, theme } = useAppStore();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  return (
    <div className="app-layout">
      <header className="app-header">
        <h1 className="app-title">ShadowLend</h1>
        <nav className="app-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.page}
              className={`nav-btn ${currentPage === item.page ? 'active' : ''}`}
              onClick={() => setPage(item.page)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <ThemeToggle />
        <div className="connection-status">
          <WalletButton compact />
        </div>
      </header>
      <main className="app-main">{children}</main>
      <footer className="app-footer">
        <span>ShadowLend</span>
        {' · '}
        <span>Powered by{' '}
          <a href="https://monad.xyz" target="_blank" rel="noopener noreferrer">Monad</a>
        </span>
      </footer>
    </div>
  );
}
