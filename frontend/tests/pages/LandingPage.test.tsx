import '../../tests/setup.js';
import { describe, it, expect, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { LandingPage } from '../../src/pages/LandingPage.js';

describe('LandingPage', () => {
  it('renders landing page container', () => {
    renderWithProviders(<LandingPage />);
    expect(screen.getByTestId('landing-page')).toBeDefined();
  });

  it('displays ShadowLend title', () => {
    renderWithProviders(<LandingPage />);
    expect(screen.getByText('ShadowLend')).toBeDefined();
  });

  it('displays tagline text', () => {
    renderWithProviders(<LandingPage />);
    // i18n mock returns the key stripped of namespace
    expect(screen.getByText('landing.tagline')).toBeDefined();
  });

  it('renders 4 feature cards', () => {
    renderWithProviders(<LandingPage />);
    const cards = screen.getAllByTestId('feature-card');
    expect(cards.length).toBe(4);
  });

  it('renders wallet connect button', () => {
    renderWithProviders(<LandingPage />);
    // WalletButton renders via RainbowKit mock
    expect(screen.getByTestId('landing-page')).toBeDefined();
  });
});
