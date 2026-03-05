import '../../../tests/setup.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

let mockIsOpen = false;

vi.mock('../../../src/hooks/useOnboarding.js', () => ({
  useOnboarding: () => ({
    isOpen: mockIsOpen,
    currentStep: 'welcome',
    stepIndex: 0,
    totalSteps: 4,
    progress: 0,
    next: vi.fn(),
    back: vi.fn(),
    skip: vi.fn(),
    complete: vi.fn(),
  }),
}));

vi.mock('../../../src/components/onboarding/OnboardingWizard.js', () => ({
  OnboardingWizard: (props: any) => <div data-testid="onboarding-wizard" data-step={props.currentStep} />,
}));

import { OnboardingOverlay } from '../../../src/components/onboarding/OnboardingOverlay.js';

describe('OnboardingOverlay', () => {
  it('renders nothing when not open', () => {
    mockIsOpen = false;
    const { container } = render(<OnboardingOverlay />);
    expect(container.innerHTML).toBe('');
  });

  it('renders wizard when open', () => {
    mockIsOpen = true;
    render(<OnboardingOverlay />);
    expect(screen.getByTestId('onboarding-wizard')).toBeDefined();
  });

  it('passes current step to wizard', () => {
    mockIsOpen = true;
    render(<OnboardingOverlay />);
    expect(screen.getByTestId('onboarding-wizard').getAttribute('data-step')).toBe('welcome');
  });
});
