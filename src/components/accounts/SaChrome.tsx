'use client';

import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';

// Breadcrumb + page title row, as in the prototype.
export function SaPageHead({
  crumb,
  title,
  subtitle,
  actions,
  align = 'flex-end',
}: {
  crumb?: string;
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  align?: 'flex-end' | 'flex-start';
}) {
  return (
    <>
      <nav aria-label="Breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--sa-muted)' }}>
        {crumb ? (
          <>
            <Link href="/accounts" className="sa-lnk th">Site finance</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" style={{ color: 'var(--sa-ink)', fontWeight: 500 }}>{crumb}</span>
          </>
        ) : (
          <span aria-current="page" style={{ fontWeight: 500 }}>Site finance</span>
        )}
      </nav>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: align, justifyContent: 'space-between', gap: 16, marginTop: -8 }}>
        <div>
          <h1 className="sa-h1">{title}</h1>
          {subtitle && <p className="sa-sub">{subtitle}</p>}
        </div>
        {actions}
      </div>
    </>
  );
}

// Modal overlay rendered into <body> (the app's animated <main> would break
// position: fixed). Closes on Escape and on a click outside the content,
// keeps Tab inside, and returns focus to where it was.
export function SaOverlay({
  variant,
  size,
  labelledBy,
  onClose,
  children,
}: {
  variant: 'side' | 'center';
  /** Centre dialogs only: 'wide' for forms that need more room. */
  size?: 'wide';
  labelledBy: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = ref.current?.querySelector<HTMLElement>('input:not([disabled]), select, textarea, button:not([disabled])');
    first?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !ref.current) return;
      const items = Array.from(
        ref.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])')
      );
      if (items.length === 0) return;
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstItem) {
        e.preventDefault();
        lastItem.focus();
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  return createPortal(
    <div
      className={`sa-pop ${variant}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeRef.current();
      }}
    >
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy} className={variant === 'side' ? 'sa-sheet' : size === 'wide' ? 'sa-dialog wide' : 'sa-dialog'}>
        {children}
      </div>
    </div>,
    document.body
  );
}

export function CloseIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function DownloadIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--sa-muted)" strokeWidth="2" strokeLinecap="round" style={{ position: 'absolute', left: 11, top: 11 }}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function AlertCard({ title, text, onRetry }: { title: string; text: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="sa-card" style={{ borderColor: '#F2C4BE', padding: 28, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
      <div>
        <div style={{ fontWeight: 600, fontSize: 15 }}>{title}</div>
        <div className="sa-muted" style={{ fontSize: 13, marginTop: 2 }}>{text}</div>
      </div>
      {onRetry && <button type="button" className="sa-btn" onClick={onRetry}>Try again</button>}
    </div>
  );
}

const SK_W = [72, 55, 84, 63, 48, 77, 58, 68];

/** One skeleton bar in the Site Ledger style. */
export function Sk({ w, h = 12, style }: { w: number | string; h?: number; style?: React.CSSProperties }) {
  return <div aria-hidden="true" className="sa-sk" style={{ width: typeof w === 'number' ? `${w}%` : w, height: h, ...style }} />;
}

/** Wraps a skeleton so screen readers hear one "Loading …" message. */
export function SaLoading({ label, children, style }: { label: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 'inherit', ...style }}>
      <span className="sa-sr">{label}</span>
      {children}
    </div>
  );
}

/**
 * A table in the prototype style: header row and body rows with one cell per
 * column. `bar` marks a column that holds a spending bar.
 */
export function SaTableSkeleton({ columns, rows = 6, bar, card = true }: { columns: number[]; rows?: number; bar?: number; card?: boolean }) {
  const template = columns.map((c) => `${c}fr`).join(' ');
  const row: React.CSSProperties = { display: 'grid', gridTemplateColumns: template, gap: 16, alignItems: 'center', padding: '13px 14px' };
  return (
    <div className={card ? 'sa-card' : 'sa-box'} style={{ overflow: 'hidden' }}>
      <div style={{ ...row, padding: '11px 14px', background: 'var(--sa-head)', borderBottom: '1px solid var(--sa-line)' }}>
        {columns.map((_, c) => <Sk key={c} w={c === 0 ? 40 : 60} h={10} />)}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} style={{ ...row, borderBottom: r === rows - 1 ? 0 : '1px solid var(--sa-line-2)' }}>
          {columns.map((_, c) =>
            c === 0 ? (
              <div key={c} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <Sk w={SK_W[r % SK_W.length]} h={13} />
                <Sk w={38} h={9} />
              </div>
            ) : c === bar ? (
              <Sk key={c} w={100} h={10} style={{ borderRadius: 3 }} />
            ) : (
              <Sk key={c} w={SK_W[(r + c) % SK_W.length]} h={11} style={{ marginLeft: c > 1 ? 'auto' : undefined }} />
            )
          )}
        </div>
      ))}
    </div>
  );
}

/** Site page while it loads: heading, money summary with weekly bars, tabs, a table. */
export function SaSiteSkeleton() {
  return (
    <SaLoading label="Loading site">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Sk w={90} h={11} />
        <Sk w={280} h={26} />
        <Sk w={420} h={13} style={{ maxWidth: '100%' }} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
        <div className="sa-panel" style={{ gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Sk w={60} h={10} />
                <Sk w={80} h={20} />
              </div>
            ))}
          </div>
          <Sk w={100} h={14} style={{ borderRadius: 4 }} />
          <div style={{ display: 'flex', gap: 14 }}>
            {[0, 1, 2, 3].map((i) => <Sk key={i} w={64} h={10} />)}
          </div>
        </div>
        <div className="sa-panel" style={{ gap: 14 }}>
          <Sk w={45} h={14} />
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 120 }}>
            {[45, 70, 30, 85, 60, 95, 50, 75].map((h, i) => <Sk key={i} w="100%" h={(h / 100) * 120} style={{ flex: 1, borderRadius: '4px 4px 0 0' }} />)}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 24, borderBottom: '1px solid var(--sa-line)', paddingBottom: 12 }}>
        {[80, 70, 72, 76, 64].map((w, i) => <Sk key={i} w={w} h={13} />)}
      </div>
      <SaTableSkeleton columns={[1.4, 1, 1, 1, 1, 1, 1]} rows={5} />
    </SaLoading>
  );
}

/** Overall report while it loads: net-position bars, then the per-site table. */
export function SaReportSkeleton() {
  return (
    <SaLoading label="Loading report">
      <div className="sa-panel" style={{ gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <Sk w={180} h={15} />
          <Sk w={200} h={11} />
        </div>
        {[30, 18, 42, 12, 26, 36].map((w, i) => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 220px) 1fr minmax(96px, auto)', gap: 14, alignItems: 'center' }}>
            <Sk w={SK_W[i]} h={12} />
            <div style={{ position: 'relative', height: 18 }}>
              <Sk w={w} h={14} style={{ position: 'absolute', top: 2, borderRadius: 3, left: i % 3 === 1 ? `${50 - w}%` : '50%' }} />
            </div>
            <Sk w={70} h={12} style={{ marginLeft: 'auto' }} />
          </div>
        ))}
      </div>
      <SaTableSkeleton columns={[1.8, 0.8, 1, 1, 1, 1, 1, 1, 0.8]} rows={6} />
    </SaLoading>
  );
}
