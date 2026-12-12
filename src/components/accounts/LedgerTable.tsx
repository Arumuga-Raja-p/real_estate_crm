'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { ClientPayment, LedgerKind, MaterialPurchase, SiteExpense } from '@/lib/types/site-accounts';
import { addDaysIso, formatDayMonth, formatInr, localTodayIso, slugify } from '@/lib/site-accounts-format';
import { downloadCsv, toCsv } from '@/lib/csv';
import { SegmentedControl } from './SegmentedControl';
import { DateRangeFields } from './DateRangeFields';
import { DateRange, validateRange } from '@/lib/site-accounts-period';
import { AlertCard, CloseIcon, DownloadIcon, PlusIcon, SaLoading, SaOverlay, SaTableSkeleton } from './SaChrome';
import { Entry, LEDGER_CONFIG, LedgerEntryForm, capitalise } from './LedgerEntryForm';
import { Spinner } from '@/components/ui/skeleton';
import { toast } from 'sonner';

type LedgerRow = MaterialPurchase | SiteExpense | ClientPayment;
type RangeChoice = 'all' | '30' | '7' | 'custom';

function toEntry(kind: LedgerKind, row: LedgerRow): Entry {
  const base = { id: row.id, amount: Number(row.amount), enteredBy: row.entered_by ?? null, note: row.notes ?? '', quantity: '', supplier: '' };
  if (kind === 'material') {
    const r = row as MaterialPurchase;
    return { ...base, date: r.purchase_date, description: r.item, quantity: r.quantity ?? '', supplier: r.supplier ?? '' };
  }
  if (kind === 'expense') {
    const r = row as SiteExpense;
    return { ...base, date: r.expense_date, description: r.particular };
  }
  const r = row as ClientPayment;
  return { ...base, date: r.payment_date, description: r.particular ?? '' };
}

function detailsOf(kind: LedgerKind, e: Entry): string {
  if (kind === 'material') return [e.quantity, e.supplier].filter(Boolean).join(', ');
  return e.note;
}

// 'custom' has no button: it's set from the From–To fields.
const RANGE_OPTIONS: { value: RangeChoice; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: '30', label: 'Last 30 days' },
  { value: '7', label: 'Last 7 days' },
];

interface LedgerTableProps {
  kind: LedgerKind;
  siteId: string;
  siteName: string;
  currentUserId: string;
  canManage: boolean;
  nameFor: (userId?: string | null) => string;
  /** Called after an add, edit or delete, so the page can refresh its totals. */
  onChanged: () => void;
}

export function LedgerTable({ kind, siteId, siteName, currentUserId, canManage, nameFor, onChanged }: LedgerTableProps) {
  const config = LEDGER_CONFIG[kind];
  const [today] = useState(localTodayIso);
  const [rangeChoice, setRangeChoice] = useState<RangeChoice>('all');
  const [custom, setCustom] = useState<DateRange | null>(null);
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const range = useMemo<{ from?: string; to?: string }>(() => {
    if (rangeChoice === 'custom' && custom) return custom;
    if (rangeChoice === 'all' || rangeChoice === 'custom') return {};
    return { from: addDaysIso(today, -(Number(rangeChoice) - 1)), to: today };
  }, [rangeChoice, custom, today]);
  const loadKey = `${kind}|${siteId}|${range.from ?? ''}|${range.to ?? ''}|${reloadTick}`;

  const choosePreset = (choice: RangeChoice) => {
    setCustom(null);
    setRangeChoice(choice);
  };

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<LedgerRow[]> => {
      if (kind === 'material') return siteAccountsService.getMaterialPurchases(siteId, range);
      if (kind === 'expense') return siteAccountsService.getSiteExpenses(siteId, range);
      return siteAccountsService.getClientPayments(siteId, range);
    };
    load()
      .then((rows) => {
        if (cancelled) return;
        setEntries(rows.map((r) => toEntry(kind, r)));
        setLoadedKey(loadKey);
        setLoadError(null);
      })
      .catch(() => { if (!cancelled) setLoadError('The connection to the database dropped. Your entries are safe. Try again, or check your internet connection.'); });
    return () => { cancelled = true; };
  }, [kind, siteId, range, loadKey]);

  const loading = loadedKey !== loadKey;
  const firstLoad = loadedKey === null;
  const query = search.trim().toLowerCase();
  const visible = query
    ? entries.filter((e) => `${e.description} ${detailsOf(kind, e)}`.toLowerCase().includes(query))
    : entries;
  const visibleTotal = visible.reduce((sum, e) => sum + e.amount, 0);
  const canEdit = (e: Entry) => canManage || e.enteredBy === currentUserId;
  const rangeText = rangeChoice === 'custom' && custom
    ? ` between ${formatDayMonth(custom.from)} and ${formatDayMonth(custom.to)}`
    : rangeChoice === '7' ? ' in the last 7 days' : rangeChoice === '30' ? ' in the last 30 days' : '';

  const openAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (e: Entry) => {
    setEditing(e);
    setDialogOpen(true);
  };

  const handleSaved = () => {
    setDialogOpen(false);
    if (!editing) choosePreset('all');
    setReloadTick((t) => t + 1);
    onChanged();
  };

  const handleDelete = async (e: Entry) => {
    if (!confirm(`Delete the ${config.noun} "${e.description || formatInr(e.amount)}" from ${formatDayMonth(e.date)}? This cannot be undone.`)) return;
    setDeletingId(e.id);
    try {
      if (kind === 'material') await siteAccountsService.deleteMaterialPurchase(e.id);
      else if (kind === 'expense') await siteAccountsService.deleteSiteExpense(e.id);
      else await siteAccountsService.deleteClientPayment(e.id);
      toast.success(`${capitalise(config.noun)} deleted.`);
      setReloadTick((t) => t + 1);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `The ${config.noun} could not be deleted.`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleExport = () => {
    const headers = ['Date', config.descHead, ...(kind === 'material' ? ['Quantity', 'Supplier'] : [config.detailHead]), 'Added by', 'Amount (INR)'];
    const rows = visible.map((e) => [
      e.date,
      e.description,
      ...(kind === 'material' ? [e.quantity, e.supplier] : [e.note]),
      nameFor(e.enteredBy),
      e.amount,
    ]);
    const suffix = rangeChoice === 'custom' && custom
      ? `${custom.from}-to-${custom.to}`
      : rangeChoice === 'all' || rangeChoice === 'custom' ? 'all-time' : `last-${rangeChoice}-days`;
    downloadCsv(`${slugify(siteName)}-${slugify(config.title)}-${suffix}.csv`, toCsv(headers, rows));
    toast.success(`Exported ${visible.length} ${visible.length === 1 ? 'row' : 'rows'}, total ${formatInr(visibleTotal)}.`);
  };

  const iconProps = { 'aria-hidden': true, width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

  return (
    <div style={{ padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <SegmentedControl options={RANGE_OPTIONS} value={rangeChoice} onChange={choosePreset} ariaLabel="Date range" />
          <DateRangeFields
            idPrefix={`${kind}-range`}
            from={range.from ?? ''}
            to={range.to ?? ''}
            max={today}
            validate={(from, to) => validateRange(from, to, today)}
            onChange={(from, to) => { setCustom({ from, to }); setRangeChoice('custom'); }}
          />
          {loading && !firstLoad && <span role="status" className="sa-muted" style={{ display: 'inline-flex' }}><Spinner /><span className="sa-sr">Loading</span></span>}
          <input
            className="sa-inp"
            style={{ width: 220 }}
            type="search"
            aria-label={config.searchLabel}
            placeholder={config.searchLabel}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="sa-btn" disabled={loading || visible.length === 0} onClick={handleExport}><DownloadIcon />Export CSV</button>
          <button type="button" className="sa-btn pri" onClick={openAdd}><PlusIcon />Add {config.noun}</button>
        </div>
      </div>

      {loadError ? (
        <AlertCard title={`${config.title} didn't load`} text={loadError} onRetry={() => setReloadTick((t) => t + 1)} />
      ) : firstLoad ? (
        <SaLoading label={`Loading ${config.nounPlural}`}>
          <SaTableSkeleton columns={[0.8, 1.9, 1.8, 1.1, 1, 0.5]} rows={6} card={false} />
        </SaLoading>
      ) : (
        <>
          <div className="sa-box" style={{ overflowX: 'auto', opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }} aria-busy={loading}>
            <table className="sa-t" style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: '11%' }}>Date</th>
                  <th scope="col" style={{ width: '27%' }}>{config.descHead}</th>
                  <th scope="col" style={{ width: '26%' }}>{config.detailHead}</th>
                  <th scope="col" style={{ width: '15%' }}>Added by</th>
                  <th scope="col" className="sa-num" style={{ width: '13%' }}>Amount</th>
                  <th scope="col" style={{ width: '8%' }}><span className="sa-sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((e) => {
                  const editable = canEdit(e);
                  const label = e.description || config.noun;
                  const lockText = `Only ${nameFor(e.enteredBy)}, an admin or a sales rep can edit this`;
                  return (
                    <tr key={e.id}>
                      <td className="sa-ink2" style={{ whiteSpace: 'nowrap' }}>{formatDayMonth(e.date)}</td>
                      <td style={{ fontWeight: 500 }}>{e.description || <span className="sa-muted" style={{ fontWeight: 400 }}>No description</span>}</td>
                      <td className="sa-ink2">{detailsOf(kind, e) || '—'}</td>
                      <td className="sa-ink2">{nameFor(e.enteredBy)}</td>
                      <td className="sa-num" style={{ fontWeight: 600 }}>{formatInr(e.amount)}</td>
                      <td>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
                          {editable ? (
                            <button type="button" className="sa-ibtn" aria-label={`Edit ${label}`} onClick={() => openEdit(e)}>
                              <svg {...iconProps}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
                            </button>
                          ) : (
                            <span className="sa-ibtn" style={{ cursor: 'default' }} title={lockText}>
                              <svg role="img" aria-label={lockText} width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
                            </span>
                          )}
                          {canManage && (
                            <button type="button" className="sa-ibtn del" aria-label={`Delete ${label}`} disabled={deletingId === e.id} onClick={() => handleDelete(e)}>
                              <svg {...iconProps}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td>{visible.length} {visible.length === 1 ? config.noun : config.nounPlural}</td>
                  <td />
                  <td />
                  <td className="sa-num">{formatInr(visibleTotal)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          {!loading && visible.length === 0 && (
            <div className="sa-muted" style={{ padding: 18, textAlign: 'center', fontSize: 13 }}>
              {query
                ? `Nothing matches "${search.trim()}"${rangeText}.`
                : `No ${config.nounPlural}${rangeText}. Choose a longer date range, or select add ${config.noun}.`}
            </div>
          )}
        </>
      )}

      {dialogOpen && (
        <SaOverlay variant="center" labelledBy="ledger-dialog-title" onClose={() => { if (!saving) setDialogOpen(false); }}>
          <div style={{ padding: '20px 22px 6px', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <h2 id="ledger-dialog-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{editing ? 'Edit' : 'Add'} {config.noun}</h2>
            <button type="button" className="sa-ibtn" aria-label="Close" onClick={() => { if (!saving) setDialogOpen(false); }}><CloseIcon /></button>
          </div>
          <LedgerEntryForm
            key={editing?.id ?? 'new'}
            kind={kind}
            siteId={siteId}
            currentUserId={currentUserId}
            editing={editing}
            idPrefix="f"
            onSaved={handleSaved}
            onCancel={() => setDialogOpen(false)}
            onSavingChange={setSaving}
          />
        </SaOverlay>
      )}
    </div>
  );
}
