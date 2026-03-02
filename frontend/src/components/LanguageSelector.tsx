import React, { useState, useRef, useEffect } from 'react';
import { Globe } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { SUPPORTED_LANGUAGES } from '../i18n/languages.js';
import { loadLanguageBundle } from '../i18n/index.js';
import { useAnalytics } from '../hooks/useAnalytics.js';

interface LanguageSelectorProps {
  collapsed?: boolean;
}

export function LanguageSelector({ collapsed }: LanguageSelectorProps) {
  const { language, setLanguage } = useAppStore();
  const { track } = useAnalytics();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const current = SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];

  const handleSelect = async (code: string) => {
    await loadLanguageBundle(code);
    setLanguage(code);
    track('language_changed');
    document.documentElement.lang = code;
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative" data-testid="language-selector">
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-3 w-full rounded-lg text-sm text-monad-muted hover:text-monad-text hover:bg-monad-border/40 transition-colors ${
          collapsed ? 'justify-center px-2 py-3' : 'px-3 py-2.5'
        }`}
        aria-label="Change language"
        data-testid="language-toggle"
      >
        <Globe size={20} className="shrink-0" />
        {!collapsed && <span>{current.nativeName}</span>}
      </button>

      {open && (
        <div
          className={`absolute z-50 bg-monad-surface border border-monad-border rounded-lg shadow-xl py-1 min-w-[160px] ${
            collapsed ? 'left-full ml-2 bottom-0' : 'bottom-full mb-1 left-0'
          }`}
          data-testid="language-dropdown"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              onClick={() => handleSelect(lang.code)}
              className={`flex items-center gap-2 w-full px-3 py-2 text-sm transition-colors ${
                lang.code === language
                  ? 'text-monad-purple bg-monad-purple/10'
                  : 'text-monad-text hover:bg-monad-border/40'
              }`}
              data-testid={`lang-${lang.code}`}
            >
              <span className="font-medium">{lang.nativeName}</span>
              <span className="text-monad-muted text-xs uppercase">{lang.code}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
