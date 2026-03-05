import '../../../tests/setup.js';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { WelcomeStep } from '../../../src/components/onboarding/WelcomeStep.js';

describe('WelcomeStep', () => {
  it('renders welcome step container', () => {
    render(<WelcomeStep />);
    expect(screen.getByTestId('welcome-step')).toBeDefined();
  });

  it('displays title and description', () => {
    render(<WelcomeStep />);
    expect(screen.getByText('welcome.title')).toBeDefined();
    expect(screen.getByText('welcome.description')).toBeDefined();
  });

  it('renders 3 feature cards', () => {
    render(<WelcomeStep />);
    expect(screen.getByText('welcome.privateTitle')).toBeDefined();
    expect(screen.getByText('welcome.custodialTitle')).toBeDefined();
    expect(screen.getByText('welcome.multiTitle')).toBeDefined();
  });
});
