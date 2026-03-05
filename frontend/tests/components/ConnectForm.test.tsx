import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

const mockDeriveKey = vi.fn();
let mockStatus = 'idle';
let mockError: string | null = null;
let mockIsConnected = false;

vi.mock('../../src/hooks/usePrivacyKey.js', () => ({
  usePrivacyKey: () => ({
    status: mockStatus,
    error: mockError,
    deriveKey: mockDeriveKey,
    isConnected: mockIsConnected,
  }),
}));

vi.mock('../../src/hooks/useAnalytics.js', () => ({
  useAnalytics: () => ({ track: vi.fn() }),
}));

import { ConnectForm } from '../../src/components/ConnectForm.js';

describe('ConnectForm', () => {
  beforeEach(() => {
    mockStatus = 'idle';
    mockError = null;
    mockIsConnected = false;
    mockDeriveKey.mockClear();
  });

  it('renders connect form container', () => {
    render(<ConnectForm />);
    expect(screen.getByTestId('connect-form')).toBeDefined();
  });

  it('shows signing state with spinner', () => {
    mockStatus = 'signing';
    render(<ConnectForm />);
    expect(screen.getByTestId('derivation-signing')).toBeDefined();
  });

  it('shows error state with retry button', () => {
    mockStatus = 'error';
    mockError = 'Signing failed';
    render(<ConnectForm />);
    expect(screen.getByTestId('derivation-error')).toBeDefined();
    expect(screen.getByTestId('retry-derive-btn')).toBeDefined();
  });

  it('calls deriveKey on retry', () => {
    mockStatus = 'error';
    mockError = 'fail';
    render(<ConnectForm />);
    fireEvent.click(screen.getByTestId('retry-derive-btn'));
    expect(mockDeriveKey).toHaveBeenCalled();
  });

  it('shows success state when derived', () => {
    mockStatus = 'derived';
    render(<ConnectForm />);
    expect(screen.getByTestId('derivation-success')).toBeDefined();
  });
});
