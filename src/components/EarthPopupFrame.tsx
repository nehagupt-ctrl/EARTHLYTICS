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
 * Unified Earthlytics popup shell matching the dark forest grid header,
 * warm gold border with 4 pixel corner rivets, and sage checkerboard body.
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
      {/* 4 corner gold pixel rivets */}
      <span className="earth-popup-rivet top-1.5 left-1.5" aria-hidden="true" />
      <span className="earth-popup-rivet top-1.5 right-1.5" aria-hidden="true" />
      <span className="earth-popup-rivet bottom-1.5 left-1.5" aria-hidden="true" />
      <span className="earth-popup-rivet bottom-1.5 right-1.5" aria-hidden="true" />

      {/* Deep forest grid-textured header */}
      <div className="earth-popup-header-grid flex items-start justify-between gap-3 px-5 py-4 sm:px-6 sm:py-4.5 shrink-0">
        <div className="flex items-start gap-3.5 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-lg bg-[#273821] border-2 border-[#d9a841] text-[#facc15] flex items-center justify-center shrink-0 shadow-[0_2px_0_rgba(0,0,0,0.35)]">
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            {kicker && (
              <div className="font-pixel-ui text-[10px] tracking-[0.06em] uppercase text-[#facc15] leading-none mb-1.5">
                {kicker}
              </div>
            )}
            <h2 className="font-pixel-title text-xs sm:text-[13px] text-[#f8f6ee] leading-snug break-words">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#b8cfc2] mt-1 leading-snug">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 mt-0.5">
          {headerActions}
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="w-8 h-8 rounded-lg bg-[#1a3329] hover:bg-[#244437] border border-[#728c7d]/70 text-[#e8ede9] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Checkerboard sage-parchment content body */}
      <div className={`earth-popup-checker flex-1 overflow-y-auto text-[#1d2d25] ${bodyClassName}`}>
        {children}
      </div>

      {/* Optional footer strip */}
      {footer && (
        <div className="earth-popup-checker border-t border-[#b6cab9] px-5 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-2 shrink-0">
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

/** Clean 2x2 rounded checklist cards matching the reference popup */
export function EarthPopupCheckGrid({ items }: { items: string[] }) {
  return (
    <div className="grid sm:grid-cols-2 gap-2.5">
      {items.map((item, i) => (
        <div
          key={`${i}-${item}`}
          className="flex items-start gap-2 rounded-lg bg-[#f4faf3] border border-[#9db4a4] px-3.5 py-2.5 text-[13px] text-[#1e2f26] leading-snug shadow-[0_1px_0_rgba(16,32,26,0.06)]"
        >
          <Check className="w-3.5 h-3.5 text-[#1b6b46] shrink-0 mt-0.5" strokeWidth={2.5} />
          <span>{item}</span>
        </div>
      ))}
    </div>
  );
}

/** Rounded soft mint-white callout panel for Sustainability Focus / Tips */
export function EarthPopupFocusBox({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl bg-[#edf7f0] border border-[#b4cbb9] px-4 py-3.5">
      <div className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#1b4d3a] mb-1">
        {label}
      </div>
      <div className="text-[13px] text-[#273830] leading-relaxed">{children}</div>
    </div>
  );
}
