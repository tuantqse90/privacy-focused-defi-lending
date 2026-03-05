import '../../tests/setup.js';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import { ShadowLogo } from '../../src/components/ShadowLogo.js';

describe('ShadowLogo', () => {
  it('renders SVG with default size', () => {
    const { container } = render(<ShadowLogo />);
    const svg = container.querySelector('svg');
    expect(svg).toBeDefined();
    expect(svg?.getAttribute('width')).toBe('32');
    expect(svg?.getAttribute('height')).toBe('32');
  });

  it('renders with custom size', () => {
    const { container } = render(<ShadowLogo size={64} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('64');
  });

  it('has role img and aria-label', () => {
    const { container } = render(<ShadowLogo />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('role')).toBe('img');
    expect(svg?.getAttribute('aria-label')).toBe('ShadowLend');
  });

  it('passes className prop', () => {
    const { container } = render(<ShadowLogo className="my-class" />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('class')).toContain('my-class');
  });
});
