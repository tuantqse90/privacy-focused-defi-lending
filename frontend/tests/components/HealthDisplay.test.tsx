import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { HealthDisplay } from '../../src/components/HealthDisplay.js';

describe('HealthDisplay', () => {
  it('shows green for healthy position', () => {
    render(<HealthDisplay healthFactor={2.5} isHealthy={true} />);
    const el = screen.getByTestId('health-display');
    expect(el.textContent).toContain('2.50');
    expect(el.getAttribute('data-health')).toBe('green');
  });

  it('shows yellow for borderline position', () => {
    render(<HealthDisplay healthFactor={1.2} isHealthy={true} />);
    const el = screen.getByTestId('health-display');
    expect(el.textContent).toContain('1.20');
    expect(el.getAttribute('data-health')).toBe('yellow');
  });

  it('shows red for unhealthy position', () => {
    render(<HealthDisplay healthFactor={0.8} isHealthy={false} />);
    const el = screen.getByTestId('health-display');
    expect(el.textContent).toContain('0.80');
    expect(el.getAttribute('data-health')).toBe('red');
  });
});
