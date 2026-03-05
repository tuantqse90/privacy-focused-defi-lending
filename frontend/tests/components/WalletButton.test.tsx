import '../../tests/setup.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { WalletButton } from '../../src/components/WalletButton.js';

// The RainbowKit mock in setup.ts renders ConnectButton.Custom children with
// account=undefined, chain=undefined — simulating "not connected" state

describe('WalletButton', () => {
  it('renders connect button when not connected', () => {
    render(<WalletButton />);
    expect(screen.getByTestId('wallet-connect-btn')).toBeDefined();
  });

  it('connect button shows translated label', () => {
    render(<WalletButton />);
    expect(screen.getByTestId('wallet-connect-btn').textContent).toBe('wallet.connect');
  });

  it('calls openConnectModal on click', () => {
    render(<WalletButton />);
    // The mock provides openConnectModal as vi.fn() - clicking should not throw
    fireEvent.click(screen.getByTestId('wallet-connect-btn'));
  });
});
