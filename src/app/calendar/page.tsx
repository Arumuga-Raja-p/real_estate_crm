'use client';

import { CalendarSkeleton } from '@/components/common/Skeletons';
import { Spinner } from '@/components/ui/skeleton';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  startOfDay,
  endOfDay,
  eachDayOfInterval,
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
  addDays,
  subDays,
  format,
} from 'date-fns';
import { CalendarEvent, Profile, ActivityType, ACTIVITY_TYPES, FollowUpStatus } from '@/lib/types/crm';
import { crmService } from '@/lib/crm-service';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { CalendarGrid, CalendarDayStats } from '@/components/calendar/CalendarGrid';
import { CalendarDayPanel } from '@/components/calendar/CalendarDayPanel';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ChevronLeft, ChevronRight } from 'lucide-react';

type CalendarView = 'month' | 'week' | 'day' | 'agenda';

function isOverdueDate(iso?: string | null): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}

export default function CalendarPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [view, setView] = useState<CalendarView>('month');
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [assignedFilter, setAssignedFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [activityFilter, setActivityFilter] = useState<string>('All');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  // Key of the range + filters whose events are on screen; null until the first load.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  useEffect(() => {
    const user = crmService.getCurrentUser();
    setCurrentUser(user);
    crmService.getAllProfiles().then(setProfiles);
  }, []);

  const range = useMemo(() => {
    if (view === 'day') {
      const d = new Date(selectedDateKey);
      return { from: startOfDay(d), to: endOfDay(d) };
    }
    if (view === 'week') {
      return { from: startOfWeek(anchorDate), to: endOfWeek(anchorDate) };
    }
    return { from: startOfWeek(startOfMonth(anchorDate)), to: endOfWeek(endOfMonth(anchorDate)) };
  }, [view, anchorDate, selectedDateKey]);

  const gridDays = useMemo(() => eachDayOfInterval({ start: range.from, end: range.to }), [range]);

  const requestKey = [range.from.toISOString(), range.to.toISOString(), assignedFilter, statusFilter, activityFilter].join('|');

  const loadEvents = useCallback(async () => {
    const key = [range.from.toISOString(), range.to.toISOString(), assignedFilter, statusFilter, activityFilter].join('|');
    try {
      const data = await crmService.getCalendarData({
        dateFrom: range.from.toISOString(),
        dateTo: range.to.toISOString(),
        assignedTo: assignedFilter,
        status: statusFilter as FollowUpStatus | 'All',
        activityType: activityFilter as ActivityType | 'All',
      });
      setEvents(data);
    } finally {
      setLoadedKey(key);
    }
  }, [range, assignedFilter, statusFilter, activityFilter]);
  const refreshing = loadedKey !== null && loadedKey !== requestKey;

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const event of events) {
      const key = format(new Date(event.date), 'yyyy-MM-dd');
      (map[key] ||= []).push(event);
    }
    return map;
  }, [events]);

  const statsByDate = useMemo(() => {
    const map: Record<string, CalendarDayStats> = {};
    for (const [key, dayEvents] of Object.entries(eventsByDate)) {
      const stats: CalendarDayStats = { newLead: 0, pending: 0, overdue: 0, completed: 0 };
      for (const e of dayEvents) {
        if (e.kind === 'new_lead') {
          stats.newLead++;
        } else if (e.followUpStatus === 'Completed') {
          stats.completed++;
        } else if (e.followUpStatus === 'Pending') {
          if (isOverdueDate(e.date)) stats.overdue++;
          else stats.pending++;
        }
      }
      map[key] = stats;
    }
    return map;
  }, [eventsByDate]);

  const navigate = (direction: -1 | 1) => {
    if (view === 'day') {
      const d = new Date(selectedDateKey);
      const next = direction === 1 ? addDays(d, 1) : subDays(d, 1);
      setSelectedDateKey(format(next, 'yyyy-MM-dd'));
    } else if (view === 'week') {
      setAnchorDate((d) => (direction === 1 ? addWeeks(d, 1) : subWeeks(d, 1)));
    } else {
      setAnchorDate((d) => (direction === 1 ? addMonths(d, 1) : subMonths(d, 1)));
    }
  };

  const goToToday = () => {
    const now = new Date();
    setAnchorDate(now);
    setSelectedDateKey(format(now, 'yyyy-MM-dd'));
  };

  const headerLabel =
    view === 'day'
      ? format(new Date(selectedDateKey), 'EEEE, MMM d, yyyy')
      : view === 'week'
        ? `${format(range.from, 'MMM d')} – ${format(range.to, 'MMM d, yyyy')}`
        : format(anchorDate, 'MMMM yyyy');

  const selectedDayLabel = format(new Date(selectedDateKey), 'EEEE, MMM d');
  const selectedDayEvents = eventsByDate[selectedDateKey] || [];

  const agendaDates = Object.keys(eventsByDate).sort();

  const viewToggle = (
    <div className="bg-muted p-1 rounded-md border border-border flex items-center shadow-2xs shrink-0">
      {(['month', 'week', 'day', 'agenda'] as CalendarView[]).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => setView(v)}
          className={`px-2.5 py-1 rounded text-xs font-semibold capitalize transition cursor-pointer ${
            view === v ? 'bg-background text-foreground shadow-2xs' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {v}
        </button>
      ))}
    </div>
  );

  return (
    <DashboardShell title="Calendar">
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              Sales Calendar
              {refreshing && (
                <span role="status" className="inline-flex items-center text-muted-foreground">
                  <Spinner />
                  <span className="sr-only">Updating calendar</span>
                </span>
              )}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              New leads and scheduled follow-ups at a glance.
            </p>
          </div>
          {viewToggle}
        </div>

        {/* Navigation & Filters */}
        <div className="flex flex-col gap-3 bg-card p-3 rounded-lg border border-border shadow-2xs lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => navigate(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={goToToday}>
              Today
            </Button>
            <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => navigate(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <span className="text-sm font-semibold text-foreground ml-1">{headerLabel}</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {currentUser?.role === 'admin' && (
              <Select value={assignedFilter} onValueChange={(val) => val && setAssignedFilter(val)}>
                <SelectTrigger className="w-[150px] text-xs h-8 bg-muted/30">
                  <SelectValue placeholder="All Agents">
                    {(val: string) => {
                      if (val === 'All') return 'All Sales Reps';
                      const p = profiles.find((profile) => profile.id === val);
                      return p ? `${p.full_name.split(' ')[0]} (${p.role === 'admin' ? 'Admin' : 'Rep'})` : 'All Agents';
                    }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Sales Reps</SelectItem>
                  {profiles.map((p) => (
                    <SelectItem key={p.id} value={p.id} className="text-xs">
                      {p.full_name.split(' ')[0]} ({p.role === 'admin' ? 'Admin' : 'Rep'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Select value={statusFilter} onValueChange={(val) => val && setStatusFilter(val)}>
              <SelectTrigger className="w-[130px] text-xs h-8 bg-muted/30">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Statuses</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
                <SelectItem value="Rescheduled">Rescheduled</SelectItem>
                <SelectItem value="Cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            <Select value={activityFilter} onValueChange={(val) => val && setActivityFilter(val)}>
              <SelectTrigger className="w-[130px] text-xs h-8 bg-muted/30">
                <SelectValue placeholder="All Activities" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Activities</SelectItem>
                {ACTIVITY_TYPES.map((t) => (
                  <SelectItem key={t} value={t} className="text-xs">
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Main content per view */}
        {loadedKey === null ? (
          <CalendarSkeleton />
        ) : (
        <div className={refreshing ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={refreshing}>
        {view === 'day' ? (
          <CalendarDayPanel label={selectedDayLabel} events={selectedDayEvents} />
        ) : view === 'agenda' ? (
          <div className="space-y-4">
            {agendaDates.length === 0 ? (
              <div className="rounded-lg border border-border bg-card p-12 text-center">
                <p className="text-sm text-muted-foreground">No leads or follow-ups in this range.</p>
              </div>
            ) : (
              agendaDates.map((dateKey) => (
                <CalendarDayPanel
                  key={dateKey}
                  label={format(new Date(dateKey), 'EEEE, MMM d, yyyy')}
                  events={eventsByDate[dateKey]}
                />
              ))
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <CalendarGrid
                days={gridDays}
                currentMonth={anchorDate}
                statsByDate={statsByDate}
                selectedDate={selectedDateKey}
                onSelectDate={setSelectedDateKey}
              />
            </div>
            <div>
              <CalendarDayPanel label={selectedDayLabel} events={selectedDayEvents} />
            </div>
          </div>
        )}
        </div>
        )}
      </div>
    </DashboardShell>
  );
}
