import React, { useState, useEffect, useRef } from 'react';
import { MoreVertical } from 'lucide-react';
import type { Page } from '../store/useAppStore.js';

interface NavItem {
  page: Page;
  label: string;
}

interface Props {
  items: NavItem[];
  currentPage: Page;
  onNavigate: (page: Page) => void;
}

export function HamburgerNav({ items, currentPage, onNavigate }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') setIsOpen(false);
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={menuRef} data-testid="hamburger-nav">
      <button
        className={`flex items-center justify-center w-10 h-10 rounded-lg border border-monad-border text-monad-muted hover:text-monad-text hover:border-monad-purple transition-colors ${isOpen ? 'border-monad-purple text-monad-text' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Toggle navigation"
        data-testid="hamburger-btn"
      >
        <MoreVertical size={20} />
      </button>

      {isOpen && (
        <div className="absolute top-full right-0 mt-2 min-w-[180px] bg-monad-surface border border-monad-border rounded-xl shadow-2xl shadow-black/30 z-50 overflow-hidden" data-testid="hamburger-menu">
          {items.map((item) => (
            <button
              key={item.page}
              className={`block w-full min-h-[44px] px-4 py-3 text-left text-sm transition-colors hover:bg-monad-purple/10 ${
                currentPage === item.page ? 'text-monad-purple font-semibold' : 'text-monad-text'
              }`}
              onClick={() => { onNavigate(item.page); setIsOpen(false); }}
              data-testid={`hamburger-item-${item.page}`}
              data-active={currentPage === item.page ? 'true' : undefined}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
