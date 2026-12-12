'use client';

import { hasManageAccess } from '@/lib/permissions';
import React, { useCallback, useEffect, useState } from 'react';
import { crmService } from '@/lib/crm-service';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { Profile } from '@/lib/types/crm';
import { ConstructionSite, LabourType, LedgerKind } from '@/lib/types/site-accounts';
import { localTodayIso } from '@/lib/site-accounts-format';
import { Spinner } from '@/components/ui/skeleton';
import { CloseIcon, SaOverlay } from './SaChrome';
import { Box, IndianRupee, LucideIcon, ReceiptText, Users } from 'lucide-react';
import { LedgerEntryForm } from './LedgerEntryForm';
import { AttendanceDayForm } from './AttendanceDaySheet';
import { SitePicker } from './SitePicker';
import { toast } from 'sonner';

type QuickKind = 'attendance' | LedgerKind;

interface QuickEntryDialogProps {
  /** Sites entries can be added to (Active ones the user can access). */
  sites: ConstructionSite[];
  currentUser: Profile;
  onClose: () => void;
  /** Called after anything was saved, so the page can refresh its totals. */
  onChanged: () => void;
}

// Add attendance, a material purchase, an expense or a payment to any site
// from the site list, without opening the site.
export function QuickEntryDialog({ sites: unsortedSites, currentUser, onClose, onChanged }: QuickEntryDialogProps) {
  // Same order as the site list's default sort (by name), and the first
  // site is picked as soon as the popup opens.
  const [sites] = useState(() => [...unsortedSites].sort((a, b) => a.name.localeCompare(b.name)));
  const canManage = hasManageAccess(currentUser.role);
  // RLS only lets admins and sales reps record client payments.
  const canAddPayments = currentUser.role !== 'site_supervisor';

  const [siteId, setSiteId] = useState(() => sites[0]?.id ?? '');
  const [kind, setKind] = useState<QuickKind>('attendance');
  const [saving, setSaving] = useState(false);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [labourTypes, setLabourTypes] = useState<LabourType[]>([]);
  const [labourFor, setLabourFor] = useState<string | null>(null);
  const [labourError, setLabourError] = useState<string | null>(null);

  const site = sites.find((s) => s.id === siteId) ?? null;

  useEffect(() => {
    let cancelled = false;
    crmService
      .getAllProfiles()
      .then((list) => { if (!cancelled) setProfiles(list); })
      .catch(() => { /* names fall back to "Another user" */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!siteId) return;
    let cancelled = false;
    siteAccountsService
      .getLabourTypes(siteId)
      .then((list) => {
        if (cancelled) return;
        setLabourTypes(list.filter((lt) => lt.is_active));
        setLabourFor(siteId);
        setLabourError(null);
      })
      .catch(() => {
        if (cancelled) return;
        setLabourFor(siteId);
        setLabourError('Labour types for this site could not be loaded. Close and try again.');
      });
    return () => { cancelled = true; };
  }, [siteId]);

  const nameFor = useCallback(
    (userId?: string | null) => {
      if (!userId) return 'Unknown';
      if (userId === currentUser.id) return 'You';
      const p = profiles.find((x) => x.id === userId);
      return p ? p.full_name || p.email : 'Another user';
    },
    [profiles, currentUser.id]
  );

  const kindOptions: { value: QuickKind; label: string; Icon: LucideIcon }[] = [
    { value: 'attendance', label: 'Attendance', Icon: Users },
    { value: 'material', label: 'Material', Icon: Box },
    { value: 'expense', label: 'Expense', Icon: ReceiptText },
    ...(canAddPayments ? [{ value: 'payment' as const, label: 'Payment', Icon: IndianRupee }] : []),
  ];

  // Admins can add a labour type from here; it joins the list straight away.
  const addLabourType = async (name: string, dailyRate: number) => {
    if (!siteId) return;
    const created = await siteAccountsService.createLabourType(siteId, name, dailyRate);
    setLabourTypes((prev) => [...prev, created]);
  };

  // Admins can delete a labour type here too, but only one with no
  // attendance on any day (the database refuses otherwise), so no history
  // is lost. A used type should be switched to Not in use under Settings.
  const deleteLabourType = async (labourType: LabourType) => {
    try {
      const days = await siteAccountsService.countLabourTypeAttendance(labourType.id);
      if (days > 0) {
        toast.error(`${labourType.name} is used on ${days} ${days === 1 ? 'day' : 'days'} of attendance, so it can't be deleted. Switch it to Not in use under the site's Settings instead.`);
        return;
      }
      if (!confirm(`Delete the labour type "${labourType.name}"? This cannot be undone.`)) return;
      await siteAccountsService.deleteLabourType(labourType.id);
      setLabourTypes((prev) => prev.filter((lt) => lt.id !== labourType.id));
      toast.success(`${labourType.name} deleted.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'The labour type could not be deleted.');
    }
  };

  const close = () => { if (!saving) onClose(); };
  const savedAndClose = () => { onChanged(); onClose(); };
  // A partly failed attendance save keeps the popup open so its error stays
  // visible, but the totals still refresh for the lines that did save.
  const attendanceSaved = (_date: string, complete: boolean) => (complete ? savedAndClose() : onChanged());
  const labourLoading = !!siteId && labourFor !== siteId;

  let body: React.ReactNode;
  if (!site) {
    body = <p className="sa-muted" style={{ margin: 0, padding: '6px 24px 24px', fontSize: 13 }}>Choose a site to add an entry.</p>;
  } else if (kind === 'attendance') {
    if (labourLoading) {
      body = (
        <div role="status" className="sa-muted" style={{ padding: '6px 24px 24px', display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
          <Spinner />Loading labour types…
        </div>
      );
    } else if (labourError) {
      body = <p role="alert" style={{ margin: 0, padding: '6px 24px 24px', fontSize: 13, color: 'var(--sa-neg)' }}>{labourError}</p>;
    } else if (labourTypes.length === 0 && !canManage) {
      body = (
        <p className="sa-note" style={{ margin: '6px 24px 24px' }}>
          No labour types are in use on this site. An admin or sales rep can add or switch them on under the site&apos;s Settings.
        </p>
      );
    } else {
      body = (
        <AttendanceDayForm
          key={site.id}
          idPrefix="qe-att"
          siteId={site.id}
          siteName={site.name}
          workDate={localTodayIso()}
          allowDateChange
          labourTypes={labourTypes}
          currentUserId={currentUser.id}
          canManage={canManage}
          nameFor={nameFor}
          onClose={onClose}
          onSaved={attendanceSaved}
          onSavingChange={setSaving}
          variant="quick"
          onAddLabourType={addLabourType}
          onDeleteLabourType={deleteLabourType}
        />
      );
    }
  } else {
    body = (
      <LedgerEntryForm
        key={`${site.id}|${kind}`}
        kind={kind}
        siteId={site.id}
        currentUserId={currentUser.id}
        idPrefix="qe"
        onSaved={savedAndClose}
        onCancel={onClose}
        onSavingChange={setSaving}
        variant="quick"
      />
    );
  }

  return (
    <SaOverlay variant="center" size="wide" labelledBy="quick-entry-title" onClose={close}>
      <div style={{ padding: '22px 24px 4px', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h2 id="quick-entry-title" style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Quick entry</h2>
          <p className="sa-muted" style={{ margin: '4px 0 0', fontSize: 14 }}>Log today&apos;s site activity in seconds without leaving the page.</p>
        </div>
        <button type="button" className="sa-ibtn" aria-label="Close" onClick={close}><CloseIcon /></button>
      </div>
      <div style={{ padding: '14px 24px 4px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="qe-site" className="sa-label">Construction site</label>
          <SitePicker id="qe-site" sites={sites} value={siteId} onChange={setSiteId} disabled={saving} />
        </div>
        <div role="group" aria-label="Entry type" className="sa-qe-tabs" style={{ gridTemplateColumns: `repeat(${kindOptions.length}, 1fr)` }}>
          {kindOptions.map(({ value, label, Icon }) => (
            <button key={value} type="button" className="sa-qe-tab" aria-pressed={kind === value} disabled={saving} onClick={() => setKind(value)}>
              <Icon aria-hidden="true" size={16} />{label}
            </button>
          ))}
        </div>
      </div>
      {body}
    </SaOverlay>
  );
}
