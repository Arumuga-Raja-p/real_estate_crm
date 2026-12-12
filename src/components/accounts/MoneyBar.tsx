import React from 'react';
import { formatInr } from '@/lib/site-accounts-format';

interface MoneyBarProps {
  labour: number;
  material: number;
  expenses: number;
  /** Omit to hide the received marker (site supervisors never see payments). */
  received?: number;
  /** The amount that fills the whole track; defaults to max(spent, received). */
  scale?: number;
  size?: 'sm' | 'lg';
}

function pct(value: number): string {
  return `${Math.max(0, Math.min(100, value)).toFixed(2)}%`;
}

// Spending stacked by category, with a green marker where payments received
// reach on the same scale.
export function MoneyBar({ labour, material, expenses, received, scale, size = 'sm' }: MoneyBarProps) {
  const spent = labour + material + expenses;
  const full = scale ?? Math.max(spent, received ?? 0, 1);
  const label =
    `Spent ${formatInr(spent)}: labour ${formatInr(labour)}, material ${formatInr(material)}, expenses ${formatInr(expenses)}` +
    (received !== undefined ? `. Received ${formatInr(received)}.` : '.');
  const lg = size === 'lg';
  const h = lg ? 28 : 14;
  const r = lg ? 6 : 4;

  return (
    <div role="img" aria-label={label} style={{ position: 'relative', height: h, background: 'var(--sa-track)', borderRadius: r }}>
      <div style={{ display: 'flex', height: h, width: pct((spent / full) * 100), borderRadius: r, overflow: 'hidden' }}>
        {spent > 0 && (
          <>
            <div style={{ background: 'var(--sa-labour)', width: pct((labour / spent) * 100) }} />
            <div style={{ background: 'var(--sa-material)', width: pct((material / spent) * 100) }} />
            <div style={{ background: 'var(--sa-expenses)', width: pct((expenses / spent) * 100) }} />
          </>
        )}
      </div>
      {received !== undefined && received > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: lg ? -5 : -3,
            width: 3,
            height: lg ? 38 : 20,
            background: 'var(--sa-green)',
            borderRadius: 2,
            left: `calc(${pct((received / full) * 100)} - 1.5px)`,
          }}
        />
      )}
    </div>
  );
}

function Swatch({ color }: { color: string }) {
  return <span style={{ width: 10, height: 10, borderRadius: 2, background: color, display: 'inline-block' }} />;
}

export function MoneyLegend({ showReceived }: { showReceived: boolean }) {
  const item = { display: 'inline-flex', alignItems: 'center', gap: 6 } as const;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid var(--sa-line-2)', fontSize: 12, color: 'var(--sa-ink-2)' }}>
      <span style={item}><Swatch color="var(--sa-labour)" />Labour</span>
      <span style={item}><Swatch color="var(--sa-material)" />Material</span>
      <span style={item}><Swatch color="var(--sa-expenses)" />Expenses</span>
      {showReceived && (
        <span style={item}><span style={{ width: 3, height: 14, background: 'var(--sa-green)', display: 'inline-block' }} />Received from client</span>
      )}
    </div>
  );
}

export { Swatch };
