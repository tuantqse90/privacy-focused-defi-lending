import '../../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { useAppStore } from '../../../src/store/useAppStore.js';
import { DepositGuideStep } from '../../../src/components/onboarding/DepositGuideStep.js';

describe('DepositGuideStep', () => {
  beforeEach(() => {
    useAppStore.setState({ currentPage: 'dashboard' });
  });

  it('renders deposit guide container', () => {
    render(<DepositGuideStep />);
    expect(screen.getByTestId('deposit-guide-step')).toBeDefined();
  });

  it('renders 4 step cards', () => {
    render(<DepositGuideStep />);
    expect(screen.getByText('depositGuide.step1Title')).toBeDefined();
    expect(screen.getByText('depositGuide.step2Title')).toBeDefined();
    expect(screen.getByText('depositGuide.step3Title')).toBeDefined();
    expect(screen.getByText('depositGuide.step4Title')).toBeDefined();
  });

  it('renders denomination info card', () => {
    render(<DepositGuideStep />);
    expect(screen.getByText('depositGuide.denomTitle')).toBeDefined();
  });

  it('navigates to deposit on button click', () => {
    const onGoToDeposit = vi.fn();
    render(<DepositGuideStep onGoToDeposit={onGoToDeposit} />);
    fireEvent.click(screen.getByTestId('go-to-deposit-btn'));
    expect(useAppStore.getState().currentPage).toBe('deposit');
    expect(onGoToDeposit).toHaveBeenCalled();
  });
});
