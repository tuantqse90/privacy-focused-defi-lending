import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';
import { InstallPrompt } from '../../src/components/InstallPrompt.js';

describe('InstallPrompt', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('does not render without beforeinstallprompt event', () => {
    render(<InstallPrompt />);
    expect(screen.queryByTestId('install-prompt')).toBeNull();
  });

  it('renders when beforeinstallprompt fires', () => {
    render(<InstallPrompt />);
    act(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      (event as any).prompt = vi.fn();
      (event as any).userChoice = Promise.resolve({ outcome: 'dismissed' });
      window.dispatchEvent(event);
    });
    expect(screen.getByTestId('install-prompt')).toBeDefined();
    expect(screen.getByText('Install ShadowLend')).toBeDefined();
  });

  it('hides when dismiss button clicked', () => {
    render(<InstallPrompt />);
    act(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      (event as any).prompt = vi.fn();
      (event as any).userChoice = Promise.resolve({ outcome: 'dismissed' });
      window.dispatchEvent(event);
    });
    expect(screen.getByTestId('install-prompt')).toBeDefined();

    fireEvent.click(screen.getByTestId('install-dismiss'));
    expect(screen.queryByTestId('install-prompt')).toBeNull();
    expect(sessionStorage.getItem('shadowlend-install-dismissed')).toBe('1');
  });
});
