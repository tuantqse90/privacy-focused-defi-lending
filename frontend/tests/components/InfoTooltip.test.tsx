import '../setup.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { InfoTooltip } from '../../src/components/InfoTooltip.js';

const testContent = { title: 'Test Title', description: 'Test description text.' };

describe('InfoTooltip', () => {
  it('renders the trigger button', () => {
    render(<InfoTooltip content={testContent} />);
    expect(screen.getByTestId('tooltip-trigger')).toBeDefined();
  });

  it('shows tooltip on click', () => {
    render(<InfoTooltip content={testContent} />);
    fireEvent.click(screen.getByTestId('tooltip-trigger'));
    expect(screen.getByTestId('tooltip-content')).toBeDefined();
    expect(screen.getByText('Test Title')).toBeDefined();
    expect(screen.getByText('Test description text.')).toBeDefined();
  });

  it('hides tooltip on second click', () => {
    render(<InfoTooltip content={testContent} />);
    const trigger = screen.getByTestId('tooltip-trigger');
    fireEvent.click(trigger);
    expect(screen.getByTestId('tooltip-content')).toBeDefined();
    fireEvent.click(trigger);
    expect(screen.queryByTestId('tooltip-content')).toBeNull();
  });

  it('has correct aria label', () => {
    render(<InfoTooltip content={testContent} />);
    const trigger = screen.getByTestId('tooltip-trigger');
    expect(trigger.getAttribute('aria-label')).toBe('Info: Test Title');
  });

  it('renders with tooltip role', () => {
    render(<InfoTooltip content={testContent} />);
    fireEvent.click(screen.getByTestId('tooltip-trigger'));
    expect(screen.getByRole('tooltip')).toBeDefined();
  });
});
