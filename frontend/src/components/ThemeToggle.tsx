import React from 'react';
import { useAppStore } from '../store/useAppStore.js';

export function ThemeToggle() {
  const { theme, toggleTheme } = useAppStore();

  return (
    <button
      className="nav-btn"
      onClick={toggleTheme}
      data-testid="theme-toggle"
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
    >
      {theme === 'dark' ? 'Light' : 'Dark'}
    </button>
  );
}
