import { Droplets, Leaf, Recycle, Sun } from 'lucide-react';
import type { ImpactReceipt } from '../lib/impactReceipts';

export function ImpactReceiptsStrip({
  receipts,
  title = 'Everyday Campus Impact Receipts',
  subtitle = 'Translating technical kWh, kL, and kg numbers into tangible campus visuals',
  dark = false,
}: {
  receipts: ImpactReceipt[];
  title?: string;
  subtitle?: string;
  dark?: boolean;
}) {
  const iconForTone = (tone: ImpactReceipt['tone']) => {
    switch (tone) {
      case 'solar':
        return <Sun className="w-4 h-4 text-[#facc15]" />;
      case 'water':
        return <Droplets className="w-4 h-4 text-[#38bdf8]" />;
      case 'waste':
        return <Recycle className="w-4 h-4 text-[#4ade80]" />;
      case 'forest':
      default:
        return <Leaf className="w-4 h-4 text-[#86efac]" />;
    }
  };

  return (
    <section
      className={
        dark
          ? 'rounded-2xl bg-[#10201a]/92 border border-[#facc15]/30 p-4 sm:p-5 text-[#eef5f0]'
          : 'rounded-2xl bg-white border border-[#d9e2dc] p-5'
      }
    >
      <div className="mb-3.5">
        <h2 className={`text-sm font-bold ${dark ? 'text-[#facc15]' : 'text-[#10201a]'}`}>{title}</h2>
        <p className={`text-xs mt-0.5 ${dark ? 'text-[#c7d6ce]' : 'text-[#52635b]'}`}>{subtitle}</p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {receipts.map((r) => (
          <div
            key={r.id}
            className={
              dark
                ? 'rounded-xl bg-[#162922] border border-[#f5e3a3]/20 p-3.5 flex flex-col justify-between gap-2'
                : 'rounded-xl bg-[#f6f8f5] border border-[#d9e2dc] p-3.5 flex flex-col justify-between gap-2'
            }
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  dark ? 'bg-[#0e1d17] border border-white/10' : 'bg-[#10201a]'
                }`}
              >
                {iconForTone(r.tone)}
              </div>
              <span
                className={`font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded-md ${
                  dark ? 'bg-[#facc15]/15 text-[#facc15]' : 'bg-[#e6efe9] text-[#1b4d3a]'
                }`}
              >
                {r.metricTag}
              </span>
            </div>
            <div>
              <div
                className={`text-xs sm:text-[13px] font-bold leading-snug ${
                  dark ? 'text-white' : 'text-[#10201a]'
                }`}
              >
                {r.headline}
              </div>
              <p className={`text-[11px] mt-1 leading-relaxed ${dark ? 'text-[#b7c9c0]' : 'text-[#52635b]'}`}>
                {r.detail}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
