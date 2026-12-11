'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { LabourType } from '@/lib/types/site-accounts';
import { formatInr } from '@/lib/site-accounts-format';
import { toast } from 'sonner';

interface LabourTypeManagerProps {
  siteId: string;
  /** Called after a labour type is added, re-rated, switched on/off or deleted. */
  onChanged?: () => void;
}

export function LabourTypeManager({ siteId, onChanged }: LabourTypeManagerProps) {
  const [labourTypes, setLabourTypes] = useState<LabourType[] | null>(null);
  const [draftRates, setDraftRates] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState('');
  const [newRate, setNewRate] = useState('');
  const [creating, setCreating] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  /** Days of attendance per labour type; only unused types can be deleted. */
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    siteAccountsService
      .getLabourTypes(siteId)
      .then((types) => {
        if (cancelled) return;
        setLabourTypes(types);
        setDraftRates(Object.fromEntries(types.map((t) => [t.id, String(t.daily_rate)])));
        return Promise.all(types.map((t) => siteAccountsService.countLabourTypeAttendance(t.id).then((n) => [t.id, n] as const)));
      })
      .then((counts) => { if (!cancelled && counts) setUsage(Object.fromEntries(counts)); })
      .catch(() => { if (!cancelled) toast.error('Labour types could not be loaded.'); });
    return () => { cancelled = true; };
  }, [siteId, tick]);

  const handleRateBlur = async (labourType: LabourType) => {
    const draft = draftRates[labourType.id];
    const rate = Number(draft);
    if (!draft || Number.isNaN(rate) || rate < 0) {
      toast.error('Enter a valid daily rate.');
      setDraftRates((prev) => ({ ...prev, [labourType.id]: String(labourType.daily_rate) }));
      return;
    }
    if (rate === Number(labourType.daily_rate)) return;
    try {
      await siteAccountsService.updateLabourTypeRate(labourType.id, rate);
      toast.success(`${labourType.name} is now ${formatInr(rate)} a day for new entries.`);
      onChanged?.();
      reload();
    } catch {
      toast.error('Failed to update the daily rate.');
      setDraftRates((prev) => ({ ...prev, [labourType.id]: String(labourType.daily_rate) }));
    }
  };

  const handleToggleActive = async (labourType: LabourType) => {
    setTogglingId(labourType.id);
    try {
      await siteAccountsService.setLabourTypeActive(labourType.id, !labourType.is_active);
      toast.success(labourType.is_active ? `${labourType.name} is no longer in use. Past days keep their counts.` : `${labourType.name} is back in use.`);
      onChanged?.();
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update the labour type.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (labourType: LabourType) => {
    const days = usage[labourType.id];
    if (days === undefined) return;
    if (days > 0) {
      toast.error(`${labourType.name} is used on ${days} ${days === 1 ? 'day' : 'days'} of attendance, so it can't be deleted. Switch it to Not in use instead; past days keep their counts.`);
      return;
    }
    if (!confirm(`Delete the labour type "${labourType.name}"? This cannot be undone.`)) return;
    setDeletingId(labourType.id);
    try {
      await siteAccountsService.deleteLabourType(labourType.id);
      toast.success(`${labourType.name} deleted.`);
      onChanged?.();
      reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'The labour type could not be deleted.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Number(newRate);
    if (!newName.trim() || !newRate || Number.isNaN(rate) || rate < 0) {
      toast.error('Enter a labour type name and a valid daily rate.');
      return;
    }
    setCreating(true);
    try {
      await siteAccountsService.createLabourType(siteId, newName.trim(), rate);
      toast.success(`${newName.trim()} added.`);
      setNewName('');
      setNewRate('');
      onChanged?.();
      reload();
    } catch {
      toast.error('Failed to add the labour type.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <section aria-labelledby="lt" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 id="lt" className="sa-h3">Labour types and daily rates</h3>
      <p className="sa-note">A rate change applies to days entered after it. Past days keep the rate they were entered at. Only labour types with no attendance can be deleted; switch a used one to Not in use instead.</p>
      <div className="sa-box" style={{ overflow: 'hidden' }}>
        <table className="sa-t">
          <thead>
            <tr>
              <th scope="col" style={{ width: '40%' }}>Labour type</th>
              <th scope="col" className="sa-num" style={{ width: '24%' }}>Daily rate</th>
              <th scope="col" style={{ width: '26%' }}>In use</th>
              <th scope="col" style={{ width: '10%' }}><span className="sa-sr">Delete</span></th>
            </tr>
          </thead>
          <tbody>
            {labourTypes === null ? (
              <tr><td colSpan={4}><div className="sa-sk" style={{ width: '60%' }} /></td></tr>
            ) : labourTypes.length === 0 ? (
              <tr><td colSpan={4} className="sa-muted">No labour types yet. Add the first one below.</td></tr>
            ) : (
              labourTypes.map((lt) => (
                <tr key={lt.id}>
                  <td style={{ fontWeight: 500 }}>{lt.name}</td>
                  <td className="sa-num">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      ₹
                      <input
                        className="sa-inp"
                        style={{ width: 92, textAlign: 'right' }}
                        type="number"
                        min="0"
                        aria-label={`Daily rate for ${lt.name}`}
                        value={draftRates[lt.id] ?? ''}
                        onChange={(e) => setDraftRates((prev) => ({ ...prev, [lt.id]: e.target.value }))}
                        onBlur={() => handleRateBlur(lt)}
                      />
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={lt.is_active ? 'sa-seg on' : 'sa-seg'}
                      aria-pressed={lt.is_active}
                      disabled={togglingId === lt.id}
                      onClick={() => handleToggleActive(lt)}
                    >
                      {lt.is_active ? 'In use' : 'Not in use'}
                    </button>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    {(() => {
                      const days = usage[lt.id];
                      const used = days !== undefined && days > 0;
                      const hint = days === undefined
                        ? 'Checking whether it has attendance…'
                        : used
                          ? `Used on ${days} ${days === 1 ? 'day' : 'days'}, so it can't be deleted. Switch it to Not in use instead.`
                          : `Delete ${lt.name}`;
                      return (
                        <button
                          type="button"
                          className="sa-ibtn del"
                          aria-label={`Delete ${lt.name}`}
                          aria-disabled={used || days === undefined}
                          title={hint}
                          style={used || days === undefined ? { opacity: 0.35 } : undefined}
                          disabled={deletingId === lt.id}
                          onClick={() => handleDelete(lt)}
                        >
                          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
                        </button>
                      );
                    })()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <form onSubmit={handleCreate} style={{ display: 'flex', gap: 8, padding: '12px 14px', flexWrap: 'wrap', borderTop: '1px solid var(--sa-line-2)' }}>
          <input className="sa-inp" style={{ flex: '1 1 160px', width: 'auto' }} aria-label="New labour type name" placeholder="New labour type, e.g. Painter" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <input className="sa-inp" style={{ flex: '0 1 120px', width: 'auto' }} type="number" min="0" aria-label="Daily rate in rupees" placeholder="Daily rate ₹" value={newRate} onChange={(e) => setNewRate(e.target.value)} />
          <button type="submit" className="sa-btn" disabled={creating}>Add</button>
        </form>
      </div>
    </section>
  );
}
