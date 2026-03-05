import '../../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { useAccount } from 'wagmi';

import { ConnectStep } from '../../../src/components/onboarding/ConnectStep.js';

describe('ConnectStep', () => {
  beforeEach(() => {
    (useAccount as any).mockReturnValue({
      address: undefined,
      isConnected: false,
      chainId: undefined,
    });
  });

  it('renders connect step container', () => {
    render(<ConnectStep />);
    expect(screen.getByTestId('connect-step')).toBeDefined();
  });

  it('shows wallet connect prompt when not connected', () => {
    render(<ConnectStep />);
    expect(screen.getByTestId('wallet-connect-prompt')).toBeDefined();
  });

  it('shows connected state when wallet is connected', () => {
    (useAccount as any).mockReturnValue({
      address: '0x1234567890abcdef1234567890abcdef12345678',
      isConnected: true,
      chainId: 143,
    });
    render(<ConnectStep />);
    expect(screen.getByTestId('wallet-connected')).toBeDefined();
    expect(screen.getByText('0x1234...5678')).toBeDefined();
  });

  it('displays title and description', () => {
    render(<ConnectStep />);
    expect(screen.getByText('connect.title')).toBeDefined();
    expect(screen.getByText('connect.description')).toBeDefined();
  });
});
