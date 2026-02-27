import React, { useState, useEffect, useRef } from 'react';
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
    <div className="hamburger-nav" ref={menuRef} data-testid="hamburger-nav">
      <button
        className={`hamburger-btn ${isOpen ? 'hamburger-open' : ''}`}
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Toggle navigation"
        data-testid="hamburger-btn"
      >
        <div className="hamburger-icon">
          <span />
          <span />
          <span />
        </div>
      </button>

      {isOpen && (
        <div className="hamburger-menu" data-testid="hamburger-menu">
          {items.map((item) => (
            <button
              key={item.page}
              className={`hamburger-item ${currentPage === item.page ? 'hamburger-item-active' : ''}`}
              onClick={() => { onNavigate(item.page); setIsOpen(false); }}
              data-testid={`hamburger-item-${item.page}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
