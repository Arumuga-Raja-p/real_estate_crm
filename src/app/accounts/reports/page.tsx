'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { crmService } from '@/lib/crm-service';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { Profile } from '@/lib/types/crm';
import { ConstructionSite, SiteTotals } from '@/lib/types/site-accounts';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { SegmentedControl } from '@/components/accounts/SegmentedControl';
import { SiteStatusChip } from '@/components/accounts/SiteStatusChip';
import { AlertCard, DownloadIcon, SaPageHead, SaReportSkeleton } from '@/components/accounts/SaChrome';
import { ReportPeriod, reportRange } from '@/lib/site-accounts-period';
import { formatInrCompact, localTodayIso } from '@/lib/site-accounts-format';
import { downloadCsv, toCsv } from '@/lib/csv';

interface SiteWithTotals {
  site: ConstructionSite;
  totals: SiteTotals;
}

const EMPTY_TOTALS: SiteTotals = { totalLabour: 0, totalMaterial: 0, totalExpenses: 0, totalReceived: 0, profitLoss: 0 };
const PERIOD_OPTIONS: { value: ReportPeriod; label: string }[] = [
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'Last 3 months' },
  { value: 'all', label: 'All time' },
];

function spentOf(t: SiteTotals): number {
  return t.totalLabour + t.totalMaterial + t.totalExpenses;
}

function margin(t: SiteTotals): string {
  return t.totalReceived ? `${Math.round((t.profitLoss / t.totalReceived) * 100)}%` : '—';
}

function describeError(err: unknown): string {
  const code = (err as { code?: string })?.code;
  if (code === 'PGRST202') return 'Date ranges need migration 014. Run it in the Supabase SQL editor, or choose All time.';
  if (code === 'PGRST205') return 'Site totals need migrations 013 and 014. Run them in the Supabase SQL editor, then try again.';
  return 'The connection to the database dropped. Your entries are safe. Try again, or check your internet connection.';
}

export default function OverallReportsPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [sitesWithTotals, setSitesWithTotals] = useState<SiteWithTotals[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [period, setPeriod] = useState<ReportPeriod>('all');
  const [today] = useState(localTodayIso);
  const periodRef = useRef<ReportPeriod>('all');
  const currentUserRef = useRef<Profile | null>(null);

  // Fetches the cross-site totals for an admin user. Shared by the initial
  // load and the crm-user-changed handler, so re-fetching only happens when
  // the resolved user actually changed.
  const loadTotalsForUser = useCallback(async (user: Profile, forPeriod: ReportPeriod = periodRef.current) => {
    if (user.role !== 'admin') {
      setSitesWithTotals([]);
      return;
    }
    const range = reportRange(forPeriod, localTodayIso());
    const [sites, totalsBySite] = await Promise.all([
      siteAccountsService.getSites(),
      range ? siteAccountsService.getSiteTotalsBetween(range.from, range.to) : siteAccountsService.getAllSiteTotals(),
    ]);
    setSitesWithTotals(sites.map((site) => ({ site, totals: totalsBySite[site.id] ?? EMPTY_TOTALS })));
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const user = (await crmService.refreshCurrentUser()) || crmService.getCurrentUser();
      setCurrentUser(user);
      await loadTotalsForUser(user);
      setLoadError(null);
    } catch (err) {
      setLoadError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [loadTotalsForUser]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  useEffect(() => {
    loadReport();

    // Only re-read the already-current user here (no refreshCurrentUser call)
    // — refreshCurrentUser is what dispatches this very event, so calling it
    // again from this handler would loop forever. Re-fetch totals only if the
    // user actually changed (id or role).
    const handleUserChange = () => {
      const user = crmService.getCurrentUser();
      const prev = currentUserRef.current;
      setCurrentUser(user);
      if (user && (!prev || prev.id !== user.id || prev.role !== user.role)) {
        loadTotalsForUser(user).catch((err) => setLoadError(describeError(err)));
      }
    };
    window.addEventListener('crm-user-changed', handleUserChange);
    return () => window.removeEventListener('crm-user-changed', handleUserChange);
  }, [loadReport, loadTotalsForUser]);

  const changePeriod = async (next: ReportPeriod) => {
    setPeriod(next);
    periodRef.current = next;
    if (!currentUser) return;
    try {
      await loadTotalsForUser(currentUser, next);
      setLoadError(null);
    } catch (err) {
      setLoadError(describeError(err));
    }
  };

  const isAdmin = currentUser?.role === 'admin';

  if (!loading && !isAdmin) {
    return (
      <DashboardShell>
        <div className="sa">
          <SaPageHead crumb="Overall report" title="Overall report" />
          <div className="sa-card sa-muted" style={{ padding: 28, fontSize: 14 }}>This cross-site financial report is only available to admins.</div>
        </div>
      </DashboardShell>
    );
  }

  const range = reportRange(period, today);
  const periodLower = PERIOD_OPTIONS.find((o) => o.value === period)!.label.toLowerCase();
  const rows = sitesWithTotals;
  const total = rows.reduce<SiteTotals>(
    (acc, { totals: t }) => ({
      totalLabour: acc.totalLabour + t.totalLabour,
      totalMaterial: acc.totalMaterial + t.totalMaterial,
      totalExpenses: acc.totalExpenses + t.totalExpenses,
      totalReceived: acc.totalReceived + t.totalReceived,
      profitLoss: acc.profitLoss + t.profitLoss,
    }),
    EMPTY_TOTALS
  );
  const maxNet = Math.max(1, ...rows.map(({ totals }) => Math.abs(totals.profitLoss)));
  const byNet = [...rows].sort((a, b) => b.totals.profitLoss - a.totals.profitLoss);
  const tone = (v: number) => (v >= 0 ? 'sa-pos' : 'sa-neg');

  const handleExport = () => {
    const headers = ['Site', 'Status', 'Labour (INR)', 'Material (INR)', 'Expenses (INR)', 'Spent (INR)', 'Received (INR)', 'Net (INR)', 'Margin'];
    const body = rows.map(({ site, totals: t }) => [site.name, site.status, t.totalLabour, t.totalMaterial, t.totalExpenses, spentOf(t), t.totalReceived, t.profitLoss, margin(t)]);
    body.push(['All sites', '', total.totalLabour, total.totalMaterial, total.totalExpenses, spentOf(total), total.totalReceived, total.profitLoss, margin(total)]);
    const suffix = range ? `${range.from}-to-${range.to}` : 'all-time';
    downloadCsv(`site-accounts-report-${suffix}.csv`, toCsv(headers, body));
    toast.success(`Exported ${rows.length} ${rows.length === 1 ? 'site' : 'sites'} and a totals row.`);
  };

  return (
    <DashboardShell>
      <div className="sa">
        <SaPageHead
          crumb="Overall report"
          title="Overall report"
          subtitle="Every site's costs against payments received. Admins only."
          actions={
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <SegmentedControl options={PERIOD_OPTIONS} value={period} onChange={changePeriod} ariaLabel="Report period" />
              <button type="button" className="sa-btn" disabled={loading || rows.length === 0 || !!loadError} onClick={handleExport}><DownloadIcon />Export CSV</button>
            </div>
          }
        />

        {loadError ? (
          <AlertCard title="The report didn't load" text={loadError} onRetry={() => changePeriod(period)} />
        ) : loading ? (
          <SaReportSkeleton />
        ) : rows.length === 0 ? (
          <div className="sa-card sa-muted" style={{ padding: 28, fontSize: 14 }}>No sites yet. Create a construction site to start tracking its accounts.</div>
        ) : (
          <>
            <section aria-labelledby="pb" className="sa-panel" style={{ gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
                <h2 id="pb" className="sa-h2">Net position by site</h2>
                <span className="sa-muted" style={{ fontSize: 13 }}>Received minus spent, {periodLower}</span>
              </div>
              {byNet.map(({ site, totals: t }) => {
                const w = (Math.abs(t.profitLoss) / maxNet) * 50;
                const positive = t.profitLoss >= 0;
                return (
                  <div key={site.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 220px) 1fr minmax(96px, auto)', gap: 14, alignItems: 'center' }}>
                    <Link href={`/accounts/${site.id}`} className="sa-lnk" style={{ fontSize: 13, fontWeight: 500 }}>{site.name}</Link>
                    <div role="img" aria-label={`${site.name}: net ${formatInrCompact(t.profitLoss)}`} style={{ position: 'relative', height: 18 }}>
                      <div aria-hidden="true" style={{ position: 'absolute', left: '50%', top: -4, bottom: -4, width: 1, background: '#B9C6BF' }} />
                      <div style={{ position: 'absolute', top: 2, height: 14, borderRadius: 3, left: positive ? '50%' : `${50 - w}%`, width: `${w}%`, background: positive ? '#2E9A62' : '#D9534A' }} />
                    </div>
                    <span className={`sa-num ${tone(t.profitLoss)}`} style={{ fontSize: 13, fontWeight: 600 }}>{formatInrCompact(t.profitLoss)}</span>
                  </div>
                );
              })}
            </section>

            <div className="sa-card" style={{ overflowX: 'auto' }}>
              <table className="sa-t" style={{ minWidth: 980 }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '22%' }}>Site</th>
                    <th scope="col" style={{ width: '9%' }}>Status</th>
                    <th scope="col" className="sa-num" style={{ width: '10%' }}>Labour</th>
                    <th scope="col" className="sa-num" style={{ width: '10%' }}>Material</th>
                    <th scope="col" className="sa-num" style={{ width: '9%' }}>Expenses</th>
                    <th scope="col" className="sa-num" style={{ width: '10%' }}>Spent</th>
                    <th scope="col" className="sa-num" style={{ width: '11%' }}>Received</th>
                    <th scope="col" className="sa-num" style={{ width: '11%' }}>Net</th>
                    <th scope="col" className="sa-num" style={{ width: '8%' }}>Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ site, totals: t }) => (
                    <tr key={site.id}>
                      <th scope="row" style={{ textAlign: 'left' }}>
                        <Link href={`/accounts/${site.id}`} className="sa-lnk" style={{ fontSize: 13 }}>{site.name}</Link>
                      </th>
                      <td><SiteStatusChip status={site.status} /></td>
                      <td className="sa-num">{formatInrCompact(t.totalLabour)}</td>
                      <td className="sa-num">{formatInrCompact(t.totalMaterial)}</td>
                      <td className="sa-num">{formatInrCompact(t.totalExpenses)}</td>
                      <td className="sa-num">{formatInrCompact(spentOf(t))}</td>
                      <td className="sa-num">{formatInrCompact(t.totalReceived)}</td>
                      <td className={`sa-num ${tone(t.profitLoss)}`} style={{ fontWeight: 600 }}>{formatInrCompact(t.profitLoss)}</td>
                      <td className={`sa-num ${tone(t.profitLoss)}`}>{margin(t)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>All sites</td>
                    <td />
                    <td className="sa-num">{formatInrCompact(total.totalLabour)}</td>
                    <td className="sa-num">{formatInrCompact(total.totalMaterial)}</td>
                    <td className="sa-num">{formatInrCompact(total.totalExpenses)}</td>
                    <td className="sa-num">{formatInrCompact(spentOf(total))}</td>
                    <td className="sa-num">{formatInrCompact(total.totalReceived)}</td>
                    <td className={`sa-num ${tone(total.profitLoss)}`}>{formatInrCompact(total.profitLoss)}</td>
                    <td className={`sa-num ${tone(total.profitLoss)}`}>{margin(total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
