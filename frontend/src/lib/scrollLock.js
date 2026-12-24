import { useEffect } from 'react';

/**
 * Centralized Scroll Lock System
 *
 * Uses a module-level reference counter so nested/stacked modals
 * increment/decrement safely. The body scroll is only restored when
 * the last active modal closes.
 *
 * Nothing else may set body's overflow: the last lock to go always frees the
 * page. (It used to put back what it found, and what it found could be another
 * popup's `hidden`, which left the page stuck.)
 *
 * The ui/ Dialog, AlertDialog and Sheet do not use this: Radix holds the page
 * itself, and only while they are open. Their content component is mounted
 * while closed too, so a lock in it never let go.
 *
 * On desktop, compensates for the scrollbar width disappearing by
 * adding equivalent paddingRight — preventing layout shift.
 *
 * Does NOT interact with height, top, position, or the keyboard-open
 * class — fully compatible with keyboardAvoidance.js.
 */

let lockCount = 0;

export function lockScroll() {
  lockCount++;
  if (lockCount === 1) {
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
  }
}

export function unlockScroll() {
  if (lockCount <= 0) return;
  lockCount--;
  if (lockCount === 0) {
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  }
}

/**
 * useScrollLock(isOpen)
 *
 * Call this hook inside any component that renders a modal or overlay.
 * Pass the boolean open state. The hook will lock body scroll while
 * isOpen is true and release it (via cleanup) when isOpen becomes false
 * or the component unmounts.
 *
 * @param {boolean} isOpen - Whether the modal/overlay is currently open.
 */
export function useScrollLock(isOpen) {
  useEffect(() => {
    if (!isOpen) return;
    lockScroll();
    return () => unlockScroll();
  }, [isOpen]);
}
