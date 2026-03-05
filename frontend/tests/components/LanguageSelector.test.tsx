import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { useAppStore } from '../../src/store/useAppStore.js';

vi.mock('../../src/hooks/useAnalytics.js', () => ({
  useAnalytics: () => ({ track: vi.fn() }),
}));

vi.mock('lucide-react', () => ({
  Globe: (props: any) => <span data-testid="globe-icon" {...props} />,
}));

import { LanguageSelector } from '../../src/components/LanguageSelector.js';

describe('LanguageSelector', () => {
  beforeEach(() => {
    useAppStore.setState({ language: 'en' });
  });

  it('renders toggle button', () => {
    render(<LanguageSelector />);
    expect(screen.getByTestId('language-toggle')).toBeDefined();
  });

  it('shows dropdown when clicked', () => {
    render(<LanguageSelector />);
    expect(screen.queryByTestId('language-dropdown')).toBeNull();
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByTestId('language-dropdown')).toBeDefined();
  });

  it('renders all 6 languages in dropdown', () => {
    render(<LanguageSelector />);
    fireEvent.click(screen.getByTestId('language-toggle'));
    expect(screen.getByTestId('lang-en')).toBeDefined();
    expect(screen.getByTestId('lang-th')).toBeDefined();
    expect(screen.getByTestId('lang-ko')).toBeDefined();
    expect(screen.getByTestId('lang-ja')).toBeDefined();
    expect(screen.getByTestId('lang-zh')).toBeDefined();
    expect(screen.getByTestId('lang-vi')).toBeDefined();
  });

  it('selects language and closes dropdown', async () => {
    render(<LanguageSelector />);
    fireEvent.click(screen.getByTestId('language-toggle'));
    fireEvent.click(screen.getByTestId('lang-ko'));
    await waitFor(() => {
      expect(useAppStore.getState().language).toBe('ko');
      expect(screen.queryByTestId('language-dropdown')).toBeNull();
    });
  });

  it('hides label when collapsed', () => {
    render(<LanguageSelector collapsed />);
    // In collapsed mode the native name should not appear as text content
    const btn = screen.getByTestId('language-toggle');
    expect(btn.textContent).toBe('');
  });
});
