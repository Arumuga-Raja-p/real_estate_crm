'use client';

import React, { useRef } from 'react';
import { CalendarDays } from 'lucide-react';
import { addDaysIso, formatDate } from '@/lib/site-accounts-format';

interface QuickDateFieldProps {
  /** Id for the date input, so a <label htmlFor> can point at it. */
  id: string;
  value: string;
  /** Today's date (ISO); also the latest date that can be chosen. */
  today: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
}

// Yesterday / Today shortcuts plus a chip that opens the browser's date
// picker for any other past day. Covers the common case in one tap.
export function QuickDateField({ id, value, today, onChange, disabled }: QuickDateFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const yesterday = addDaysIso(today, -1);
  const isOther = value !== today && value !== yesterday;

  const openPicker = () => {
    const input = inputRef.current;
    if (!input) return;
    try {
      input.showPicker();
    } catch {
      input.focus();
    }
  };

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="sa-qd">
      <button type="button" className="sa-chip" aria-pressed={value === yesterday} disabled={disabled} onClick={() => onChange(yesterday)}>
        Yesterday
      </button>
      <button type="button" className="sa-chip" aria-pressed={value === today} disabled={disabled} onClick={() => onChange(today)}>
        Today
      </button>
      <span className="sa-qd-pick">
        <button type="button" className="sa-chip" aria-pressed={isOther} disabled={disabled} onClick={openPicker}>
          <CalendarDays aria-hidden="true" size={16} />
          {isOther ? formatDate(value) : 'Pick a date'}
          <span className="sa-sr">, choose another date</span>
        </button>
        {/* Kept in the DOM (not display:none) so showPicker() works. */}
        <input
          ref={inputRef}
          id={id}
          className="sa-qd-input"
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          max={today}
          value={value}
          disabled={disabled}
          onChange={(e) => {
            const next = e.target.value;
            if (next && next <= today) onChange(next);
          }}
        />
      </span>
    </div>
  );
}
