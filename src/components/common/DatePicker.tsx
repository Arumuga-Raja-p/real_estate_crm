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
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
}

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function DatePicker({ value, onChange, placeholder = 'Pick a date', className = '', ...rest }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selectedDate = value ? new Date(value) : null;
  const [viewMonth, setViewMonth] = useState(() => selectedDate || new Date());

  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(viewMonth)),
    end: endOfWeek(endOfMonth(viewMonth)),
  });

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) setViewMonth(selectedDate || new Date());
  };

  const handleSelect = (day: Date) => {
    onChange(format(day, 'yyyy-MM-dd'));
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        className={`inline-flex items-center gap-1.5 rounded-md border border-input bg-muted/30 px-2.5 h-9 text-xs text-left cursor-pointer hover:bg-muted/60 transition ${className}`}
        aria-label={rest['aria-label']}
      >
        <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        <span className={selectedDate ? 'text-foreground' : 'text-muted-foreground'}>
          {selectedDate ? format(selectedDate, 'dd MMM yyyy') : placeholder}
        </span>
      </PopoverTrigger>

      <PopoverContent className="w-[260px] p-3">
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

            return (
              <button
                key={day.toISOString()}
                type="button"
                onClick={() => handleSelect(day)}
                className={`flex h-7 w-7 items-center justify-center rounded-md text-[11px] font-medium transition ${
                  selected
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
