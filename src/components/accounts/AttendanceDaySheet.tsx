'use client';

import { Spinner } from '@/components/ui/skeleton';
import React, { useEffect, useRef, useState } from 'react';
import { DatePicker } from '@/components/common/DatePicker';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { calcAttendanceAmount } from '@/lib/site-accounts-calc';
import { LabourAttendance, LabourType } from '@/lib/types/site-accounts';
import { formatInr, formatWeekdayDate, localTodayIso } from '@/lib/site-accounts-format';
import { CloseIcon, SaOverlay } from './SaChrome';
import { QuickDateField } from './QuickDateField';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface AttendanceDayFormProps {
  siteId: string;
  siteName: string;
  /** The day the panel opens on. */
  workDate: string;
  /** Show a date field so another (past) day can be chosen. */
  allowDateChange?: boolean;
  /** Active labour types (inactive ones can't take new counts). */
  labourTypes: LabourType[];
  currentUserId: string;
  canManage: boolean;
  nameFor: (userId?: string | null) => string;
  onClose: () => void;
  /**
   * Called with the day that was saved or deleted. `complete` is false when
   * only some lines saved before an error (the error stays on screen).
   */
  onSaved: (date: string, complete: boolean) => void;
  /** Called when the chosen day changes (so a wrapper can show it in its title). */
  onDateChange?: (date: string) => void;
  /** Lets a wrapping overlay know a save is in flight, so it can refuse to close. */
  onSavingChange?: (saving: boolean) => void;
  /** Prefix for input ids, so two forms on one page never share an id. */
  idPrefix?: string;
  /**
   * 'sheet' is the side panel on the site page. 'quick' is the Quick entry
   * layout: date shortcuts, +/- steppers and an estimated cost bar.
   */
  variant?: 'sheet' | 'quick';
  /** Quick layout only: lets an admin or sales rep add a labour type without leaving. */
  onAddLabourType?: (name: string, dailyRate: number) => Promise<void>;
  /** Quick layout only: lets an admin or sales rep delete an unused labour type. */
  onDeleteLabourType?: (labourType: LabourType) => Promise<void>;
}

type AttendanceDaySheetProps = Omit<AttendanceDayFormProps, 'onDateChange' | 'onSavingChange' | 'idPrefix' | 'variant' | 'onAddLabourType' | 'onDeleteLabourType'>;

const MAX_WORKERS = 999.9; // labour_attendance.worker_count is NUMERIC(4,1)

function draftsFrom(labourTypes: LabourType[], rows: LabourAttendance[]): Record<string, string> {
  const byType = new Map(rows.map((row) => [row.labour_type_id, row]));
  return Object.fromEntries(labourTypes.map((lt) => {
    const row = byType.get(lt.id);
    return [lt.id, row ? String(row.worker_count) : ''];
  }));
}

// Form for entering or correcting one day's counts, without any overlay.
// It loads that day's saved rows itself, so the day can be anywhere, not just
// the period shown in the grid. Renders a scrolling body and a footer as
// siblings, so the parent's flex column decides the layout.
export function AttendanceDayForm({
  siteId, workDate: initialDate, allowDateChange, labourTypes, currentUserId, canManage, nameFor, onClose, onSaved,
  onDateChange, onSavingChange, idPrefix = 'day-panel', variant = 'sheet', onAddLabourType, onDeleteLabourType,
}: AttendanceDayFormProps) {
  const [today] = useState(localTodayIso);
  const [workDate, setWorkDate] = useState(initialDate);
  const [dayRows, setDayRows] = useState<LabourAttendance[]>([]);
  const [loadedDate, setLoadedDate] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [saving, setSavingState] = useState(false);
  const setSaving = (value: boolean) => {
    setSavingState(value);
    onSavingChange?.(value);
  };
  // Drafts are rebuilt only when the day changes, never because the parent
  // re-rendered, so typing is never lost.
  const typesRef = useRef(labourTypes);
  useEffect(() => {
    typesRef.current = labourTypes;
  }, [labourTypes]);

  useEffect(() => {
    let cancelled = false;
    siteAccountsService
      .getAttendanceBetween(siteId, workDate, workDate)
      .then((rows) => {
        if (cancelled) return;
        setDayRows(rows);
        setDrafts(draftsFrom(typesRef.current, rows));
        setLoadedDate(workDate);
        setError('');
      })
      .catch(() => { if (!cancelled) setError('This day could not be loaded. Close the panel and try again.'); });
    return () => { cancelled = true; };
  }, [siteId, workDate]);

  const loading = loadedDate !== workDate;
  const existingByType = new Map(dayRows.map((row) => [row.labour_type_id, row]));

  const changeDate = (value: string) => {
    if (!value) return;
    if (value > today) {
      setError('Attendance cannot be entered for a future date.');
      return;
    }
    setError('');
    setWorkDate(value);
    onDateChange?.(value);
  };

  // RLS only lets the row's author, an admin or a sales rep update it.
  const isReadOnly = (typeId: string) => {
    const row = existingByType.get(typeId);
    return !canManage && !!row && row.entered_by !== currentUserId;
  };

  const lines = labourTypes.map((lt) => {
    const row = existingByType.get(lt.id);
    const rate = row ? row.rate_at_entry : lt.daily_rate;
    const raw = (drafts[lt.id] ?? '').trim();
    const count = Number(raw);
    const amount = loading ? null : raw === '' ? (row ? 0 : null) : Number.isNaN(count) || count < 0 ? null : calcAttendanceAmount(Math.round(count * 10) / 10, rate);
    return { lt, row, rate, amount, readOnly: isReadOnly(lt.id) };
  });

  const dayTotal = lines.reduce((sum, line) => sum + (line.amount ?? 0), 0);

  const handleSave = async () => {
    if (loading) return;
    const toSave: { labourType: LabourType; count: number }[] = [];
    for (const { lt, row, readOnly } of lines) {
      if (readOnly) continue;
      const raw = (drafts[lt.id] ?? '').trim();
      const previous = row ? String(row.worker_count) : '';
      if (raw === previous) continue;
      if (raw === '') {
        // Emptying a saved count records 0 workers (deleting is admin-only).
        if (row) toSave.push({ labourType: lt, count: 0 });
        continue;
      }
      const count = Number(raw);
      if (Number.isNaN(count) || count < 0 || count > MAX_WORKERS) {
        setError(`Enter a worker count between 0 and ${MAX_WORKERS} for ${lt.name}.`);
        return;
      }
      toSave.push({ labourType: lt, count: Math.round(count * 10) / 10 });
    }

    if (toSave.length === 0) {
      toast.info('No changes to save.');
      onClose();
      return;
    }

    setSaving(true);
    let saved = 0;
    try {
      for (const { labourType, count } of toSave) {
        await siteAccountsService.upsertAttendance({
          siteId,
          labourTypeId: labourType.id,
          workDate,
          workerCount: count,
          enteredBy: currentUserId,
        });
        saved++;
      }
      toast.success(`Attendance saved for ${formatWeekdayDate(workDate)}.`);
      onSaved(workDate, true);
    } catch (err) {
      // Rows saved before the failure stay saved; reload so the grid shows them.
      setError(
        `${saved > 0 ? `Saved ${saved} of ${toSave.length}. ` : ''}${err instanceof Error ? err.message : 'Attendance could not be saved.'} Check the counts and try again.`
      );
      if (saved > 0) onSaved(workDate, false);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDay = async () => {
    if (!confirm(`Delete all attendance for ${formatWeekdayDate(workDate)}? This cannot be undone.`)) return;
    setSaving(true);
    try {
      for (const row of dayRows) await siteAccountsService.deleteAttendance(row.id);
      toast.success(`Attendance deleted for ${formatWeekdayDate(workDate)}.`);
      onSaved(workDate, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Attendance could not be deleted.');
    } finally {
      setSaving(false);
    }
  };

  const close = () => { if (!saving) onClose(); };

  if (variant === 'quick') {
    return (
      <QuickAttendanceLayout
        idPrefix={idPrefix}
        today={today}
        workDate={workDate}
        changeDate={changeDate}
        lines={lines}
        drafts={drafts}
        setDraft={(typeId, value) => {
          setDrafts((prev) => ({ ...prev, [typeId]: value }));
          setError('');
        }}
        dayTotal={dayTotal}
        loading={loading}
        saving={saving}
        error={error}
        canManage={canManage}
        hasSavedRows={dayRows.length > 0}
        nameFor={nameFor}
        onAddLabourType={canManage ? onAddLabourType : undefined}
        onDeleteLabourType={canManage ? onDeleteLabourType : undefined}
        onDeleteDay={handleDeleteDay}
        onCancel={close}
        onSave={handleSave}
      />
    );
  }

  return (
    <>
      <div style={{ flex: '1 1 auto', overflowY: 'auto', padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {allowDateChange && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <label htmlFor={`${idPrefix}-date`} className="sa-label" style={{ minWidth: 40 }}>Date</label>
            <DatePicker
              id={`${idPrefix}-date`}
              className="w-[200px] h-[38px] rounded-[8px] px-2.5 bg-[var(--sa-card)] border-[var(--sa-input)]"
              max={today}
              value={workDate}
              disabled={saving}
              onChange={(val) => {
                if (val) changeDate(val);
              }}
            />
          </div>
        )}
        {labourTypes.length === 0 && (
          <p className="sa-note">No labour types are in use. An admin or sales rep can add or switch them on under Settings.</p>
        )}
        {lines.map(({ lt, row, rate, amount, readOnly }) => (
          <div key={lt.id} style={{ display: 'grid', gridTemplateColumns: '1fr 96px 92px', gap: 12, alignItems: 'center', padding: '10px 12px', border: '1px solid var(--sa-line-2)', borderRadius: 10 }}>
            <div>
              <label htmlFor={`${idPrefix}-count-${lt.id}`} style={{ fontSize: 14, fontWeight: 500 }}>{lt.name}</label>
              <div className="sa-muted" style={{ fontSize: 12 }}>{formatInr(rate)} a day{row ? ', rate locked when entered' : ''}</div>
              {readOnly && (
                <div style={{ fontSize: 12, color: 'var(--sa-warn)', marginTop: 2 }}>
                  Entered by {nameFor(row?.entered_by)}. Only they, an admin or a sales rep can change it.
                </div>
              )}
            </div>
            <input
              id={`${idPrefix}-count-${lt.id}`}
              className="sa-inp"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.5"
              placeholder="0"
              value={drafts[lt.id] ?? ''}
              disabled={readOnly || saving || loading}
              onChange={(e) => {
                setDrafts((prev) => ({ ...prev, [lt.id]: e.target.value }));
                setError('');
              }}
            />
            <div className="sa-num sa-ink2" style={{ fontSize: 13 }}>{amount === null ? '—' : formatInr(amount)}</div>
          </div>
        ))}
        <p className="sa-muted" style={{ margin: '4px 0 0', fontSize: 12 }}>
          Clearing a saved count records 0 workers for that day.{canManage ? '' : ' Only admins and sales reps can delete a whole day.'}
        </p>
        {error && <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--sa-neg)' }}>{error}</p>}
      </div>
      <div style={{ padding: '16px 22px', borderTop: '1px solid var(--sa-line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div className="sa-muted" style={{ fontSize: 13 }}>
          Day total <strong style={{ color: 'var(--sa-ink)', fontVariantNumeric: 'tabular-nums' }}>{formatInr(dayTotal)}</strong>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {canManage && !loading && dayRows.length > 0 && (
            <button type="button" className="sa-btn danger" disabled={saving} onClick={handleDeleteDay}>Delete day</button>
          )}
          <button type="button" className="sa-btn" disabled={saving} onClick={close}>Cancel</button>
          <button type="button" className="sa-btn pri" disabled={saving || loading || labourTypes.length === 0} onClick={handleSave}>{saving ? <><Spinner />Saving…</> : 'Save attendance'}</button>
        </div>
      </div>
    </>
  );
}

// Side panel wrapper used by the attendance grid on the site page.
export function AttendanceDaySheet(props: AttendanceDaySheetProps) {
  const [workDate, setWorkDate] = useState(props.workDate);
  const [saving, setSaving] = useState(false);
  const close = () => { if (!saving) props.onClose(); };

  return (
    <SaOverlay variant="side" labelledBy="day-panel-title" onClose={close}>
      <div style={{ padding: '20px 22px', borderBottom: '1px solid var(--sa-line)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2 id="day-panel-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Attendance for {formatWeekdayDate(workDate)}</h2>
          <p className="sa-muted" style={{ margin: '4px 0 0', fontSize: 13 }}>{props.siteName}</p>
        </div>
        <button type="button" className="sa-ibtn" aria-label="Close" onClick={close}><CloseIcon /></button>
      </div>
      <AttendanceDayForm {...props} onDateChange={setWorkDate} onSavingChange={setSaving} />
    </SaOverlay>
  );
}

interface QuickLine {
  lt: LabourType;
  row?: LabourAttendance;
  rate: number;
  amount: number | null;
  readOnly: boolean;
}

interface QuickAttendanceLayoutProps {
  idPrefix: string;
  today: string;
  workDate: string;
  changeDate: (iso: string) => void;
  lines: QuickLine[];
  drafts: Record<string, string>;
  setDraft: (typeId: string, value: string) => void;
  dayTotal: number;
  loading: boolean;
  saving: boolean;
  error: string;
  canManage: boolean;
  hasSavedRows: boolean;
  nameFor: (userId?: string | null) => string;
  onAddLabourType?: (name: string, dailyRate: number) => Promise<void>;
  onDeleteLabourType?: (labourType: LabourType) => Promise<void>;
  onDeleteDay: () => void;
  onCancel: () => void;
  onSave: () => void;
}

// Quick entry layout of the same form: same state and save logic, laid out
// for fast taps (date shortcuts and +/- steppers).
function QuickAttendanceLayout({
  idPrefix, today, workDate, changeDate, lines, drafts, setDraft, dayTotal, loading, saving, error,
  canManage, hasSavedRows, nameFor, onAddLabourType, onDeleteLabourType, onDeleteDay, onCancel, onSave,
}: QuickAttendanceLayoutProps) {
  const [deletingTypeId, setDeletingTypeId] = useState<string | null>(null);
  const deleteType = async (labourType: LabourType) => {
    if (!onDeleteLabourType) return;
    setDeletingTypeId(labourType.id);
    try {
      await onDeleteLabourType(labourType);
    } finally {
      setDeletingTypeId(null);
    }
  };
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRate, setNewRate] = useState('');
  const [addError, setAddError] = useState('');
  const [creating, setCreating] = useState(false);

  const step = (typeId: string, delta: number) => {
    const current = Number((drafts[typeId] ?? '').trim() || 0);
    const base = Number.isNaN(current) ? 0 : current;
    const next = Math.min(MAX_WORKERS, Math.max(0, Math.round((base + delta) * 10) / 10));
    setDraft(typeId, String(next));
  };

  const submitNewType = async () => {
    if (!onAddLabourType) return;
    const name = newName.trim();
    const rate = Number(newRate);
    if (!name) { setAddError('Enter a name for the labour type.'); return; }
    if (!newRate || Number.isNaN(rate) || rate <= 0) { setAddError('Enter a daily rate greater than 0.'); return; }
    setCreating(true);
    try {
      await onAddLabourType(name, rate);
      toast.success(`${name} added.`);
      setNewName('');
      setNewRate('');
      setAddError('');
      setAdding(false);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'The labour type could not be added.');
    } finally {
      setCreating(false);
    }
  };

  const busy = saving || loading;

  return (
    <>
      <div className="sa-qe-body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span id={`${idPrefix}-date-label`} className="sa-label">Date</span>
          <QuickDateField id={`${idPrefix}-date`} value={workDate} today={today} onChange={changeDate} disabled={saving} />
        </div>

        {lines.length === 0 && (
          <p className="sa-note">No labour types are in use on this site.{onAddLabourType ? ' Add one below to start.' : ' An admin or sales rep can add them under the site\u2019s Settings.'}</p>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-busy={loading}>
          {lines.map(({ lt, row, rate, amount, readOnly }) => {
            const raw = drafts[lt.id] ?? '';
            const disabled = readOnly || busy;
            return (
              <div key={lt.id} className="sa-qe-line">
                <div style={{ minWidth: 0 }}>
                  <label htmlFor={`${idPrefix}-count-${lt.id}`} className="sa-qe-line-name">{lt.name}</label>
                  <div className="sa-muted" style={{ fontSize: 13 }}>
                    {formatInr(rate)}/day
                    {amount !== null && amount > 0 && <strong className="sa-qe-line-amt"> &bull; {formatInr(amount)}</strong>}
                  </div>
                  {readOnly && (
                    <div style={{ fontSize: 12, color: 'var(--sa-warn)', marginTop: 2 }}>
                      Entered by {nameFor(row?.entered_by)}. Only they, an admin or a sales rep can change it.
                    </div>
                  )}
                </div>
                <div className="sa-step">
                  <button type="button" className="sa-step-btn" aria-label={`One less ${lt.name}`} disabled={disabled || Number(raw || 0) <= 0} onClick={() => step(lt.id, -1)}>
                    <Minus aria-hidden="true" size={16} />
                  </button>
                  <input
                    id={`${idPrefix}-count-${lt.id}`}
                    className="sa-inp sa-step-inp"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.5"
                    placeholder="0"
                    value={raw}
                    disabled={disabled}
                    onChange={(e) => setDraft(lt.id, e.target.value)}
                  />
                  <button type="button" className="sa-step-btn" aria-label={`One more ${lt.name}`} disabled={disabled} onClick={() => step(lt.id, 1)}>
                    <Plus aria-hidden="true" size={16} />
                  </button>
                  {onDeleteLabourType && (
                    <button
                      type="button"
                      className="sa-ibtn del"
                      aria-label={`Delete labour type ${lt.name}`}
                      title={row ? `${lt.name} has attendance, so it can't be deleted` : `Delete labour type ${lt.name}`}
                      disabled={busy || deletingTypeId === lt.id}
                      onClick={() => deleteType(lt)}
                    >
                      {deletingTypeId === lt.id ? <Spinner /> : <Trash2 aria-hidden="true" size={16} />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {lines.length > 0 && (
          <div className="sa-qe-total" aria-live="polite">
            <span className="sa-muted">Estimated day cost</span>
            <strong>{formatInr(dayTotal)}</strong>
          </div>
        )}

        {onAddLabourType && (adding ? (
          <div className="sa-qe-add">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label htmlFor={`${idPrefix}-new-name`} className="sa-label">Labour type</label>
                <input id={`${idPrefix}-new-name`} className="sa-inp" placeholder="e.g. Helper" value={newName} disabled={creating}
                  onChange={(e) => { setNewName(e.target.value); setAddError(''); }} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label htmlFor={`${idPrefix}-new-rate`} className="sa-label">Daily rate (₹)</label>
                <input id={`${idPrefix}-new-rate`} className="sa-inp" type="number" min="0" step="1" inputMode="decimal" placeholder="e.g. 700" value={newRate} disabled={creating}
                  onChange={(e) => { setNewRate(e.target.value); setAddError(''); }} />
              </div>
            </div>
            {addError && <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--sa-neg)' }}>{addError}</p>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="sa-btn" disabled={creating} onClick={() => { setAdding(false); setAddError(''); }}>Cancel</button>
              <button type="button" className="sa-btn pri" disabled={creating} onClick={submitNewType}>{creating ? <><Spinner />Adding…</> : 'Add labour type'}</button>
            </div>
          </div>
        ) : (
          <button type="button" className="sa-btn sa-qe-addbtn" disabled={saving} onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" size={16} />Add labour type (extra person)
          </button>
        ))}

        {error && <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--sa-neg)' }}>{error}</p>}
      </div>
      <div className="sa-qe-foot">
        {canManage && !loading && hasSavedRows && (
          <button type="button" className="sa-btn danger" style={{ marginRight: 'auto' }} disabled={saving} onClick={onDeleteDay}>Delete day</button>
        )}
        <button type="button" className="sa-btn" disabled={saving} onClick={onCancel}>Cancel</button>
        <button type="button" className="sa-btn pri" disabled={busy || lines.length === 0} onClick={onSave}>{saving ? <><Spinner />Saving…</> : 'Save entry'}</button>
      </div>
    </>
  );
}
