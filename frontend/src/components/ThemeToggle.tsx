import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.js';

export function ThemeToggle() {
  const { theme, toggleTheme } = useAppStore();

  return (
    <button
      className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-monad-muted hover:text-monad-text hover:bg-monad-border/40 transition-colors"
      onClick={toggleTheme}
      data-testid="theme-toggle"
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
    >
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
      <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
    </button>
  );
}
