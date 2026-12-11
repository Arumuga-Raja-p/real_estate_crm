import React from 'react';
import { WeekSpend } from '@/lib/site-accounts-period';
import { addDaysIso, formatDayMonth, formatInr, formatInrCompact } from '@/lib/site-accounts-format';

interface WeeklySpendChartProps {
  weeks: WeekSpend[] | null;
  error?: string | null;
}

// Stacked weekly bars (labour at the bottom). Each bar carries its exact
// figures in a tooltip, and the chart has a text summary for screen readers.
export function WeeklySpendChart({ weeks, error }: WeeklySpendChartProps) {
  const totals = (weeks ?? []).map((w) => w.labour + w.material + w.expenses);
  const max = Math.max(1, ...totals);
  const peakIndex = totals.indexOf(Math.max(...totals, 0));
  const summary = weeks?.length
    ? `Spending per week for the last ${weeks.length} weeks. Highest: ${formatInr(totals[peakIndex] ?? 0)} in the week of ${formatDayMonth(weeks[peakIndex].weekStart)}. This week so far: ${formatInr(totals[totals.length - 1] ?? 0)}.`
    : '';

  return (
    <section aria-labelledby="weekly-heading" className="sa-panel" style={{ gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h2 id="weekly-heading" className="sa-h2">Spending per week</h2>
        <span className="sa-muted" style={{ fontSize: 12 }}>Last {weeks?.length ?? 12} weeks</span>
      </div>
      {error ? (
        <p className="sa-note">{error}</p>
      ) : !weeks ? (
        <div className="sa-sk" style={{ height: 150 }} />
      ) : totals.every((t) => t === 0) ? (
        <p className="sa-note" style={{ padding: '48px 0', textAlign: 'center' }}>No spending recorded in the last {weeks.length} weeks.</p>
      ) : (
        <>
          <div role="img" aria-label={summary} style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 150, borderBottom: '1px solid var(--sa-line)', paddingTop: 18 }}>
            {weeks.map((w, i) => {
              const total = totals[i];
              const title = `Week of ${formatDayMonth(w.weekStart)} to ${formatDayMonth(addDaysIso(w.weekStart, 6))}: labour ${formatInr(w.labour)}, material ${formatInr(w.material)}, expenses ${formatInr(w.expenses)}`;
              return (
                <div key={w.weekStart} title={title} style={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%', gap: 3, minWidth: 0 }}>
                  <div className="sa-muted" style={{ fontSize: 10, textAlign: 'center', whiteSpace: 'nowrap' }}>{total ? formatInrCompact(total) : ''}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', borderRadius: '4px 4px 0 0', overflow: 'hidden', height: `${(total / max) * 82}%` }}>
                    <div style={{ background: 'var(--sa-expenses)', flex: `${w.expenses} 1 0` }} />
                    <div style={{ background: 'var(--sa-material)', flex: `${w.material} 1 0` }} />
                    <div style={{ background: 'var(--sa-labour)', flex: `${w.labour} 1 0` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div aria-hidden="true" style={{ display: 'flex', gap: 6 }}>
            {weeks.map((w) => (
              <div key={w.weekStart} className="sa-muted" style={{ flex: '1 1 0', fontSize: 10, textAlign: 'center', minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap' }}>
                {formatDayMonth(w.weekStart)}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
