'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { LabourAttendance, LabourType } from '@/lib/types/site-accounts';
import { DateRange, presetRange, rangeDays, rangeLabel, shiftRange, validateRange } from '@/lib/site-accounts-period';
import { WEEKDAYS, addDaysIso, formatDayMonth, formatInr, formatInrCompact, formatWeekdayDate, localTodayIso, weekdayIndex } from '@/lib/site-accounts-format';
import { SegmentedControl } from './SegmentedControl';
import { DateRangeFields } from './DateRangeFields';
import { AttendanceDaySheet } from './AttendanceDaySheet';
import { AlertCard, PlusIcon, SaLoading, SaTableSkeleton } from './SaChrome';

interface AttendanceRollProps {
  siteId: string;
  siteName: string;
  siteStatusLabel: string;
  currentUserId: string;
  canManage: boolean;
  nameFor: (userId?: string | null) => string;
  /** Called after attendance changes, so the page can refresh its totals. */
  onChanged: () => void;
}

// Week and Month start on the current week / month; the arrows then move
// one week or one month at a time. 'custom' comes from the From–To fields.
type RangeMode = 'week' | 'month' | 'custom';

const MODE_OPTIONS: { value: RangeMode; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

// One column per day, so a custom range is capped to keep the grid readable.
const MAX_DAYS = 31;


export function AttendanceRoll({ siteId, siteName, siteStatusLabel, currentUserId, canManage, nameFor, onChanged }: AttendanceRollProps) {
  const [today] = useState(localTodayIso);
  const [mode, setMode] = useState<RangeMode>('week');
  const [range, setRange] = useState<DateRange>(() => presetRange('thisWeek', today));

  const chooseMode = (next: RangeMode) => {
    if (next === 'custom') return;
    setMode(next);
    setRange(presetRange(next === 'week' ? 'thisWeek' : 'thisMonth', today));
  };
  const [labourTypes, setLabourTypes] = useState<LabourType[] | null>(null);
  const [rows, setRows] = useState<LabourAttendance[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [openWithPicker, setOpenWithPicker] = useState(false);

  const period = useMemo(
    () => ({ days: rangeDays(range), label: rangeLabel(range), first: range.from, last: range.to, reachesToday: range.to >= today }),
    [range, today]
  );
  const periodKey = `${siteId}|${period.first}|${period.last}|${reloadTick}`;

  useEffect(() => {
    let cancelled = false;
    siteAccountsService
      .getLabourTypes(siteId)
      .then((types) => { if (!cancelled) setLabourTypes(types); })
      .catch(() => { if (!cancelled) setLoadError('Labour types could not be loaded. Refresh the page to try again.'); });
    return () => { cancelled = true; };
  }, [siteId, reloadTick]);

  useEffect(() => {
    let cancelled = false;
    siteAccountsService
      .getAttendanceBetween(siteId, period.first, period.last)
      .then((data) => {
        if (cancelled) return;
        setRows(data);
        setLoadedKey(periodKey);
        setLoadError(null);
      })
      .catch(() => { if (!cancelled) setLoadError('Attendance could not be loaded. Check your connection and try again.'); });
    return () => { cancelled = true; };
  }, [siteId, period.first, period.last, periodKey]);

  const loading = loadedKey !== periodKey || labourTypes === null;

  const byDayType = useMemo(() => {
    const map = new Map<string, LabourAttendance>();
    for (const row of rows) map.set(`${row.work_date}|${row.labour_type_id}`, row);
    return map;
  }, [rows]);

  const activeTypes = useMemo(() => (labourTypes ?? []).filter((lt) => lt.is_active), [labourTypes]);
  const shownTypes = (labourTypes ?? []).filter((lt) => lt.is_active || rows.some((r) => r.labour_type_id === lt.id));

  const gridRows = shownTypes.map((lt) => {
    const cells = period.days.map((day) => byDayType.get(`${day}|${lt.id}`));
    const max = Math.max(1, ...cells.map((c) => (c ? Number(c.worker_count) : 0)));
    const workers = cells.reduce((sum, c) => sum + (c ? Number(c.worker_count) : 0), 0);
    const amount = cells.reduce((sum, c) => sum + (c ? Number(c.amount) : 0), 0);
    return { lt, cells, max, workers, amount };
  });
  const dayAmounts = period.days.map((_, i) => gridRows.reduce((sum, r) => sum + (r.cells[i] ? Number(r.cells[i]!.amount) : 0), 0));
  const grandAmount = gridRows.reduce((sum, r) => sum + r.amount, 0);
  const grandWorkers = gridRows.reduce((sum, r) => sum + r.workers, 0);

  const dayCount = period.days.length;
  // Long ranges (a month) use a compact grid that fits the card without
  // scrolling sideways: narrower side columns, one-letter weekdays, short totals.
  const dense = dayCount > 14;
  const tableClass = `sa-t sa-mr ${dayCount <= 7 ? 'w7' : dense ? 'w31' : 'w14'}`;
  const chevron = (d: string) => (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
  );

  return (
    <div style={{ padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={chooseMode} ariaLabel="Period" />
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, border: '1px solid var(--sa-line)', borderRadius: 8, padding: 2 }}>
            <button type="button" className="sa-ibtn" aria-label={mode === 'month' ? 'Previous month' : mode === 'week' ? 'Previous week' : 'Previous period'} onClick={() => setRange((r) => shiftRange(r, -1))}>{chevron('m15 18-6-6 6-6')}</button>
            <span aria-live="polite" style={{ minWidth: 168, display: 'inline-flex', justifyContent: 'center', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
              {period.label}
            </span>
            <button type="button" className="sa-ibtn" aria-label={mode === 'month' ? 'Next month' : mode === 'week' ? 'Next week' : 'Next period'} disabled={period.reachesToday} onClick={() => setRange((r) => shiftRange(r, 1))}>{chevron('m9 18 6-6-6-6')}</button>
          </div>
          <DateRangeFields
            idPrefix="att"
            from={range.from}
            to={range.to}
            // Future days are fine (they show as empty columns), so only the length is capped.
            validate={(from, to) => validateRange(from, to, addDaysIso(today, 366), MAX_DAYS)}
            onChange={(from, to) => { setMode('custom'); setRange({ from, to }); }}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div aria-hidden="true" className="sa-muted" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          Fewer
          {['lv1', 'lv2', 'lv3', 'lv4'].map((cls) => <span key={cls} className={cls} style={{ width: 16, height: 12, borderRadius: 3 }} />)}
          More
        </div>
        <button
          type="button"
          className="sa-btn pri"
          disabled={labourTypes !== null && activeTypes.length === 0}
          title={labourTypes !== null && activeTypes.length === 0 ? 'Add a labour type under Settings first' : undefined}
          onClick={() => { setOpenWithPicker(true); setOpenDate(today); }}
        >
          <PlusIcon />Add attendance
        </button>
        </div>
      </div>
      <p className="sa-note" style={{ marginTop: -4 }}>
        Workers present per labour type{loading ? '' : `, ${period.label}: ${grandWorkers} worker-days, ${formatInr(grandAmount)}`}. Select a date to enter or correct that day.
      </p>

      {loadError ? (
        <AlertCard title="Attendance didn't load" text={loadError} onRetry={() => setReloadTick((t) => t + 1)} />
      ) : loading ? (
        // The grid's dates change with the period, so old numbers can't stand in: show a skeleton.
        <SaLoading label="Loading attendance">
          <SaTableSkeleton columns={[1.6, ...Array.from({ length: Math.min(period.days.length, 14) }, () => 0.6), 1]} rows={4} card={false} />
        </SaLoading>
      ) : (
        <div className="sa-box" style={{ overflowX: 'auto', opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }} aria-busy={loading}>
          <table className={tableClass}>
            <thead>
              <tr>
                <th scope="col" style={{ width: dense ? 124 : 168 }}>Labour type</th>
                {period.days.map((day) => {
                  const future = day > today;
                  return (
                    <th key={day} scope="col" style={{ padding: 4, textAlign: 'center', borderLeft: '1px solid var(--sa-line-3)' }}>
                      <button
                        type="button"
                        className={day === today ? 'sa-day today' : 'sa-day'}
                        disabled={future}
                        aria-label={future ? `${formatWeekdayDate(day)}, in the future` : `Enter attendance for ${formatWeekdayDate(day)}`}
                        onClick={() => { setOpenWithPicker(false); setOpenDate(day); }}
                      >
                        <span style={{ display: 'block' }}>{WEEKDAYS[weekdayIndex(day)].slice(0, dense ? 1 : 2)}</span>
                        <span style={{ display: 'block', fontWeight: 600, color: 'var(--sa-ink)', fontSize: 13 }}>{Number(day.slice(8))}</span>
                      </button>
                    </th>
                  );
                })}
                <th scope="col" className="sa-num" style={{ width: dense ? 116 : 130 }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {gridRows.map(({ lt, cells, max, workers, amount }) => (
                <tr key={lt.id}>
                  <th scope="row" style={{ textAlign: 'left', padding: '8px 12px', fontWeight: 500 }}>
                    <div>{lt.name}{!lt.is_active && <span className="sa-muted" style={{ fontWeight: 400 }}> (not in use)</span>}</div>
                    <div className="sa-muted" style={{ fontSize: 12, fontWeight: 400 }}>{formatInr(lt.daily_rate)} a day</div>
                  </th>
                  {cells.map((cell, i) => {
                    const day = period.days[i];
                    if (!cell) {
                      const sunday = weekdayIndex(day) === 0;
                      const cls = day > today ? 'fut' : sunday ? 'off' : '';
                      return <td key={day} className={`c ${cls}`}>{sunday && day <= today ? 'Off' : ''}</td>;
                    }
                    const count = Number(cell.worker_count);
                    const level = count === 0 ? 0 : Math.min(4, Math.ceil((count / max) * 4));
                    return (
                      <td
                        key={day}
                        className={`c lv${level}`}
                        title={`${lt.name}, ${formatDayMonth(day)}: ${count} at ${formatInr(Number(cell.rate_at_entry))} (entered by ${nameFor(cell.entered_by)})`}
                      >
                        {count}
                      </td>
                    );
                  })}
                  <td className="sa-num">
                    <div style={{ fontWeight: 600 }}>{formatInr(amount)}</div>
                    <div className="sa-muted" style={{ fontSize: dense ? 11 : 12, whiteSpace: 'nowrap' }}>{workers} worker-days</div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Day total</td>
                {dayAmounts.map((amount, i) => (
                  <td
                    key={period.days[i]}
                    className="sa-num"
                    title={amount ? `${formatDayMonth(period.days[i])}: ${formatInr(amount)}` : undefined}
                    style={{ textAlign: 'center', fontSize: dense ? 10 : 11, padding: dense ? '10px 0' : '10px 2px', borderLeft: '1px solid var(--sa-line-3)' }}
                  >
                    {/* The compact month grid drops the ₹ sign so the figure fits its column. */}
                    {amount ? (dense ? formatInrCompact(amount).replace('₹', '') : formatInrCompact(amount)) : ''}
                  </td>
                ))}
                <td className="sa-num">{formatInr(grandAmount)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {!loading && !loadError && shownTypes.length === 0 && (
        <p className="sa-note">No labour types yet.{canManage ? ' Add them under Settings to start recording attendance.' : ' Ask an admin or sales rep to add them.'}</p>
      )}
      {!loading && !loadError && shownTypes.length > 0 && rows.length === 0 && (
        <p className="sa-note">
          No attendance in {period.label}. This site is {siteStatusLabel.toLowerCase()}. Use the arrows to see earlier periods, or select a date to record a day.
        </p>
      )}

      {openDate && (
        <AttendanceDaySheet
          key={`${openDate}|${openWithPicker}`}
          siteId={siteId}
          siteName={siteName}
          workDate={openDate}
          allowDateChange={openWithPicker}
          labourTypes={activeTypes}
          currentUserId={currentUserId}
          canManage={canManage}
          nameFor={nameFor}
          onClose={() => setOpenDate(null)}
          onSaved={(date) => {
            setOpenDate(null);
            // Show the saved day if it is outside the period on screen.
            if (date < period.first || date > period.last) {
              setMode(mode === 'month' ? 'month' : 'week');
              setRange(presetRange(mode === 'month' ? 'thisMonth' : 'thisWeek', date));
            }
            setReloadTick((t) => t + 1);
            onChanged();
          }}
        />
      )}
    </div>
  );
}
