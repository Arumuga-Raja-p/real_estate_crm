'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ConstructionSite, SiteTotals } from '@/lib/types/site-accounts';
import { formatDayMonth, formatInrCompact } from '@/lib/site-accounts-format';
import { MoneyBar, MoneyLegend } from './MoneyBar';
import { SiteStatusChip } from './SiteStatusChip';

export interface SiteWithTotals {
  site: ConstructionSite;
  totals: SiteTotals;
}

type SortKey = 'name' | 'spent' | 'net' | 'last';

interface SiteListTableProps {
  rows: SiteWithTotals[];
  /** False for site supervisors: hides received, net and the received marker. */
  showMoney: boolean;
  /** Shown under the header row when no rows match. */
  empty?: React.ReactNode;
  /** Admins only: adds an edit button to each row. */
  onEdit?: (row: SiteWithTotals) => void;
}

export function spentOf(t: SiteTotals): number {
  return t.totalLabour + t.totalMaterial + t.totalExpenses;
}

export function SiteListTable({ rows, showMoney, empty, onEdit }: SiteListTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<1 | -1>(1);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      let diff = 0;
      if (sortKey === 'name') diff = a.site.name.localeCompare(b.site.name);
      else if (sortKey === 'spent') diff = spentOf(a.totals) - spentOf(b.totals);
      else if (sortKey === 'net') diff = a.totals.profitLoss - b.totals.profitLoss;
      else diff = (a.totals.lastEntryDate ?? '').localeCompare(b.totals.lastEntryDate ?? '');
      return diff * sortDir;
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  // One scale for every row so bar lengths compare across sites.
  const scale = useMemo(
    () => Math.max(1, ...rows.map(({ totals }) => (showMoney ? Math.max(spentOf(totals), totals.totalReceived) : spentOf(totals)))),
    [rows, showMoney]
  );

  const sortBy = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortKey(key);
      setSortDir(key === 'name' ? 1 : -1);
    }
  };

  const sortHeader = (label: string, k: SortKey, width: string, num = false) => {
    const active = sortKey === k;
    return (
      <th key={k} scope="col" className={num ? 'sa-num' : undefined} style={{ width }} aria-sort={active ? (sortDir === 1 ? 'ascending' : 'descending') : 'none'}>
        <button type="button" className="sa-lnk th" onClick={() => sortBy(k)}>
          {label} <span aria-hidden="true">{active ? (sortDir === 1 ? '↑' : '↓') : ''}</span>
        </button>
      </th>
    );
  };

  return (
    <div className="sa-card" style={{ overflow: 'hidden' }}>
      <MoneyLegend showReceived={showMoney} />
      <div style={{ overflowX: 'auto' }}>
        <table className="sa-t" style={{ minWidth: 900 }}>
          <thead>
            <tr>
              {sortHeader('Site', 'name', '26%')}
              <th scope="col" style={{ width: '9%' }}>Status</th>
              <th scope="col" style={{ width: '22%' }}>{showMoney ? 'Spending vs received' : 'Spending'}</th>
              {sortHeader('Spent', 'spent', '11%', true)}
              {showMoney && <th scope="col" className="sa-num" style={{ width: '11%' }}>Received</th>}
              {showMoney && sortHeader('Net', 'net', '11%', true)}
              {sortHeader('Last entry', 'last', '10%', true)}
              {onEdit && <th scope="col" style={{ width: 48 }}><span className="sa-sr">Actions</span></th>}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => {
              const { site, totals } = row;
              return (
              <tr key={site.id}>
                <th scope="row" style={{ textAlign: 'left' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <Link href={`/accounts/${site.id}`} className="sa-lnk">{site.name}</Link>
                    <span className="sa-muted" style={{ fontSize: 12 }}>
                      {[site.location, site.client_name && `for ${site.client_name}`].filter(Boolean).join(', ') || 'No location set'}
                    </span>
                  </div>
                </th>
                <td><SiteStatusChip status={site.status} /></td>
                <td>
                  <MoneyBar
                    labour={totals.totalLabour}
                    material={totals.totalMaterial}
                    expenses={totals.totalExpenses}
                    received={showMoney ? totals.totalReceived : undefined}
                    scale={scale}
                  />
                </td>
                <td className="sa-num">{formatInrCompact(spentOf(totals))}</td>
                {showMoney && <td className="sa-num">{formatInrCompact(totals.totalReceived)}</td>}
                {showMoney && (
                  <td className={`sa-num ${totals.profitLoss >= 0 ? 'sa-pos' : 'sa-neg'}`} style={{ fontWeight: 600 }}>
                    {formatInrCompact(totals.profitLoss)}
                  </td>
                )}
                <td className="sa-num sa-ink2">{totals.lastEntryDate ? formatDayMonth(totals.lastEntryDate) : 'None yet'}</td>
                {onEdit && (
                  <td style={{ padding: '0 8px', textAlign: 'right' }}>
                    <button type="button" className="sa-ibtn" aria-label={`Edit ${site.name}`} title="Edit site" onClick={() => onEdit(row)}>
                      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>
                    </button>
                  </td>
                )}
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && empty}
    </div>
  );
}
