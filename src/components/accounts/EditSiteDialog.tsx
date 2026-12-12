'use client';

import { Spinner } from '@/components/ui/skeleton';
import React, { useState } from 'react';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { ConstructionSite, SiteStatus, SiteTotals } from '@/lib/types/site-accounts';
import { SegmentedControl } from './SegmentedControl';
import { SITE_STATUS_LABELS } from './SiteStatusChip';
import { CloseIcon, SaOverlay } from './SaChrome';
import { toast } from 'sonner';

const STATUS_OPTIONS: { value: SiteStatus; label: string }[] = (['Active', 'On Hold', 'Completed'] as SiteStatus[]).map((s) => ({
  value: s,
  label: SITE_STATUS_LABELS[s],
}));

interface EditSiteDialogProps {
  site: ConstructionSite;
  totals: SiteTotals;
  onClose: () => void;
  onSaved: (site: ConstructionSite) => void;
  onDeleted: (siteId: string) => void;
}

function hasEntries(t: SiteTotals): boolean {
  return !!t.lastEntryDate || t.totalLabour + t.totalMaterial + t.totalExpenses + t.totalReceived > 0;
}

export function EditSiteDialog({ site, totals, onClose, onSaved, onDeleted }: EditSiteDialogProps) {
  const [name, setName] = useState(site.name);
  const [location, setLocation] = useState(site.location ?? '');
  const [clientName, setClientName] = useState(site.client_name ?? '');
  const [status, setStatus] = useState<SiteStatus>(site.status);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = hasEntries(totals);

  const close = () => { if (!busy) onClose(); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter the site name.');
      return;
    }
    setBusy(true);
    try {
      const updated = await siteAccountsService.updateSite(site.id, {
        name: name.trim(),
        location: location.trim() || null,
        client_name: clientName.trim() || null,
        status,
      });
      toast.success('Site updated.');
      onSaved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The site could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Delete "${site.name}"? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await siteAccountsService.deleteSite(site.id);
      toast.success('Site deleted.');
      onDeleted(site.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The site could not be deleted.');
      setBusy(false);
    }
  };

  const field = (id: string, label: string, value: string, set: (v: string) => void, placeholder: string, optional = false) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label htmlFor={id} className="sa-label">
        {label}{optional && <span className="sa-muted" style={{ fontWeight: 400 }}> (optional)</span>}
      </label>
      <input id={id} className="sa-inp" value={value} placeholder={placeholder} onChange={(e) => { set(e.target.value); setError(''); }} />
    </div>
  );

  return (
    <SaOverlay variant="center" labelledBy="edit-site-title" onClose={close}>
      <form onSubmit={handleSubmit} noValidate>
        <div style={{ padding: '20px 22px 6px', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <h2 id="edit-site-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Edit site</h2>
          <button type="button" className="sa-ibtn" aria-label="Close" onClick={close}><CloseIcon /></button>
        </div>
        <div style={{ padding: '10px 22px 6px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {field('site-name', 'Site name', name, setName, 'e.g. Greenfield Residency')}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {field('site-location', 'Location', location, setLocation, 'e.g. Coimbatore', true)}
            {field('site-client', 'Client name', clientName, setClientName, 'e.g. Rajesh Kumar', true)}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="sa-label">Status</span>
            <SegmentedControl options={STATUS_OPTIONS} value={status} onChange={setStatus} ariaLabel="Site status" disabled={busy} />
          </div>
          {locked && (
            <p className="sa-muted" style={{ margin: 0, fontSize: 12 }}>
              Sites with entries can&apos;t be deleted. Mark it Completed instead.
            </p>
          )}
          {error && <p role="alert" style={{ margin: 0, fontSize: 13, color: 'var(--sa-neg)' }}>{error}</p>}
        </div>
        <div style={{ padding: '16px 22px 20px', display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="sa-btn danger" disabled={busy || locked} onClick={handleDelete}>Delete site</button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="sa-btn" disabled={busy} onClick={close}>Cancel</button>
            <button type="submit" className="sa-btn pri" disabled={busy}>{busy ? <><Spinner />Saving…</> : 'Save changes'}</button>
          </div>
        </div>
      </form>
    </SaOverlay>
  );
}
