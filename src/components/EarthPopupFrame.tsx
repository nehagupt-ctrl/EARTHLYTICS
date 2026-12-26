import type { ReactNode } from 'react';
import { Check, X } from 'lucide-react';

interface EarthPopupFrameProps {
  kicker?: string;
  title: string;
  subtitle?: string;
  icon: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  maxWidthClass?: string;
  headerActions?: ReactNode;
  footer?: ReactNode;
  bodyClassName?: string;
  children: ReactNode;
  /** Render inline without fullscreen backdrop (for bottom/top floating dialogs) */
  inline?: boolean;
  ariaLabel?: string;
}

/**
 * Unified Earthlytics popup shell with a calm deep-forest header,
 * crisp modern typography, and flat soft-neutral content body.
 */
export function EarthPopupFrame({
  kicker,
  title,
  subtitle,
  icon,
  onClose,
  closeLabel = 'Close popup',
  maxWidthClass = 'max-w-[560px]',
  headerActions,
  footer,
  bodyClassName = 'p-5 sm:p-6',
  children,
  inline = false,
  ariaLabel,
}: EarthPopupFrameProps) {
  const card = (
    <div
      className={`earth-popup-shell w-full ${maxWidthClass} max-h-[90vh] flex flex-col`}
      role="dialog"
      aria-modal={!inline}
      aria-label={ariaLabel || title}
    >
      {/* Calm deep-forest header */}
      <div className="earth-popup-header-grid flex items-start justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 shrink-0">
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 text-[#f0c869] flex items-center justify-center shrink-0">
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            {kicker && (
              <div className="text-[11px] font-semibold tracking-[0.08em] uppercase text-[#e6c46a] leading-none mb-1">
                {kicker}
              </div>
            )}
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-white leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#bdd1c5] mt-0.5 leading-snug">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 mt-0.5">
          {headerActions}
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/16 border border-white/12 text-[#e8ede9] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Flat soft-neutral content body */}
      <div className={`earth-popup-checker flex-1 overflow-y-auto text-[#1d2d25] ${bodyClassName}`}>
        {children}
      </div>

      {/* Optional footer strip */}
      {footer && (
        <div className="bg-white border-t border-[#dde5df] px-5 py-3.5 sm:px-6 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {footer}
        </div>
      )}
    </div>
  );

  if (inline) return card;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center earth-popup-backdrop p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {card}
    </div>
  );
}

/** Clean 2x2 checklist cards with subtle hairline borders */
export function EarthPopupCheckGrid({ items }: { items: string[] }) {
  return (
    <div className="grid sm:grid-cols-2 gap-2.5">
      {items.map((item, i) => (
        <div
          key={`${i}-${item}`}
          className="flex items-start gap-2.5 rounded-xl bg-white border border-[#dce4de] px-3.5 py-2.5 text-[13px] text-[#1e2f26] leading-snug"
        >
          <Check className="w-3.5 h-3.5 text-[#1b6b46] shrink-0 mt-0.5" strokeWidth={2.5} />
          <span>{item}</span>
        </div>
      ))}
    </div>
  );
}

/** Soft neutral callout panel for Sustainability Focus / Tips */
export function EarthPopupFocusBox({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl bg-[#eff5f0] border border-[#d4e2d7] px-4 py-3.5">
      <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#1b4d3a] mb-1">
        {label}
      </div>
      <div className="text-[13px] text-[#273830] leading-relaxed">{children}</div>
    </div>
  );
}
