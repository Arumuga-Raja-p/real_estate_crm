'use client';

import { RefObject, useEffect } from 'react';

const LINE_HEIGHT = 16;

/** True when `el` can still scroll vertically in the wheel's direction. */
function canScrollY(el: HTMLElement, deltaY: number): boolean {
  const { overflowY } = getComputedStyle(el);
  if (overflowY !== 'auto' && overflowY !== 'scroll') return false;
  if (el.scrollHeight <= el.clientHeight) return false;
  if (deltaY < 0) return el.scrollTop > 0;
  return Math.ceil(el.scrollTop + el.clientHeight) < el.scrollHeight;
}

/**
 * Lets a mouse wheel scroll a sideways-scrolling area (like the pipeline
 * board). A mouse wheel only sends vertical deltas, which browsers never turn
 * into horizontal scrolling; touchpads send horizontal deltas themselves.
 *
 * - Touchpad sideways swipes, Shift+wheel and Ctrl/Cmd+wheel (zoom) keep
 *   their native behaviour.
 * - A vertically scrollable element under the pointer (e.g. a column's card
 *   list) scrolls first, until it reaches its end.
 * - At the area's left or right end the page scrolls as usual, so the wheel
 *   never gets stuck.
 */
export function useWheelScrollX(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;

      // Let an inner vertical scroller (a column's card list) use the wheel first.
      for (let node = e.target as HTMLElement | null; node && node !== el; node = node.parentElement) {
        if (canScrollY(node, e.deltaY)) return;
      }

      const unit = e.deltaMode === 1 ? LINE_HEIGHT : e.deltaMode === 2 ? el.clientWidth : 1;
      const delta = e.deltaY * unit;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 0) return;
      const atStart = el.scrollLeft <= 0;
      const atEnd = Math.ceil(el.scrollLeft) >= maxScroll;
      if ((delta < 0 && atStart) || (delta > 0 && atEnd)) return;

      e.preventDefault();
      el.scrollLeft = Math.min(Math.max(el.scrollLeft + delta, 0), maxScroll);
    };

    // Non-passive so preventDefault can stop the page from scrolling as well
    // (React's onWheel is passive).
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [ref]);
}
