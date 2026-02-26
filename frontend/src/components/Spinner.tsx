import React from 'react';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
}

const sizeClass: Record<string, string> = {
  sm: 'spinner-sm',
  md: '',
  lg: 'spinner-lg',
};

export function Spinner({ size = 'md' }: SpinnerProps) {
  return (
    <div
      className={`spinner ${sizeClass[size]}`.trim()}
      role="status"
      aria-label="Loading"
      data-testid="spinner"
    />
  );
}
