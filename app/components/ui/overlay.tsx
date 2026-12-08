'use client';

import { useCallback, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';

import { cn } from '@/app/lib/utils';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

/** Locks the page behind a drawer without the layout jumping as the bar goes. */
function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const { body } = document;
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;

    body.style.overflow = 'hidden';
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;

    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPadding;
    };
  }, [active]);
}

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  /** Where the panel comes from; `full` covers the screen and fades in. */
  side?: 'right' | 'left' | 'top' | 'bottom' | 'full';
  /** Accessible name for the dialog. */
  label: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * The single modal surface behind the cart drawer, mobile menu and search.
 * Handles the veil, escape, scroll lock and focus containment in one place so
 * every overlay in the store behaves identically.
 */
export function Overlay({
  open,
  onClose,
  side = 'right',
  label,
  className,
  children,
}: OverlayProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const reduceMotion = useReducedMotion();

  useBodyScrollLock(open);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !panelRef.current) return;

      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (node) => node.offsetParent !== null
      );
      if (nodes.length === 0) return;

      const first = nodes[0];
      const last = nodes[nodes.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    },
    [onClose]
  );

  useEffect(() => {
    if (!open) return;

    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    document.addEventListener('keydown', handleKeyDown);

    // A timeout rather than requestAnimationFrame: rAF is throttled while the
    // tab is not painting, which would leave focus outside the dialog.
    const timer = window.setTimeout(() => {
      const target =
        panelRef.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panelRef.current;
      target?.focus();
    }, 0);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(timer);
      restoreFocusRef.current?.focus?.();
    };
  }, [open, handleKeyDown]);

  const offscreen = {
    right: { x: '100%' },
    left: { x: '-100%' },
    top: { y: '-100%' },
    bottom: { y: '100%' },
    full: { opacity: 0 },
  }[side];

  const positions = {
    right: 'inset-y-0 right-0 h-full w-full max-w-[28rem]',
    left: 'inset-y-0 left-0 h-full w-full max-w-[22rem]',
    top: 'inset-x-0 top-0 max-h-[85vh] w-full',
    bottom: 'inset-x-0 bottom-0 max-h-[85vh] w-full',
    full: 'inset-0 h-full w-full',
  };

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-drawer">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 0.61, 0.36, 1] }}
            onClick={onClose}
            className="absolute inset-0 bg-foreground/35 backdrop-blur-[2px]"
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            tabIndex={-1}
            initial={reduceMotion ? { opacity: 0 } : offscreen}
            animate={reduceMotion ? { opacity: 1 } : { x: 0, y: 0, opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : offscreen}
            transition={{ duration: reduceMotion ? 0 : 0.42, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              'absolute flex flex-col bg-background shadow-drawer outline-none',
              positions[side],
              className
            )}
          >
            {children}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

export function OverlayHeader({
  title,
  onClose,
  closeLabel = 'Close',
  className,
}: {
  title: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4 border-b border-border px-gutter py-5',
        className
      )}
    >
      <p className="eyebrow text-foreground">{title}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label={closeLabel}
        className="-mr-2 inline-flex h-11 w-11 items-center justify-center text-foreground transition-opacity duration-fast hover:opacity-60"
      >
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}
