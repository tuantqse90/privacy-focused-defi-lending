import '../../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

const mockDeriveKey = vi.fn();
let mockStatus = 'idle';
let mockError: string | null = null;

vi.mock('../../../src/hooks/usePrivacyKey.js', () => ({
  usePrivacyKey: () => ({
    status: mockStatus,
    error: mockError,
    deriveKey: mockDeriveKey,
  }),
}));

import { SignStep } from '../../../src/components/onboarding/SignStep.js';

describe('SignStep', () => {
  beforeEach(() => {
    mockStatus = 'idle';
    mockError = null;
    mockDeriveKey.mockClear();
  });

  it('renders sign step container', () => {
    render(<SignStep />);
    expect(screen.getByTestId('sign-step')).toBeDefined();
  });

  it('shows sign button when idle', () => {
    render(<SignStep />);
    expect(screen.getByTestId('derive-key-btn')).toBeDefined();
  });

  it('calls deriveKey on button click', () => {
    render(<SignStep />);
    fireEvent.click(screen.getByTestId('derive-key-btn'));
    expect(mockDeriveKey).toHaveBeenCalled();
  });

  it('shows spinner when signing', () => {
    mockStatus = 'signing';
    render(<SignStep />);
    expect(screen.getByTestId('key-signing')).toBeDefined();
  });

  it('shows derived state', () => {
    mockStatus = 'derived';
    render(<SignStep />);
    expect(screen.getByTestId('key-derived')).toBeDefined();
  });

  it('shows error message', () => {
    mockStatus = 'error';
    mockError = 'User rejected';
    render(<SignStep />);
    expect(screen.getByTestId('derive-error')).toBeDefined();
    expect(screen.getByText('User rejected')).toBeDefined();
  });
});
