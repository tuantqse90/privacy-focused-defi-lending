import '../setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { OnboardingWizard } from '../../src/components/onboarding/OnboardingWizard.js';

describe('OnboardingWizard', () => {
  const defaultProps = {
    currentStep: 'welcome' as const,
    stepIndex: 0,
    totalSteps: 4,
    progress: 25,
    onNext: vi.fn(),
    onBack: vi.fn(),
    onSkip: vi.fn(),
    onComplete: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the wizard overlay', () => {
    render(<OnboardingWizard {...defaultProps} />);
    expect(screen.getByTestId('onboarding-wizard')).toBeDefined();
  });

  it('shows progress bar', () => {
    render(<OnboardingWizard {...defaultProps} />);
    expect(screen.getByTestId('onboarding-progress')).toBeDefined();
  });

  it('calls onNext when Next is clicked', () => {
    render(<OnboardingWizard {...defaultProps} />);
    fireEvent.click(screen.getByTestId('onboarding-next'));
    expect(defaultProps.onNext).toHaveBeenCalledTimes(1);
  });

  it('calls onSkip when Skip is clicked', () => {
    render(<OnboardingWizard {...defaultProps} />);
    fireEvent.click(screen.getByTestId('onboarding-skip'));
    expect(defaultProps.onSkip).toHaveBeenCalledTimes(1);
  });

  it('hides Back button on first step', () => {
    render(<OnboardingWizard {...defaultProps} />);
    const backBtn = screen.getByTestId('onboarding-back');
    expect(backBtn.className).toContain('invisible');
  });

  it('shows Back button on later steps', () => {
    render(<OnboardingWizard {...defaultProps} currentStep="connect" stepIndex={1} />);
    const backBtn = screen.getByTestId('onboarding-back');
    expect(backBtn.className).not.toContain('invisible');
  });

  it('calls onBack when Back is clicked', () => {
    render(<OnboardingWizard {...defaultProps} currentStep="connect" stepIndex={1} />);
    fireEvent.click(screen.getByTestId('onboarding-back'));
    expect(defaultProps.onBack).toHaveBeenCalledTimes(1);
  });

  it('hides Next button on last step', () => {
    render(<OnboardingWizard {...defaultProps} currentStep="deposit-guide" stepIndex={3} />);
    expect(screen.queryByTestId('onboarding-next')).toBeNull();
  });

  it('renders WelcomeStep for welcome', () => {
    render(<OnboardingWizard {...defaultProps} currentStep="welcome" />);
    expect(screen.getByTestId('welcome-step')).toBeDefined();
  });

  it('renders ConnectStep for connect', () => {
    render(<OnboardingWizard {...defaultProps} currentStep="connect" stepIndex={1} />);
    expect(screen.getByTestId('connect-step')).toBeDefined();
  });
});
