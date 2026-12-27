import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { canInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (canInstall) {
    return (
      <button
        type="button"
        onClick={() => void promptInstall()}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#d9e2dc] bg-white hover:border-[#1b4d3a] text-[#10201a] text-xs font-semibold cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5 text-[#1b4d3a]" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#d9e2dc] bg-white hover:border-[#1b4d3a] text-[#10201a] text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 text-[#1b4d3a]" />
          Install
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl space-y-3">
              <h3 className="text-base font-bold text-[#10201a]">Install Earthlytics on iOS</h3>
              <p className="text-xs text-[#52635b] leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari.<br />
                2. Scroll down and select <strong>Add to Home Screen</strong> for offline field meter logging.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
