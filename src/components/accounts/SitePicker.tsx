'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ConstructionSite } from '@/lib/types/site-accounts';

interface SitePickerProps {
  sites: ConstructionSite[];
  value: string;
  onChange: (siteId: string) => void;
  /** Id for the trigger button, so a <label htmlFor> can point at it. */
  id: string;
  disabled?: boolean;
}

// Show a search box once the list is long enough to need one.
const SEARCH_FROM = 6;

function Chevron() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function Check() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5 10 17 19 7" />
    </svg>
  );
}

// A site dropdown styled like the rest of Site Accounts (the native <select>
// menu is drawn by the OS and can't be styled). Follows the ARIA combobox +
// listbox pattern: arrows move, Enter picks, Escape closes the list only.
export function SitePicker({ sites, value, onChange, id, disabled }: SitePickerProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = sites.find((s) => s.id === value) ?? null;
  const showSearch = sites.length >= SEARCH_FROM;

  const q = query.trim().toLowerCase();
  const options = useMemo(
    () => (q ? sites.filter((s) => [s.name, s.location, s.client_name].some((t) => t?.toLowerCase().includes(q))) : sites),
    [sites, q]
  );

  const openList = () => {
    if (disabled) return;
    setQuery('');
    setActive(Math.max(0, sites.findIndex((s) => s.id === value)));
    setOpen(true);
  };

  const closeList = (refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  const pick = (site: ConstructionSite) => {
    onChange(site.id);
    closeList();
  };

  // Focus the search box (or the list) when it opens.
  useEffect(() => {
    if (!open) return;
    (searchRef.current ?? listRef.current)?.focus();
  }, [open]);

  // Close when clicking anywhere outside the picker.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Keep the highlighted option in view while using the arrow keys.
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      // Close only the list, not the whole Quick entry popup.
      e.preventDefault();
      e.stopPropagation();
      closeList();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActive(options.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const site = options[active];
      if (site) pick(site);
    } else if (e.key === 'Tab') {
      closeList(false);
    }
  };

  const activeId = options[active] ? `${listId}-opt-${options[active].id}` : undefined;

  return (
    <div ref={rootRef} className="sa-pick">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="sa-inp sa-pick-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        onClick={() => (open ? closeList() : openList())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            openList();
          }
        }}
      >
        <span className="sa-pick-text">
          {selected ? (
            <>
              <span className="sa-pick-name">{selected.name}</span>
              {selected.location && <span className="sa-pick-sub">{selected.location}</span>}
            </>
          ) : (
            <span className="sa-muted">Choose a site</span>
          )}
        </span>
        <span className="sa-pick-chev" data-open={open || undefined}><Chevron /></span>
      </button>

      {open && (
        <div className="sa-pick-pop" onKeyDown={onListKey}>
          {showSearch && (
            <input
              ref={searchRef}
              className="sa-inp sa-pick-search"
              type="search"
              role="combobox"
              aria-label="Search sites"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={activeId}
              aria-autocomplete="list"
              placeholder="Search sites"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            />
          )}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Sites"
            tabIndex={showSearch ? -1 : 0}
            aria-activedescendant={showSearch ? undefined : activeId}
            className="sa-pick-list"
          >
            {options.map((site, i) => {
              const isSelected = site.id === value;
              return (
                <li
                  key={site.id}
                  id={`${listId}-opt-${site.id}`}
                  role="option"
                  aria-selected={isSelected}
                  data-index={i}
                  data-active={i === active || undefined}
                  className="sa-pick-opt"
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(site)}
                >
                  <span className="sa-pick-text">
                    <span className="sa-pick-name">{site.name}</span>
                    <span className="sa-pick-sub">{site.location || site.client_name || 'No location set'}</span>
                  </span>
                  {isSelected && <span className="sa-pick-check"><Check /></span>}
                </li>
              );
            })}
            {options.length === 0 && <li className="sa-pick-empty">No sites match &ldquo;{query.trim()}&rdquo;</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
