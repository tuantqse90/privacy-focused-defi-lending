import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  ArrowDownToLine,
  HandCoins,
  RotateCcw,
  ArrowUpFromLine,
  Search,
  FileText,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Moon,
  Sun,
} from 'lucide-react';
import type { Page } from '../store/useAppStore.js';
import { useAppStore } from '../store/useAppStore.js';
import { WalletButton } from './WalletButton.js';
import { HamburgerNav } from './HamburgerNav.js';
import { ShadowLogo } from './ShadowLogo.js';
import { LanguageSelector } from './LanguageSelector.js';

const NAV_ITEMS: { page: Page; labelKey: string; icon: React.ElementType }[] = [
  { page: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { page: 'deposit', labelKey: 'nav.deposit', icon: ArrowDownToLine },
  { page: 'borrow', labelKey: 'nav.borrow', icon: HandCoins },
  { page: 'repay', labelKey: 'nav.repay', icon: RotateCcw },
  { page: 'withdraw', labelKey: 'nav.withdraw', icon: ArrowUpFromLine },
  { page: 'explorer', labelKey: 'nav.explorer', icon: Search },
  { page: 'docs', labelKey: 'nav.docs', icon: FileText },
  { page: 'settings', labelKey: 'nav.settings', icon: Settings },
];

const MOBILE_NAV_ITEMS = NAV_ITEMS.slice(0, 5);

export function Layout({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation('common');
  const { currentPage, setPage, theme, toggleTheme, sidebarCollapsed, toggleSidebar } = useAppStore();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  return (
    <div className="flex min-h-screen">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-[10000] focus:px-6 focus:py-3 focus:bg-monad-purple focus:text-white focus:rounded-b-lg focus:left-1/2 focus:-translate-x-1/2">
        {t('skipToContent')}
      </a>

      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col fixed top-0 left-0 h-screen bg-monad-surface/80 backdrop-blur-xl border-r border-monad-border z-40 transition-all duration-300 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
        data-testid="sidebar"
      >
        <div className={`flex items-center h-16 border-b border-monad-border px-4 ${sidebarCollapsed ? 'justify-center' : 'gap-3'}`}>
          <ShadowLogo size={32} className="shrink-0" />
          {!sidebarCollapsed && (
            <span className="text-lg font-bold text-monad-text whitespace-nowrap">{t('appName')}</span>
          )}
        </div>

        <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = currentPage === item.page;
            const label = t(item.labelKey);
            return (
              <button
                key={item.page}
                onClick={() => setPage(item.page)}
                className={`flex items-center gap-3 w-full rounded-lg text-sm font-medium transition-colors duration-150 ${
                  sidebarCollapsed ? 'justify-center px-2 py-3' : 'px-3 py-2.5'
                } ${
                  isActive
                    ? 'bg-gradient-to-r from-monad-purple to-monad-purple-dark text-white shadow-lg shadow-monad-purple/25'
                    : 'text-monad-muted hover:text-monad-text hover:bg-monad-border/40'
                }`}
                data-testid={`nav-${item.page}`}
                title={sidebarCollapsed ? label : undefined}
              >
                <Icon size={20} className="shrink-0" />
                {!sidebarCollapsed && <span>{label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-monad-border p-2 space-y-1">
          <LanguageSelector collapsed={sidebarCollapsed} />
          <button
            onClick={toggleTheme}
            className={`flex items-center gap-3 w-full rounded-lg text-sm text-monad-muted hover:text-monad-text hover:bg-monad-border/40 transition-colors ${
              sidebarCollapsed ? 'justify-center px-2 py-3' : 'px-3 py-2.5'
            }`}
            data-testid="theme-toggle"
            aria-label={theme === 'dark' ? t('theme.switchToLight') : t('theme.switchToDark')}
          >
            {theme === 'dark' ? <Moon size={20} className="shrink-0" /> : <Sun size={20} className="shrink-0" />}
            {!sidebarCollapsed && <span>{theme === 'dark' ? t('theme.darkMode') : t('theme.lightMode')}</span>}
          </button>
          <button
            onClick={toggleSidebar}
            className={`flex items-center gap-3 w-full rounded-lg text-sm text-monad-muted hover:text-monad-text hover:bg-monad-border/40 transition-colors ${
              sidebarCollapsed ? 'justify-center px-2 py-3' : 'px-3 py-2.5'
            }`}
            data-testid="sidebar-toggle"
            aria-label={sidebarCollapsed ? t('sidebar.expand') : t('sidebar.collapseSidebar')}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            {!sidebarCollapsed && <span>{t('sidebar.collapse')}</span>}
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ${
        sidebarCollapsed ? 'lg:ml-[72px]' : 'lg:ml-64'
      }`}>
        {/* Sticky top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between h-16 px-4 sm:px-6 border-b border-monad-border bg-monad-bg/80 backdrop-blur-xl" data-testid="app-header">
          <div className="lg:hidden">
            <ShadowLogo size={32} />
          </div>
          <div className="hidden lg:block text-sm text-monad-muted">
            {t(NAV_ITEMS.find((n) => n.page === currentPage)?.labelKey ?? 'nav.dashboard')}
          </div>
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <HamburgerNav
                items={NAV_ITEMS.slice(5).map((i) => ({ page: i.page, label: t(i.labelKey) }))}
                currentPage={currentPage}
                onNavigate={setPage}
              />
            </div>
            <WalletButton compact />
          </div>
        </header>

        <main id="main-content" className="flex-1 px-4 sm:px-6 py-6 pb-24 lg:pb-6">
          {children}
        </main>

        <footer className="border-t border-monad-border py-4 px-4 sm:px-6 text-center text-xs text-monad-muted">
          <span>{t('appName')}</span>
          {' · '}
          <span>{t('poweredBy')}{' '}
            <a href="https://monad.xyz" target="_blank" rel="noopener noreferrer" className="text-monad-purple hover:text-monad-cyan transition-colors">
              Monad
            </a>
          </span>
        </footer>
      </div>

      {/* Mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around h-16 bg-monad-surface/90 backdrop-blur-xl border-t border-monad-border" data-testid="mobile-nav" aria-label="Mobile navigation">
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.page;
          return (
            <button
              key={item.page}
              onClick={() => setPage(item.page)}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full text-xs transition-colors ${
                isActive ? 'text-monad-purple' : 'text-monad-muted'
              }`}
              data-testid={`mobile-nav-${item.page}`}
            >
              <Icon size={20} />
              <span>{t(item.labelKey)}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
