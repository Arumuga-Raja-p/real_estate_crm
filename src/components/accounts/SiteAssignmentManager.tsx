'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { crmService } from '@/lib/crm-service';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { Profile } from '@/lib/types/crm';
import { SiteAssignment } from '@/lib/types/site-accounts';
import { toast } from 'sonner';

interface SiteAssignmentManagerProps {
  siteId: string;
  /** Called after someone is assigned or removed (the page header lists supervisors). */
  onChanged?: () => void;
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
}

export function SiteAssignmentManager({ siteId, onChanged }: SiteAssignmentManagerProps) {
  const [assignments, setAssignments] = useState<SiteAssignment[] | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selectedUserId, setSelectedUserId] = useState('');
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([siteAccountsService.getSiteAssignments(siteId), crmService.getAllProfiles()])
      .then(([assignmentList, profileList]) => {
        if (cancelled) return;
        setAssignments(assignmentList);
        setProfiles(profileList);
      })
      .catch(() => { if (!cancelled) toast.error('Assignments could not be loaded.'); });
    return () => { cancelled = true; };
  }, [siteId, tick]);

  const assignedIds = new Set((assignments ?? []).map((a) => a.user_id));
  const assigned = profiles.filter((p) => assignedIds.has(p.id));
  const available = profiles.filter((p) => p.role === 'site_supervisor' && !assignedIds.has(p.id));

  const handleAssign = async () => {
    if (!selectedUserId) {
      toast.info('Choose a supervisor first.');
      return;
    }
    const person = profiles.find((p) => p.id === selectedUserId);
    setBusy(true);
    try {
      await siteAccountsService.assignUserToSite(siteId, selectedUserId);
      toast.success(`${person?.full_name ?? 'Supervisor'} assigned to this site.`);
      setSelectedUserId('');
      onChanged?.();
      reload();
    } catch {
      toast.error('Failed to assign the supervisor.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (person: Profile) => {
    setBusy(true);
    try {
      await siteAccountsService.unassignUserFromSite(siteId, person.id);
      toast.success(`${person.full_name} removed from this site.`);
      onChanged?.();
      reload();
    } catch {
      toast.error('Failed to remove the supervisor.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="ap" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 id="ap" className="sa-h3">People assigned to this site</h3>
      <p className="sa-note">Supervisors only see the sites they&apos;re assigned to. They never see payments or profit.</p>
      <div className="sa-box">
        {assignments === null ? (
          <div style={{ padding: 14 }}><div className="sa-sk" style={{ width: '50%' }} /></div>
        ) : assigned.length === 0 ? (
          <div className="sa-muted" style={{ padding: 14, fontSize: 13, borderBottom: '1px solid var(--sa-line-2)' }}>
            Nobody is assigned. Only admins and sales reps can see this site.
          </div>
        ) : (
          assigned.map((p) => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 14px', borderBottom: '1px solid var(--sa-line-2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span aria-hidden="true" style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--sa-green-soft)', color: 'var(--sa-green-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 600 }}>
                  {initials(p.full_name || p.email)}
                </span>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{p.full_name || p.email}</div>
                  <div className="sa-muted" style={{ fontSize: 12 }}>{p.role === 'site_supervisor' ? 'Site supervisor' : p.role === 'admin' ? 'Admin' : 'Sales rep'}</div>
                </div>
              </div>
              <button type="button" className="sa-btn" disabled={busy} onClick={() => handleRemove(p)}>Remove</button>
            </div>
          ))
        )}
        <div style={{ display: 'flex', gap: 8, padding: '12px 14px', flexWrap: 'wrap' }}>
          <select className="sa-inp" style={{ flex: '1 1 180px', width: 'auto' }} aria-label="Supervisor to assign" value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)}>
            <option value="">{available.length ? 'Choose a supervisor' : 'No unassigned supervisors'}</option>
            {available.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
          </select>
          <button type="button" className="sa-btn" disabled={busy} onClick={handleAssign}>Assign</button>
        </div>
      </div>
    </section>
  );
}
