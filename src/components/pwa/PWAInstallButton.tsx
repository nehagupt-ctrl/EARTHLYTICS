import { useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!canInstall && !isIOS) return null;

  return (
    <div className="relative inline-flex items-center">
      {canInstall && (
        <button
          type="button"
          onClick={() => void promptInstall()}
          className={`inline-flex items-center gap-1.5 font-semibold bg-white border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap ${
            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
          title="Install Earthlytics for offline campus meter logging"
        >
          <Download className="w-3.5 h-3.5 text-[#1b4d3a]" />
          Install App
        </button>
      )}

      {isIOS && !canInstall && (
        <button
          type="button"
          onClick={() => setShowIOSGuide((v) => !v)}
          className={`inline-flex items-center gap-1.5 font-semibold bg-white border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap ${
            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`}
        >
          <Share2 className="w-3.5 h-3.5 text-[#1b4d3a]" />
          Add to Home
        </button>
      )}

      {showIOSGuide && (
        <div
          role="dialog"
          aria-label="Install Earthlytics on iOS"
          className="absolute right-0 top-full mt-2 w-64 bg-white border border-[#d9e2dc] rounded-xl p-3.5 shadow-lg z-50 text-xs text-[#10201a]"
        >
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <span className="font-bold">Install on iPhone / iPad</span>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              aria-label="Close install instructions"
              className="text-[#52635b] hover:text-[#10201a] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[#52635b] leading-relaxed">
            Tap Safari&apos;s Share button, then choose <strong>Add to Home Screen</strong> for offline QR meter logging.
          </p>
        </div>
      )}
    </div>
  );
}
