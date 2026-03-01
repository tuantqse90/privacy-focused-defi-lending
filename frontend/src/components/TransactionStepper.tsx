import React from 'react';
import { Spinner } from './Spinner.js';

export interface StepperStep {
  label: string;
  status: 'pending' | 'active' | 'completed' | 'error';
}

interface TransactionStepperProps {
  steps: StepperStep[];
}

function StepIcon({ status }: { status: StepperStep['status'] }) {
  switch (status) {
    case 'completed':
      return (
        <div className="w-6 h-6 rounded-full bg-monad-success/20 flex items-center justify-center" data-testid="step-completed">
          <svg className="w-3.5 h-3.5 text-monad-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
        </div>
      );
    case 'active':
      return (
        <div className="w-6 h-6 flex items-center justify-center" data-testid="step-active">
          <Spinner size="sm" />
        </div>
      );
    case 'error':
      return (
        <div className="w-6 h-6 rounded-full bg-monad-danger/20 flex items-center justify-center" data-testid="step-error">
          <svg className="w-3.5 h-3.5 text-monad-danger" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </div>
      );
    default:
      return (
        <div className="w-6 h-6 rounded-full border-2 border-monad-border" data-testid="step-pending" />
      );
  }
}

export function TransactionStepper({ steps }: TransactionStepperProps) {
  if (steps.length === 0) return null;

  return (
    <div className="space-y-0" data-testid="transaction-stepper">
      {steps.map((step, i) => (
        <div key={step.label} className="flex items-start gap-3">
          <div className="flex flex-col items-center">
            <StepIcon status={step.status} />
            {i < steps.length - 1 && (
              <div
                className={`w-px h-6 mt-1 ${
                  step.status === 'completed' ? 'bg-monad-success/40' : 'bg-monad-border'
                }`}
              />
            )}
          </div>
          <span
            className={`text-sm pt-0.5 ${
              step.status === 'active'
                ? 'text-monad-text font-medium'
                : step.status === 'completed'
                  ? 'text-monad-success'
                  : step.status === 'error'
                    ? 'text-monad-danger'
                    : 'text-monad-muted'
            }`}
          >
            {step.label}
          </span>
        </div>
      ))}
    </div>
  );
}
