import React from 'react';

interface SkeletonBoxProps {
  className?: string;
  width?: string;
  height?: string;
}

export function SkeletonBox({ className = '', width, height }: SkeletonBoxProps) {
  return (
    <div
      className={`skeleton rounded ${className}`}
      style={{ width, height }}
      data-testid="skeleton-box"
    />
  );
}

export function SkeletonKPICard() {
  return (
    <div className="glass-card p-5" data-testid="skeleton-kpi-card">
      <div className="skeleton rounded h-3 w-24 mb-3" />
      <div className="skeleton rounded h-7 w-16" />
    </div>
  );
}

interface SkeletonTableProps {
  rows?: number;
  cols?: number;
}

export function SkeletonTable({ rows = 5, cols = 4 }: SkeletonTableProps) {
  return (
    <div className="overflow-x-auto" data-testid="skeleton-table">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {Array.from({ length: cols }, (_, i) => (
              <th key={i} className="text-left px-3 py-2 border-b border-monad-border">
                <div className="skeleton rounded h-4 w-16" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }, (_, c) => (
                <td key={c} className="px-3 py-2 border-b border-monad-border">
                  <div className="skeleton rounded h-4" style={{ width: `${50 + ((r + c) % 3) * 15}%` }} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
