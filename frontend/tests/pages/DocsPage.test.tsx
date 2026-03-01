import '../../tests/setup.js';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { useAppStore } from '../../src/store/useAppStore.js';

import { DocsPage } from '../../src/pages/DocsPage.js';

describe('DocsPage', () => {
  beforeEach(() => {
    useAppStore.setState({ currentPage: 'docs' });
  });

  it('renders the doc list by default', () => {
    renderWithProviders(<DocsPage />);
    expect(screen.getByTestId('docs-list')).toBeDefined();
    expect(screen.getByText('Documentation')).toBeDefined();
  });

  it('shows all 12 doc cards', () => {
    renderWithProviders(<DocsPage />);
    expect(screen.getByTestId('doc-card-whitepaper')).toBeDefined();
    expect(screen.getByTestId('doc-card-technical-spec')).toBeDefined();
    expect(screen.getByTestId('doc-card-sdk-docs')).toBeDefined();
    expect(screen.getByTestId('doc-card-tutorial-en')).toBeDefined();
    expect(screen.getByTestId('doc-card-tutorial-vi')).toBeDefined();
    expect(screen.getByTestId('doc-card-tutorial-th')).toBeDefined();
    expect(screen.getByTestId('doc-card-tutorial-ko')).toBeDefined();
    expect(screen.getByTestId('doc-card-tutorial-zh')).toBeDefined();
    expect(screen.getByTestId('doc-card-tutorial-ja')).toBeDefined();
    expect(screen.getByTestId('doc-card-tokenomics')).toBeDefined();
    expect(screen.getByTestId('doc-card-threat-model')).toBeDefined();
    expect(screen.getByTestId('doc-card-compliance')).toBeDefined();
  });

  it('selects a doc and shows content', () => {
    renderWithProviders(<DocsPage />);
    fireEvent.click(screen.getByTestId('doc-card-whitepaper'));
    expect(screen.getByTestId('docs-content')).toBeDefined();
    expect(screen.getByTestId('docs-back')).toBeDefined();
  });

  it('navigates back to list from doc content', () => {
    renderWithProviders(<DocsPage />);
    fireEvent.click(screen.getByTestId('doc-card-whitepaper'));
    expect(screen.getByTestId('docs-content')).toBeDefined();

    fireEvent.click(screen.getByTestId('docs-back'));
    expect(screen.getByTestId('docs-list')).toBeDefined();
  });

  it('renders markdown content with headings', () => {
    renderWithProviders(<DocsPage />);
    fireEvent.click(screen.getByTestId('doc-card-whitepaper'));
    // The whitepaper should contain at least one heading rendered as h1 or h2
    const content = screen.getByTestId('docs-content');
    expect(content.querySelector('h1, h2')).not.toBeNull();
  });
});
