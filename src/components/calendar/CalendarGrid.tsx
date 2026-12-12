'use client';

import React from 'react';
import { format, isSameMonth, isToday } from 'date-fns';

export interface CalendarDayStats {
  newLead: number;
  pending: number;
  overdue: number;
  completed: number;
}

interface CalendarGridProps {
  days: Date[];
  currentMonth: Date;
  statsByDate: Record<string, CalendarDayStats>;
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarGrid({ days, currentMonth, statsByDate, selectedDate, onSelectDate }: CalendarGridProps) {
  const showWeekdayHeader = days.length >= 7;

  return (
    <div className="rounded-lg border border-border bg-card shadow-2xs overflow-hidden">
      {showWeekdayHeader && (
        <div className="grid grid-cols-7 border-b border-border bg-muted/50">
          {WEEKDAY_LABELS.map((d) => (
            <div key={d} className="py-2 text-center text-[11px] font-semibold text-muted-foreground">
              {d}
            </div>
          ))}
        </div>
      )}
      <div className="grid grid-cols-7">
        {days.map((day) => {
          const dateKey = format(day, 'yyyy-MM-dd');
          const stats = statsByDate[dateKey];
          const inCurrentMonth = isSameMonth(day, currentMonth);
          const isSelected = dateKey === selectedDate;
          const today = isToday(day);

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => onSelectDate(dateKey)}
              className={`relative flex min-h-[86px] flex-col items-start gap-1 border-b border-r border-border/60 p-2 text-left transition last:border-r-0 [&:nth-child(7n)]:border-r-0 ${
                isSelected
                  ? 'bg-primary/10 ring-1 ring-inset ring-primary'
                  : 'hover:bg-muted/50'
              } ${!inCurrentMonth ? 'bg-muted/20' : ''}`}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                  today
                    ? 'bg-primary text-primary-foreground'
                    : inCurrentMonth
                      ? 'text-foreground'
                      : 'text-muted-foreground/50'
                }`}
              >
                {format(day, 'd')}
              </span>

              {stats && (
                <div className="flex flex-wrap items-center gap-1">
                  {stats.newLead > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-blue-100 dark:bg-blue-950 px-1.5 py-0 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                      {stats.newLead}
                    </span>
                  )}
                  {stats.overdue > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-red-100 dark:bg-red-950 px-1.5 py-0 text-[10px] font-semibold text-red-700 dark:text-red-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                      {stats.overdue}
                    </span>
                  )}
                  {stats.pending > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 dark:bg-amber-950 px-1.5 py-0 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      {stats.pending}
                    </span>
                  )}
                  {stats.completed > 0 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100/70 dark:bg-emerald-950/70 px-1.5 py-0 text-[10px] font-semibold text-emerald-700/80 dark:text-emerald-400/80">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500/70" />
                      {stats.completed}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
