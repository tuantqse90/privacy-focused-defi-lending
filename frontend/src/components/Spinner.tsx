import React from 'react';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
}

const sizeStyles: Record<string, string> = {
  sm: 'w-4 h-4 border-2',
  md: 'w-6 h-6 border-[3px]',
  lg: 'w-10 h-10 border-4',
};

export function Spinner({ size = 'md' }: SpinnerProps) {
  return (
    <div
      className={`inline-block rounded-full border-monad-border border-t-monad-purple animate-spin ${sizeStyles[size]}`}
      style={{ animationDuration: '0.8s' }}
      role="status"
      aria-label="Loading"
      data-testid="spinner"
      data-size={size}
    />
  );
}
