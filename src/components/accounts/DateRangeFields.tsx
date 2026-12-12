'use client';

import React, { useState } from 'react';
import { DatePicker } from '@/components/common/DatePicker';

interface DateRangeFieldsProps {
  /** Prefix for input ids, so two pickers on one page never share an id. */
  idPrefix: string;
  /** The range on screen ('' when there is none, e.g. All time). */
  from: string;
  to: string;
  /** Latest date either field offers in its calendar. */
  max?: string;
  /** Returns why a typed range can't be used, or null when it's fine. */
  validate: (from: string, to: string) => string | null;
  /** Called only with a complete, valid range. */
  onChange: (from: string, to: string) => void;
}

// From [date] to [date]. Typing only changes what's on screen once both
// dates are set and valid; until then the error shows and the data stays put.
// When the range changes elsewhere (a preset or an arrow), the fields follow.
export function DateRangeFields({ idPrefix, from, to, max, validate, onChange }: DateRangeFieldsProps) {
  const [shown, setShown] = useState({ from, to });
  const [draft, setDraft] = useState({ from, to });
  const [error, setError] = useState<string | null>(null);

  // Follow range changes made outside these fields (adjusting state while
  // rendering, as React recommends, instead of in an effect).
  if (shown.from !== from || shown.to !== to) {
    setShown({ from, to });
    setDraft({ from, to });
    setError(null);
  }

  const update = (field: 'from' | 'to', value: string) => {
    const next = { ...draft, [field]: value };
    setDraft(next);
    // Wait for the second date before complaining about a missing one.
    if (!next.from || !next.to) {
      setError(null);
      return;
    }
    const problem = validate(next.from, next.to);
    setError(problem);
    if (!problem && (next.from !== from || next.to !== to)) onChange(next.from, next.to);
  };

  return (
    <div className="sa-range-wrap">
      <div role="group" aria-label="Date range" className="sa-range">
        <label htmlFor={`${idPrefix}-from`} className="sa-muted">From</label>
        <DatePicker
          id={`${idPrefix}-from`}
          className="h-[38px] rounded-[8px] px-2.5 bg-[var(--sa-card)] border-[var(--sa-input)]"
          max={max}
          value={draft.from}
          aria-invalid={!!error}
          aria-describedby={error ? `${idPrefix}-range-error` : undefined}
          onChange={(v) => update('from', v)}
        />
        <label htmlFor={`${idPrefix}-to`} className="sa-muted">to</label>
        <DatePicker
          id={`${idPrefix}-to`}
          className="h-[38px] rounded-[8px] px-2.5 bg-[var(--sa-card)] border-[var(--sa-input)]"
          max={max}
          value={draft.to}
          aria-invalid={!!error}
          aria-describedby={error ? `${idPrefix}-range-error` : undefined}
          onChange={(v) => update('to', v)}
        />
      </div>
      {error && <p id={`${idPrefix}-range-error`} role="alert" className="sa-range-error">{error}</p>}
    </div>
  );
}
