'use client';

import React, { useState } from 'react';
import { DatePicker } from '@/components/common/DatePicker';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { LedgerKind } from '@/lib/types/site-accounts';
import { localTodayIso } from '@/lib/site-accounts-format';
import { Spinner } from '@/components/ui/skeleton';
import { QuickDateField } from './QuickDateField';
import { toast } from 'sonner';

// One normalised shape for the three ledgers, so the table, search, dialog
// and export are written once. `note` is the notes column (expense note,
// payment method).
export interface Entry {
  id: string;
  date: string;
  description: string;
  quantity: string;
  supplier: string;
  note: string;
  amount: number;
  enteredBy: string | null;
}

export interface LedgerConfig {
  noun: string;
  nounPlural: string;
  title: string;
  descHead: string;
  descHint: string;
  descRequired: boolean;
  detailHead: string;
  detailHint: string;
  searchLabel: string;
}

export const LEDGER_CONFIG: Record<LedgerKind, LedgerConfig> = {
  material: {
    noun: 'purchase', nounPlural: 'purchases', title: 'Material purchases',
    descHead: 'Item', descHint: 'e.g. Cement, OPC 53 grade', descRequired: true,
    detailHead: 'Quantity and supplier', detailHint: '', searchLabel: 'Search items or suppliers',
  },
  expense: {
    noun: 'expense', nounPlural: 'expenses', title: 'Expenses',
    descHead: 'Particular', descHint: 'e.g. Diesel for concrete mixer', descRequired: true,
    detailHead: 'Note', detailHint: 'e.g. 40 litres', searchLabel: 'Search expenses',
  },
  payment: {
    noun: 'payment', nounPlural: 'payments', title: 'Payments received',
    descHead: 'Payment for', descHint: 'e.g. Slab completion instalment', descRequired: false,
    detailHead: 'Method', detailHint: 'e.g. Bank transfer', searchLabel: 'Search payments',
  },
};

export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

interface Draft {
  date: string;
  description: string;
  quantity: string;
  supplier: string;
  note: string;
  amount: string;
}

interface LedgerEntryFormProps {
  kind: LedgerKind;
  siteId: string;
  currentUserId: string;
  /** The entry being edited, or null/undefined to add a new one. */
  editing?: Entry | null;
  /** Prefix for input ids, so two forms on one page never share an id. */
  idPrefix: string;
  /** Called after a successful save (the toast has already been shown). */
  onSaved: () => void;
  onCancel: () => void;
  /** Lets a wrapping overlay know a save is in flight, so it can refuse to close. */
  onSavingChange?: (saving: boolean) => void;
  /** 'quick' uses the Quick entry layout (date shortcuts, sticky footer). */
  variant?: 'dialog' | 'quick';
}

// The add/edit form for material, expense and payment entries, without any
// overlay or heading. Used by LedgerTable's dialog and by Quick entry.
export function LedgerEntryForm({ kind, siteId, currentUserId, editing, idPrefix, onSaved, onCancel, onSavingChange, variant = 'dialog' }: LedgerEntryFormProps) {
  const quick = variant === 'quick';
  const config = LEDGER_CONFIG[kind];
  const [today] = useState(localTodayIso);
  const [draft, setDraft] = useState<Draft>(() =>
    editing
      ? { date: editing.date, description: editing.description, quantity: editing.quantity, supplier: editing.supplier, note: editing.note, amount: String(editing.amount) }
      : { date: today, description: '', quantity: '', supplier: '', note: '', amount: '' }
  );
  const [formError, setFormError] = useState('');
  const [saving, setSavingState] = useState(false);

  const setSaving = (value: boolean) => {
    setSavingState(value);
    onSavingChange?.(value);
  };

  const set = (field: keyof Draft) => (ev: React.ChangeEvent<HTMLInputElement>) => {
    setDraft((d) => ({ ...d, [field]: ev.target.value }));
    setFormError('');
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const amount = Number(draft.amount);
    const description = draft.description.trim();
    const note = draft.note.trim() || null;
    if (!draft.date) {
      setFormError('Choose a date.');
      return;
    }
    if (draft.date > today) {
      setFormError('The date cannot be in the future.');
      return;
    }
    if (!draft.amount || Number.isNaN(amount) || amount <= 0) {
      setFormError('Enter an amount greater than 0.');
      return;
    }
    if (config.descRequired && !description) {
      setFormError(`Enter the ${config.descHead.toLowerCase()}.`);
      return;
    }
    setSaving(true);
    try {
      if (kind === 'material') {
        const fields = { purchase_date: draft.date, item: description, quantity: draft.quantity.trim() || null, supplier: draft.supplier.trim() || null, amount };
        if (editing) await siteAccountsService.updateMaterialPurchase(editing.id, fields);
        else await siteAccountsService.addMaterialPurchase({ site_id: siteId, ...fields, entered_by: currentUserId, notes: null });
      } else if (kind === 'expense') {
        const fields = { expense_date: draft.date, particular: description, amount, notes: note };
        if (editing) await siteAccountsService.updateSiteExpense(editing.id, fields);
        else await siteAccountsService.addSiteExpense({ site_id: siteId, ...fields, entered_by: currentUserId });
      } else {
        const fields = { payment_date: draft.date, particular: description || null, amount, notes: note };
        if (editing) await siteAccountsService.updateClientPayment(editing.id, fields);
        else await siteAccountsService.addClientPayment({ site_id: siteId, ...fields, entered_by: currentUserId });
      }
      toast.success(editing ? `${capitalise(config.noun)} updated.` : `${capitalise(config.noun)} added.`);
      setSaving(false);
      onSaved();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : `The ${config.noun} could not be saved.`);
      setSaving(false);
    }
  };

  const id = (name: string) => `${idPrefix}-${name}`;

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className={quick ? 'sa-qe-body' : undefined} style={quick ? undefined : { padding: '10px 22px 6px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {quick ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span id={`${id('date')}-label`} className="sa-label">Date</span>
              <QuickDateField
                id={id('date')}
                value={draft.date}
                today={today}
                disabled={saving}
                onChange={(date) => { setDraft((d) => ({ ...d, date })); setFormError(''); }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label htmlFor={id('amt')} className="sa-label">Amount (₹)</label>
              <input id={id('amt')} className="sa-inp" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0" value={draft.amount} onChange={set('amount')} />
            </div>
          </>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label htmlFor={id('date')} className="sa-label">Date</label>
              <DatePicker
                id={id('date')}
                className="w-full h-[38px] rounded-[8px] px-2.5 bg-[var(--sa-card)] border-[var(--sa-input)]"
                max={today}
                value={draft.date}
                onChange={(val) => setDraft((d) => ({ ...d, date: val }))}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label htmlFor={id('amt')} className="sa-label">Amount (₹)</label>
              <input id={id('amt')} className="sa-inp" type="number" min="0" step="0.01" inputMode="decimal" value={draft.amount} onChange={set('amount')} />
            </div>
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor={id('desc')} className="sa-label">
            {config.descHead}{!config.descRequired && <span className="sa-muted" style={{ fontWeight: 400 }}> (optional)</span>}
          </label>
          <input id={id('desc')} className="sa-inp" value={draft.description} placeholder={config.descHint} onChange={set('description')} />
        </div>
        {kind === 'material' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label htmlFor={id('qty')} className="sa-label">Quantity <span className="sa-muted" style={{ fontWeight: 400 }}>(optional)</span></label>
              <input id={id('qty')} className="sa-inp" value={draft.quantity} placeholder="e.g. 50 bags" onChange={set('quantity')} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label htmlFor={id('sup')} className="sa-label">Supplier <span className="sa-muted" style={{ fontWeight: 400 }}>(optional)</span></label>
              <input id={id('sup')} className="sa-inp" value={draft.supplier} placeholder="e.g. Sri Balaji Traders" onChange={set('supplier')} />
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label htmlFor={id('det')} className="sa-label">{config.detailHead} <span className="sa-muted" style={{ fontWeight: 400 }}>(optional)</span></label>
            <input id={id('det')} className="sa-inp" value={draft.note} placeholder={config.detailHint} onChange={set('note')} />
          </div>
        )}
        {formError && <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--sa-neg)' }}>{formError}</p>}
      </div>
      {quick ? (
        <div className="sa-qe-foot">
          <button type="button" className="sa-btn" disabled={saving} onClick={onCancel}>Cancel</button>
          <button type="submit" className="sa-btn pri" disabled={saving}>{saving ? <><Spinner />Saving…</> : 'Save entry'}</button>
        </div>
      ) : (
        <div style={{ padding: '16px 22px 20px', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="sa-btn" disabled={saving} onClick={onCancel}>Cancel</button>
          <button type="submit" className="sa-btn pri" disabled={saving}>{saving ? <><Spinner />Saving…</> : editing ? 'Save changes' : `Add ${config.noun}`}</button>
        </div>
      )}
    </form>
  );
}
