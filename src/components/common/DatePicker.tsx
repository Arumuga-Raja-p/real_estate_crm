'use client';

import React, { useState } from 'react';
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  addMonths,
  subMonths,
  format,
  isSameDay,
  isSameMonth,
  isToday,
} from 'date-fns';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';

interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  max?: string;
  disabled?: boolean;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function DatePicker({
  id,
  value,
  onChange,
  placeholder = 'Pick a date',
  className = '',
  max,
  disabled = false,
  ...rest
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selectedDate = value ? new Date(value) : null;
  const [viewMonth, setViewMonth] = useState(() => selectedDate || new Date());

  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(viewMonth)),
    end: endOfWeek(endOfMonth(viewMonth)),
  });

  const maxDate = max ? new Date(max + 'T23:59:59') : null;

  const handleOpenChange = (next: boolean) => {
    if (disabled) return;
    setOpen(next);
    if (next) setViewMonth(selectedDate || new Date());
  };

  const handleSelect = (day: Date) => {
    if (maxDate && day > maxDate) return;
    onChange(format(day, 'yyyy-MM-dd'));
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        id={id}
        disabled={disabled}
        className={`inline-flex items-center gap-1.5 rounded-md border border-input bg-muted/30 px-2.5 h-9 text-xs text-left cursor-pointer hover:bg-muted/60 transition disabled:opacity-55 disabled:cursor-default ${className}`}
        aria-label={rest['aria-label']}
        aria-invalid={rest['aria-invalid']}
        aria-describedby={rest['aria-describedby']}
      >
        <CalendarIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span className={selectedDate ? 'text-foreground' : 'text-muted-foreground'}>
          {selectedDate ? format(selectedDate, 'dd MMM yyyy') : placeholder}
        </span>
      </PopoverTrigger>

      <PopoverContent className="w-[260px] p-3 z-[70]">
        <div className="flex items-center justify-between pb-2">
          <button
            type="button"
            onClick={() => setViewMonth((m) => subMonths(m, 1))}
            className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="text-xs font-semibold text-foreground">{format(viewMonth, 'MMMM yyyy')}</span>
          <button
            type="button"
            onClick={() => setViewMonth((m) => addMonths(m, 1))}
            className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-0.5">
          {WEEKDAY_LABELS.map((d) => (
            <div key={d} className="flex h-6 items-center justify-center text-[10px] font-semibold text-muted-foreground">
              {d}
            </div>
          ))}
          {days.map((day) => {
            const inMonth = isSameMonth(day, viewMonth);
            const selected = selectedDate && isSameDay(day, selectedDate);
            const today = isToday(day);
            const isDisabledDay = Boolean(maxDate && day > maxDate);

            return (
              <button
                key={day.toISOString()}
                type="button"
                disabled={isDisabledDay}
                onClick={() => handleSelect(day)}
                className={`flex h-7 w-7 items-center justify-center rounded-md text-[11px] font-medium transition ${
                  isDisabledDay
                    ? 'text-muted-foreground/30 cursor-not-allowed'
                    : selected
                      ? 'bg-primary text-primary-foreground font-bold'
                      : today
                        ? 'ring-1 ring-inset ring-primary text-foreground'
                        : inMonth
                          ? 'text-foreground hover:bg-muted'
                          : 'text-muted-foreground/40 hover:bg-muted/50'
                }`}
              >
                {format(day, 'd')}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2.5 mt-1 border-t border-border/60">
          <button
            type="button"
            onClick={() => {
              onChange('');
              setOpen(false);
            }}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition cursor-pointer"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => handleSelect(new Date())}
            className="text-xs font-medium text-primary hover:underline cursor-pointer"
          >
            Today
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
