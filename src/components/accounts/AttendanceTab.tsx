'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { calcAttendanceAmount } from '@/lib/site-accounts-calc';
import { LabourType, LabourAttendance } from '@/lib/types/site-accounts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/common/DatePicker';
import { Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface AttendanceTabProps {
  siteId: string;
  currentUserId: string;
  isAdmin: boolean;
}

const RECENT_DAYS_LIMIT = 14;

function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function AttendanceTab({ siteId, currentUserId, isAdmin }: AttendanceTabProps) {
  const [labourTypes, setLabourTypes] = useState<LabourType[]>([]);
  // Rows for the "recent days" list only (bounded query, newest first).
  const [attendance, setAttendance] = useState<LabourAttendance[]>([]);
  // Rows for the date open in the day editor, loaded separately so any date
  // works, not just the ones inside the recent window. `dayRowsDate` records
  // which date they belong to, so the editor never shows another day's rows.
  const [dayRows, setDayRows] = useState<LabourAttendance[]>([]);
  const [dayRowsDate, setDayRowsDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingDate, setDeletingDate] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso());

  // Draft values for the day being edited, keyed by labour_type_id. `savedValues`
  // tracks what was last loaded/saved for this date so Save only re-sends rows the
  // user actually changed, and so re-opening the page to correct a count re-derives
  // from the existing row (editing it in place) rather than starting from blank.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedValues, setSavedValues] = useState<Record<string, string>>({});

  // A day holds at most one row per labour type (unique site/type/date), so
  // RECENT_DAYS_LIMIT × (all labour types) rows always covers that many complete
  // days without downloading the site's whole history.
  const loadRecent = async (types: LabourType[]) => {
    const rows = await siteAccountsService.getRecentAttendance(
      siteId,
      RECENT_DAYS_LIMIT * types.length
    );
    setAttendance(rows);
  };

  const loadDay = async (workDate: string) => {
    const rows = await siteAccountsService.getAttendance(siteId, workDate);
    setDayRows(rows);
    setDayRowsDate(workDate);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const types = await siteAccountsService.getLabourTypes(siteId);
      setLabourTypes(types);
      await loadRecent(types);
    } catch {
      toast.error('Failed to load attendance.');
    } finally {
      setLoading(false);
    }
  };

  // Re-read both the recent list and the open day after a save or delete.
  const refresh = async () => {
    await Promise.all([loadRecent(labourTypes), loadDay(selectedDate)]);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId]);

  // Load the open day's rows whenever the date changes (and on first render).
  useEffect(() => {
    let cancelled = false;
    siteAccountsService
      .getAttendance(siteId, selectedDate)
      .then((rows) => {
        if (cancelled) return;
        setDayRows(rows);
        setDayRowsDate(selectedDate);
      })
      .catch(() => {
        if (!cancelled) toast.error('Failed to load attendance for this date.');
      });
    return () => {
      cancelled = true;
    };
  }, [siteId, selectedDate]);

  const activeLabourTypes = useMemo(
    () => labourTypes.filter((lt) => lt.is_active),
    [labourTypes]
  );

  const dayLoaded = dayRowsDate === selectedDate;

  // Existing row for each labour type on the open day, keyed by labour_type_id.
  const dayRowByType = useMemo(() => {
    const map: Record<string, LabourAttendance> = {};
    if (dayRowsDate === selectedDate) {
      for (const row of dayRows) map[row.labour_type_id] = row;
    }
    return map;
  }, [dayRows, dayRowsDate, selectedDate]);

  // RLS only lets the row's author (or an admin) update it, so other people's
  // entries are shown read-only instead of failing on save.
  const isReadOnly = (labourTypeId: string): boolean => {
    const existing = dayRowByType[labourTypeId];
    return !isAdmin && !!existing && existing.entered_by !== currentUserId;
  };

  // Re-derive the day editor's values whenever the open day's rows or the labour
  // type list change. This is what makes editing an already-saved count hit the
  // same row: the draft is pre-filled from the existing (site_id, labour_type_id,
  // work_date) row rather than starting blank.
  useEffect(() => {
    const forDate: Record<string, string> = {};
    for (const lt of activeLabourTypes) {
      const existing = dayRowByType[lt.id];
      forDate[lt.id] = existing ? String(existing.worker_count) : '';
    }
    setDrafts(forDate);
    setSavedValues(forDate);
  }, [activeLabourTypes, dayRowByType]);

  const handleDraftChange = (labourTypeId: string, value: string) => {
    setDrafts((prev) => ({ ...prev, [labourTypeId]: value }));
  };

  const changedLabourTypes = activeLabourTypes.filter(
    (lt) => !isReadOnly(lt.id) && (drafts[lt.id] ?? '') !== (savedValues[lt.id] ?? '')
  );

  const handleSave = async () => {
    if (changedLabourTypes.length === 0) {
      toast.info('No changes to save.');
      return;
    }

    // Validate every changed, non-empty entry before sending anything, so a bad
    // value in one row never leaves another row half-saved.
    const toSave: { labourType: LabourType; count: number }[] = [];
    for (const lt of changedLabourTypes) {
      const raw = (drafts[lt.id] ?? '').trim();
      if (raw === '') {
        // Emptying a box that already has a saved count records 0 workers for
        // that day (deleting attendance is admin-only). A box that was blank
        // and stays blank has nothing to save.
        if (dayRowByType[lt.id]) toSave.push({ labourType: lt, count: 0 });
        continue;
      }
      const count = Number(raw);
      if (Number.isNaN(count) || count < 0) {
        toast.error(`Enter a valid worker count for ${lt.name}.`);
        return;
      }
      toSave.push({ labourType: lt, count });
    }

    if (toSave.length === 0) {
      toast.info('No changes to save.');
      return;
    }

    setSaving(true);
    try {
      for (const { labourType, count } of toSave) {
        await siteAccountsService.upsertAttendance({
          siteId,
          labourTypeId: labourType.id,
          workDate: selectedDate,
          workerCount: count,
          enteredBy: currentUserId,
        });
      }
      toast.success('Attendance saved.');
    } catch {
      toast.error('Failed to save attendance.');
    } finally {
      // Re-load regardless of outcome: if the loop failed partway through, the
      // rows that did save before the failure should still be reflected in the UI.
      await refresh().catch(() => toast.error('Failed to reload attendance.'));
      setSaving(false);
    }
  };

  const recentDates = useMemo(() => {
    const dates = Array.from(new Set(attendance.map((row) => row.work_date)));
    dates.sort((a, b) => b.localeCompare(a));
    return dates.slice(0, RECENT_DAYS_LIMIT);
  }, [attendance]);

  const dayTotal = (workDate: string): number =>
    attendance
      .filter((row) => row.work_date === workDate)
      .reduce((acc, row) => acc + row.amount, 0);

  const handleDeleteDay = async (workDate: string) => {
    if (
      !confirm(
        `Delete all attendance entries for ${format(new Date(workDate), 'dd MMM yyyy')}? This cannot be undone.`
      )
    )
      return;
    setDeletingDate(workDate);
    try {
      const rowsForDate = attendance.filter((row) => row.work_date === workDate);
      for (const row of rowsForDate) {
        await siteAccountsService.deleteAttendance(row.id);
      }
      toast.success('Attendance entries deleted.');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete attendance.');
    } finally {
      setDeletingDate(null);
    }
  };

  if (loading) {
    return <p className="p-6 text-xs text-muted-foreground">Loading attendance...</p>;
  }

  return (
    <div className="space-y-5">
      <Card className="shadow-2xs">
        <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">
            Daily Attendance
          </CardTitle>
          <DatePicker
            value={selectedDate}
            onChange={(value) => setSelectedDate(value || todayIso())}
            aria-label="Attendance date"
          />
        </CardHeader>
        <CardContent className="p-4 space-y-3">
          {activeLabourTypes.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">
              No active labour types. Add one under Settings to record attendance.
            </p>
          ) : (
            <div className="space-y-2">
              {activeLabourTypes.map((lt) => {
                const raw = drafts[lt.id] ?? '';
                const count = Number(raw);
                const hasValidCount = raw.trim() !== '' && !Number.isNaN(count) && count >= 0;
                const existing = dayRowByType[lt.id];
                // A saved day keeps the rate locked in when it was entered.
                const rate = existing ? existing.rate_at_entry : lt.daily_rate;
                const preview = hasValidCount ? calcAttendanceAmount(count, rate) : null;
                const readOnly = isReadOnly(lt.id);

                return (
                  <div
                    key={lt.id}
                    className="flex items-center justify-between gap-3 p-2 rounded-lg bg-muted/30"
                  >
                    <div className="min-w-0">
                      <Label htmlFor={`attendance-${lt.id}`} className="text-xs font-medium text-foreground truncate">
                        {lt.name}
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        ₹{rate}/day
                        {readOnly && ' · Entered by another user'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <Input
                        id={`attendance-${lt.id}`}
                        type="number"
                        step="0.5"
                        min="0"
                        placeholder="0"
                        className="h-8 w-24 text-xs"
                        value={raw}
                        disabled={!dayLoaded || readOnly}
                        onChange={(e) => handleDraftChange(lt.id, e.target.value)}
                      />
                      <span className="text-[11px] text-muted-foreground w-20 text-right">
                        {preview !== null ? formatCurrency(preview) : '—'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <Button
              size="sm"
              onClick={handleSave}
              disabled={saving || !dayLoaded || activeLabourTypes.length === 0}
              className="h-8 text-xs font-medium flex items-center gap-1.5"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-2xs">
        <CardHeader className="pb-3 border-b border-border/60">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">
            Recent Days
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          {recentDates.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">No attendance recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border/60">
                    <th className="py-2 pr-3 font-medium">Date</th>
                    {activeLabourTypes.map((lt) => (
                      <th key={lt.id} className="py-2 pr-3 font-medium text-right">
                        {lt.name}
                      </th>
                    ))}
                    <th className="py-2 pr-3 font-medium text-right">Total</th>
                    {isAdmin && <th className="py-2 pr-3 font-medium text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {recentDates.map((workDate) => (
                    <tr key={workDate} className="border-b border-border/40 last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {format(new Date(workDate), 'dd MMM yyyy')}
                      </td>
                      {activeLabourTypes.map((lt) => {
                        const row = attendance.find(
                          (a) => a.work_date === workDate && a.labour_type_id === lt.id
                        );
                        return (
                          <td key={lt.id} className="py-2 pr-3 text-right text-muted-foreground">
                            {row ? row.worker_count : '—'}
                          </td>
                        );
                      })}
                      <td className="py-2 pr-3 text-right font-medium text-foreground">
                        {formatCurrency(dayTotal(workDate))}
                      </td>
                      {isAdmin && (
                        <td className="py-2 pr-3 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={deletingDate === workDate}
                            onClick={() => handleDeleteDay(workDate)}
                            className="h-7 w-7 p-0 text-red-600 hover:text-red-700"
                            aria-label="Delete this day's attendance"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
