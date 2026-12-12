'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Box, IndianRupee, LucideIcon, ReceiptText, Users } from 'lucide-react';
import { siteAccountsService } from '@/lib/site-accounts-service';
import { ClientPayment, LabourAttendance, LabourType, MaterialPurchase, SiteExpense } from '@/lib/types/site-accounts';
import { addDaysIso, formatInr, formatWeekdayDate, localTodayIso } from '@/lib/site-accounts-format';
import { SegmentedControl, SegmentOption } from './SegmentedControl';
import { AlertCard, SaLoading, SaTableSkeleton } from './SaChrome';

const DAYS = 7;

type ActivityKind = 'labour' | 'material' | 'expense' | 'payment';
type Filter = 'all' | ActivityKind;

interface Activity {
  key: string;
  kind: ActivityKind;
  date: string;
  title: string;
  detail: string;
  amount: number;
  /** Newer entries first within a day (created_at; labour sorts first). */
  sortKey: string;
}

interface OverviewData {
  attendance: LabourAttendance[];
  material: MaterialPurchase[];
  expenses: SiteExpense[];
  payments: ClientPayment[];
  labourTypes: LabourType[];
}

const KIND_META: Record<ActivityKind, { Icon: LucideIcon; label: string }> = {
  labour: { Icon: Users, label: 'Labour' },
  material: { Icon: Box, label: 'Material' },
  expense: { Icon: ReceiptText, label: 'Expenses' },
  payment: { Icon: IndianRupee, label: 'Payments' },
};

const sum = (values: number[]) => values.reduce((acc, v) => acc + v, 0);

// Worker counts can be halves (NUMERIC(4,1)); show "1.5", not "1.50".
function formatCount(n: number): string {
  return String(Math.round(n * 10) / 10);
}

function workersText(n: number): string {
  return `${formatCount(n)} ${n === 1 ? 'worker' : 'workers'}`;
}

interface SiteOverviewProps {
  siteId: string;
  /** False for site supervisors: payments are hidden (and blocked by RLS). */
  showMoney: boolean;
}

// Today's figures at a glance, then everything recorded in the last 7 days,
// grouped by day.
export function SiteOverview({ siteId, showMoney }: SiteOverviewProps) {
  const [today] = useState(localTodayIso);
  const from = addDaysIso(today, -(DAYS - 1));
  const yesterday = addDaysIso(today, -1);

  const [data, setData] = useState<OverviewData | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');

  const loadKey = `${siteId}|${from}|${showMoney}|${reloadTick}`;

  useEffect(() => {
    let cancelled = false;
    const range = { from, to: today };
    Promise.all([
      siteAccountsService.getAttendanceBetween(siteId, from, today),
      siteAccountsService.getMaterialPurchases(siteId, range),
      siteAccountsService.getSiteExpenses(siteId, range),
      showMoney ? siteAccountsService.getClientPayments(siteId, range) : Promise.resolve([] as ClientPayment[]),
      siteAccountsService.getLabourTypes(siteId),
    ])
      .then(([attendance, material, expenses, payments, labourTypes]) => {
        if (cancelled) return;
        setData({ attendance, material, expenses, payments, labourTypes });
        setLoadedKey(loadKey);
        setLoadError(null);
      })
      .catch(() => {
        if (!cancelled) setLoadError('The connection to the database dropped. Your entries are safe. Try again, or check your internet connection.');
      });
    return () => { cancelled = true; };
  }, [siteId, from, today, showMoney, loadKey]);

  const loading = loadedKey !== loadKey;

  const pulse = useMemo(() => {
    if (!data) return null;
    const todayLabour = data.attendance.filter((a) => a.work_date === today);
    return {
      workers: sum(todayLabour.map((a) => Number(a.worker_count))),
      labour: sum(todayLabour.map((a) => Number(a.amount))),
      material: sum(data.material.filter((m) => m.purchase_date === today).map((m) => Number(m.amount))),
      expenses: sum(data.expenses.filter((e) => e.expense_date === today).map((e) => Number(e.amount))),
    };
  }, [data, today]);

  const activities = useMemo<Activity[]>(() => {
    if (!data) return [];
    const typeName = new Map(data.labourTypes.map((lt) => [lt.id, lt.name]));
    const items: Activity[] = [];

    // Attendance: one line per day, listing each labour type's count.
    const byDay = new Map<string, LabourAttendance[]>();
    for (const row of data.attendance) {
      if (Number(row.worker_count) <= 0) continue;
      byDay.set(row.work_date, [...(byDay.get(row.work_date) ?? []), row]);
    }
    for (const [date, rows] of byDay) {
      const workers = sum(rows.map((r) => Number(r.worker_count)));
      items.push({
        key: `labour-${date}`,
        kind: 'labour',
        date,
        title: `Labour attendance (${workersText(workers)})`,
        detail: rows.map((r) => `${typeName.get(r.labour_type_id) ?? 'Labour'}: ${formatCount(Number(r.worker_count))}`).join(', '),
        amount: sum(rows.map((r) => Number(r.amount))),
        sortKey: '~',
      });
    }
    for (const m of data.material) {
      items.push({
        key: `material-${m.id}`, kind: 'material', date: m.purchase_date, title: m.item,
        detail: [m.quantity, m.supplier].filter(Boolean).join(', '), amount: Number(m.amount), sortKey: m.created_at,
      });
    }
    for (const e of data.expenses) {
      items.push({
        key: `expense-${e.id}`, kind: 'expense', date: e.expense_date, title: e.particular,
        detail: e.notes ?? '', amount: Number(e.amount), sortKey: e.created_at,
      });
    }
    for (const p of data.payments) {
      items.push({
        key: `payment-${p.id}`, kind: 'payment', date: p.payment_date, title: p.particular || 'Payment received',
        detail: p.notes ?? '', amount: Number(p.amount), sortKey: p.created_at,
      });
    }
    return items;
  }, [data]);

  const visible = filter === 'all' ? activities : activities.filter((a) => a.kind === filter);

  const days = useMemo(() => {
    const groups = new Map<string, Activity[]>();
    for (const item of visible) groups.set(item.date, [...(groups.get(item.date) ?? []), item]);
    return [...groups.entries()]
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([date, items]) => ({
        date,
        items: items.sort((a, b) => (a.sortKey < b.sortKey ? 1 : -1)),
        cost: sum(items.filter((i) => i.kind !== 'payment').map((i) => i.amount)),
      }));
  }, [visible]);

  const spent = sum(visible.filter((i) => i.kind !== 'payment').map((i) => i.amount));
  const received = sum(visible.filter((i) => i.kind === 'payment').map((i) => i.amount));

  const filterOptions: SegmentOption<Filter>[] = [
    { value: 'all', label: 'All' },
    { value: 'labour', label: 'Labour' },
    { value: 'material', label: 'Material' },
    { value: 'expense', label: 'Expenses' },
    ...(showMoney ? [{ value: 'payment' as const, label: 'Payments' }] : []),
  ];

  const dayLabel = (date: string) => (date === today ? 'Today' : date === yesterday ? 'Yesterday' : formatWeekdayDate(date));
  const emptyText = filter === 'all'
    ? `Nothing recorded in the last ${DAYS} days.`
    : `No ${KIND_META[filter].label.toLowerCase()} in the last ${DAYS} days.`;

  if (loadError) {
    return (
      <div style={{ padding: '18px 22px 22px' }}>
        <AlertCard title="The overview didn't load" text={loadError} onRetry={() => setReloadTick((t) => t + 1)} />
      </div>
    );
  }

  return (
    <div style={{ padding: '18px 22px 22px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <section className="sa-ov-card" aria-labelledby="ov-pulse-title">
        <div className="sa-ov-head">
          <h2 id="ov-pulse-title" className="sa-ov-title">Today&apos;s pulse</h2>
        </div>
        <div className="sa-ov-pulse">
          <div className="sa-ov-tile">
            <div className="sa-muted" style={{ fontSize: 13 }}>Today&apos;s labour</div>
            <div className="sa-ov-tile-val">{pulse ? `${workersText(pulse.workers)} • ${formatInr(pulse.labour)}` : '—'}</div>
          </div>
          <div className="sa-ov-tile">
            <div className="sa-muted" style={{ fontSize: 13 }}>Today&apos;s material</div>
            <div className="sa-ov-tile-val">{pulse ? formatInr(pulse.material) : '—'}</div>
          </div>
          <div className="sa-ov-tile">
            <div className="sa-muted" style={{ fontSize: 13 }}>Today&apos;s expenses</div>
            <div className="sa-ov-tile-val">{pulse ? formatInr(pulse.expenses) : '—'}</div>
          </div>
        </div>
      </section>

      <section className="sa-ov-card" aria-labelledby="ov-activity-title">
        <div className="sa-ov-head">
          <div>
            <h2 id="ov-activity-title" className="sa-ov-title">Recent site activity</h2>
            <p className="sa-muted" style={{ margin: '2px 0 0', fontSize: 13 }}>Last {DAYS} days</p>
          </div>
          <SegmentedControl options={filterOptions} value={filter} onChange={setFilter} ariaLabel="Show activity" />
        </div>

        {!data ? (
          <SaLoading label="Loading recent activity">
            <SaTableSkeleton columns={[0.4, 3, 1]} rows={5} card={false} />
          </SaLoading>
        ) : days.length === 0 ? (
          <div className="sa-muted" style={{ padding: '22px 0 6px', textAlign: 'center', fontSize: 13 }}>{emptyText}</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }} aria-busy={loading}>
            {days.map(({ date, items, cost }) => (
              <div key={date} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="sa-ov-day">
                  <span>{dayLabel(date)}</span>
                  {cost > 0 && <span>{formatInr(cost)} spent</span>}
                </div>
                <ul className="sa-ov-list">
                  {items.map((item) => {
                    const { Icon } = KIND_META[item.kind];
                    const income = item.kind === 'payment';
                    return (
                      <li key={item.key} className="sa-ov-row">
                        <span className={`sa-ov-icon ${item.kind}`}><Icon aria-hidden="true" size={16} /></span>
                        <span style={{ minWidth: 0, flex: '1 1 auto' }}>
                          <span className="sa-ov-row-title">{item.title}</span>
                          {item.detail && <span className="sa-ov-row-detail">{item.detail}</span>}
                        </span>
                        <span className={income ? 'sa-ov-amt sa-pos' : 'sa-ov-amt'}>
                          {income ? '+' : ''}{formatInr(item.amount)}
                          <span className="sa-sr"> {KIND_META[item.kind].label.toLowerCase()}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            <div className="sa-ov-foot">
              <span className="sa-muted">Last {DAYS} days</span>
              <span>
                <strong>{formatInr(spent)}</strong> spent
                {showMoney && received > 0 && <> · <strong className="sa-pos">{formatInr(received)}</strong> received</>}
              </span>
            </div>
          </div>
        )}
      </section>

    </div>
  );
}
