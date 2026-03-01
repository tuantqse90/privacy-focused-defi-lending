import '../setup.js';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { FeatureHighlight } from '../../src/components/FeatureHighlight.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('FeatureHighlight', () => {
  beforeEach(() => {
    useAppStore.setState({ seenFeatures: {} });
  });

  it('shows pulsing dot for unseen feature', () => {
    render(
      <FeatureHighlight featureId="test-feature">
        <span>Content</span>
      </FeatureHighlight>
    );
    expect(screen.getByTestId('highlight-dot')).toBeDefined();
  });

  it('hides dot after click', () => {
    render(
      <FeatureHighlight featureId="test-feature">
        <span>Content</span>
      </FeatureHighlight>
    );
    fireEvent.click(screen.getByTestId('feature-highlight-test-feature'));
    expect(screen.queryByTestId('highlight-dot')).toBeNull();
  });

  it('does not show dot for seen feature', () => {
    useAppStore.setState({ seenFeatures: { 'test-feature': true } });
    render(
      <FeatureHighlight featureId="test-feature">
        <span>Content</span>
      </FeatureHighlight>
    );
    expect(screen.queryByTestId('highlight-dot')).toBeNull();
  });

  it('renders children', () => {
    render(
      <FeatureHighlight featureId="test-feature">
        <span>Child Content</span>
      </FeatureHighlight>
    );
    expect(screen.getByText('Child Content')).toBeDefined();
  });
});
