import React from 'react';
import { SiteTotals } from '@/lib/types/site-accounts';
import { formatInr } from '@/lib/site-accounts-format';
import { MoneyBar, Swatch } from './MoneyBar';

interface SiteMoneySummaryProps {
  totals: SiteTotals | null;
  /** False for site supervisors: no received or net figures. */
  showMoney: boolean;
  error?: string | null;
}

function Figure({ label, value, swatch, marker, tone }: { label: string; value: string; swatch?: string; marker?: boolean; tone?: string }) {
  return (
    <div>
      <div className="sa-muted" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
        {swatch && <Swatch color={swatch} />}
        {marker && <span style={{ width: 3, height: 12, background: 'var(--sa-green)', display: 'inline-block' }} />}
        {label}
      </div>
      <div className={tone} style={{ fontSize: 17, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
    </div>
  );
}

export function SiteMoneySummary({ totals, showMoney, error }: SiteMoneySummaryProps) {
  const spent = totals ? totals.totalLabour + totals.totalMaterial + totals.totalExpenses : 0;
  return (
    <section aria-labelledby="money-heading" className="sa-panel" style={{ gap: 16 }}>
      <h2 id="money-heading" className="sa-h2">Where the money went</h2>
      {error ? (
        <p className="sa-note">{error}</p>
      ) : !totals ? (
        <>
          <div className="sa-sk" style={{ height: 28 }} />
          <div className="sa-sk" style={{ width: '70%' }} />
          <div className="sa-sk" style={{ width: '50%' }} />
        </>
      ) : (
        <>
          <MoneyBar
            size="lg"
            labour={totals.totalLabour}
            material={totals.totalMaterial}
            expenses={totals.totalExpenses}
            received={showMoney ? totals.totalReceived : undefined}
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '14px 20px' }}>
            <Figure label="Labour" value={formatInr(totals.totalLabour)} swatch="var(--sa-labour)" />
            <Figure label="Material" value={formatInr(totals.totalMaterial)} swatch="var(--sa-material)" />
            <Figure label="Expenses" value={formatInr(totals.totalExpenses)} swatch="var(--sa-expenses)" />
            <Figure label="Spent in total" value={formatInr(spent)} />
            {showMoney && <Figure label="Received" value={formatInr(totals.totalReceived)} marker />}
            {showMoney && <Figure label="Net position" value={formatInr(totals.profitLoss)} tone={totals.profitLoss >= 0 ? 'sa-pos' : 'sa-neg'} />}
          </div>
        </>
      )}
    </section>
  );
}
