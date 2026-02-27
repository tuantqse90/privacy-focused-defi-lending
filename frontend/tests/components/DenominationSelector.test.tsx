import '../../tests/setup.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { DenominationSelector } from '../../src/components/DenominationSelector.js';

const AssetClass = { ETH: 'ETH' as const, STABLECOIN: 'STABLECOIN' as const, ERC20: 'ERC20' as const };

describe('DenominationSelector', () => {
  it('renders 4 denomination buttons for ETH', () => {
    const onSelect = vi.fn();
    render(<DenominationSelector assetClass={AssetClass.ETH} selectedAmount={null} onSelect={onSelect} />);
    expect(screen.getByTestId('denomination-selector')).toBeDefined();
    expect(screen.getByTestId('denom-btn-0')).toBeDefined();
    expect(screen.getByTestId('denom-btn-1')).toBeDefined();
    expect(screen.getByTestId('denom-btn-2')).toBeDefined();
    expect(screen.getByTestId('denom-btn-3')).toBeDefined();
  });

  it('calls onSelect with correct denomination', () => {
    const onSelect = vi.fn();
    render(<DenominationSelector assetClass={AssetClass.ETH} selectedAmount={null} onSelect={onSelect} />);
    fireEvent.click(screen.getByTestId('denom-btn-1'));
    expect(onSelect).toHaveBeenCalledWith(1000000000000000000n);
  });

  it('highlights selected denomination', () => {
    const onSelect = vi.fn();
    render(<DenominationSelector assetClass={AssetClass.ETH} selectedAmount={1000000000000000000n} onSelect={onSelect} />);
    expect(screen.getByTestId('denom-btn-1').className).toContain('denomination-btn-selected');
    expect(screen.getByTestId('denom-btn-0').className).not.toContain('denomination-btn-selected');
  });

  it('shows stablecoin labels', () => {
    const onSelect = vi.fn();
    render(<DenominationSelector assetClass={AssetClass.STABLECOIN} selectedAmount={null} onSelect={onSelect} />);
    expect(screen.getByTestId('denom-btn-0').textContent).toBe('100');
    expect(screen.getByTestId('denom-btn-1').textContent).toBe('1K');
  });

  it('shows ETH labels', () => {
    const onSelect = vi.fn();
    render(<DenominationSelector assetClass={AssetClass.ETH} selectedAmount={null} onSelect={onSelect} />);
    expect(screen.getByTestId('denom-btn-0').textContent).toBe('0.1 ETH');
    expect(screen.getByTestId('denom-btn-3').textContent).toBe('100 ETH');
  });
});
