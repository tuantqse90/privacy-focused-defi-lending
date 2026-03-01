import React from 'react';
import { useAppStore } from '../store/useAppStore.js';

interface FeatureHighlightProps {
  featureId: string;
  children: React.ReactNode;
}

export function FeatureHighlight({ featureId, children }: FeatureHighlightProps) {
  const { seenFeatures, markFeatureSeen } = useAppStore();
  const seen = seenFeatures[featureId] === true;

  return (
    <div
      className="relative inline-block"
      onClick={() => {
        if (!seen) markFeatureSeen(featureId);
      }}
      data-testid={`feature-highlight-${featureId}`}
    >
      {children}
      {!seen && (
        <span className="absolute -top-1 -right-1 flex h-3 w-3" data-testid="highlight-dot">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-monad-purple opacity-75" />
          <span className="relative inline-flex rounded-full h-3 w-3 bg-monad-purple" />
        </span>
      )}
    </div>
  );
}
