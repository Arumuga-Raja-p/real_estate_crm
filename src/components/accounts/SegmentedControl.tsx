'use client';

import React from 'react';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Optional count shown after the label, e.g. a filter's matches. */
  count?: number;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  disabled?: boolean;
}

// A row of toggle buttons where exactly one is pressed (filters, periods).
export function SegmentedControl<T extends string>({ options, value, onChange, ariaLabel, disabled }: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={ariaLabel} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {options.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={pressed ? 'sa-seg on' : 'sa-seg'}
          >
            {option.label}
            {option.count !== undefined && <> <span style={{ opacity: 0.75 }}>{option.count}</span></>}
          </button>
        );
      })}
    </div>
  );
}
