import { useMemo } from 'react';
import {
  Cloud,
  CloudRain,
  Droplets,
  RefreshCw,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { useBengaluruWeather } from '../../hooks/useBengaluruWeather';

function WeatherGlyph({ code, className }: { code: number; className?: string }) {
  if (code >= 51) return <CloudRain className={className} />;
  if (code >= 2 && code <= 48) return <Cloud className={className} />;
  return <Sun className={className} />;
}

export function BengaluruWeatherWidget() {
  const { buildings } = useEarthlytics();
  const { data, loading, error, refresh } = useBengaluruWeather();

  // Estimate collective rooftop catchment area (m²) from non-concept buildings
  const catchmentAreaSqm = useMemo(() => {
    const core = buildings.filter((b) => !b.isConcept);
    const total = core.reduce((sum, b) => sum + b.floorAreaSqm / Math.max(1, b.floors), 0);
    return Math.round(Math.max(800, total * 0.85));
  }, [buildings]);

  const insights = useMemo(() => {
    if (!data) return null;

    const coolingLevel: 'high' | 'moderate' | 'low' =
      data.apparentTempC >= 30
        ? 'high'
        : data.apparentTempC >= 25.5
          ? 'moderate'
          : 'low';

    const coolingTitle =
      coolingLevel === 'high'
        ? 'Elevated Cooling Load'
        : coolingLevel === 'moderate'
          ? 'Moderate Comfort Band'
          : 'Natural Ventilation Window';

    const coolingAdvice =
      coolingLevel === 'high'
        ? 'Hold AC at 24°C, close west-facing blinds in ARY/CHN, and pre-cool before 2 PM peak.'
        : coolingLevel === 'moderate'
          ? 'Use ceiling fans with 25–26°C AC setpoints across occupied lecture halls.'
          : 'Mild Bengaluru weather — switch off classroom ACs and open cross-ventilation windows.';

    // Peak Indian noon irradiance ~900 W/m²
    const solarPct = Math.min(100, Math.round((data.shortwaveRadiationWm2 / 850) * 100));
    const estSolarKw = Number(((solarPct / 100) * 50 * 0.86).toFixed(1)); // reference 50 kWp array

    // Rainwater yield = rainfall (mm) * catchment (m²) * runoff coefficient (0.8) = liters
    const rainHarvestLiters = Math.round(data.todayRainMm * catchmentAreaSqm * 0.8);

    return {
      coolingLevel,
      coolingTitle,
      coolingAdvice,
      solarPct,
      estSolarKw,
      rainHarvestLiters,
    };
  }, [catchmentAreaSqm, data]);

  return (
    <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4 print:hidden">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#52635b]">
            <span className="font-semibold text-[#1b4d3a]">Live Bengaluru Weather &amp; Comfort</span>
            <span aria-hidden="true">·</span>
            <span>ABBS Campus (12.99°N, 77.50°E)</span>
            {data && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  Updated {new Date(data.fetchedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </>
            )}
          </div>
          {loading && !data && (
            <p className="text-sm text-[#52635b] mt-1">Loading real-time conditions from Open-Meteo...</p>
          )}
          {error && !data && (
            <p className="text-xs text-[#a63d32] mt-1">{error}</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] text-[#10201a] cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {data && insights && (
        <>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Current Condition */}
            <div className="p-4 rounded-xl bg-[#10201a] text-white flex items-center justify-between gap-3">
              <div>
                <div className="font-mono-tabular text-2xl font-bold leading-none">
                  {data.temperatureC}°C
                </div>
                <div className="text-xs text-[#facc15] font-semibold mt-1.5">
                  {data.conditionLabel}
                </div>
                <div className="text-[11px] text-[#d9e2dc] mt-1 font-mono-tabular flex flex-wrap items-center gap-2">
                  <span>Feels {data.apparentTempC}°C</span>
                  <span>·</span>
                  <span>{data.humidityPct}% RH</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Wind className="w-3 h-3" /> {data.windKph} km/h
                  </span>
                </div>
              </div>
              <WeatherGlyph code={data.weatherCode} className="w-10 h-10 text-[#facc15] shrink-0" />
            </div>

            {/* Cooling Demand Context */}
            <div
              className={`p-4 rounded-xl border ${
                insights.coolingLevel === 'high'
                  ? 'bg-[#fdf3f2] border-[#a63d32]/30'
                  : insights.coolingLevel === 'moderate'
                    ? 'bg-[#fef9e7] border-[#d99b26]/30'
                    : 'bg-[#f1f7f3] border-[#1b4d3a]/30'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#10201a]">
                <Thermometer
                  className={`w-3.5 h-3.5 ${
                    insights.coolingLevel === 'high'
                      ? 'text-[#a63d32]'
                      : insights.coolingLevel === 'moderate'
                        ? 'text-[#b47409]'
                        : 'text-[#1b4d3a]'
                  }`}
                />
                {insights.coolingTitle}
              </div>
              <p className="text-[11px] text-[#3b5146] mt-1.5 leading-relaxed">
                {insights.coolingAdvice}
              </p>
            </div>

            {/* Live Solar Potential */}
            <div className="p-4 rounded-xl bg-[#f6f8f5] border border-[#d9e2dc]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#10201a] inline-flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-[#d99b26]" /> Solar Output Est.
                </span>
                <span className="font-mono-tabular font-bold text-[#1b4d3a]">{insights.solarPct}%</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-[#e4ece6] overflow-hidden">
                <div
                  className="h-full bg-[#d99b26] transition-all"
                  style={{ width: `${insights.solarPct}%` }}
                />
              </div>
              <div className="text-[11px] text-[#52635b] mt-2 font-mono-tabular">
                {data.shortwaveRadiationWm2} W/m² · ~{insights.estSolarKw} kW (50 kWp ref)
              </div>
            </div>

            {/* Rainwater Catchment Potential */}
            <div className="p-4 rounded-xl bg-[#f6f8f5] border border-[#d9e2dc]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#10201a]">
                <Droplets className="w-3.5 h-3.5 text-[#145b68]" /> Today&apos;s Rain Harvest
              </div>
              <div className="font-mono-tabular text-xl font-bold text-[#145b68] mt-1">
                {insights.rainHarvestLiters.toLocaleString()}{' '}
                <span className="text-xs font-medium text-[#52635b]">L</span>
              </div>
              <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
                {data.todayRainMm} mm forecast × {catchmentAreaSqm.toLocaleString()} m² roof
              </div>
            </div>
          </div>

          {/* 5-Day Compact Outlook */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
            {data.daily.map((day) => (
              <div
                key={day.date}
                className="px-3 py-2 rounded-lg bg-[#f6f8f5] border border-[#edf2ee] flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-[#10201a]">{day.label}</div>
                  <div className="text-[10px] text-[#52635b] font-mono-tabular">
                    {day.tempMax}° / {day.tempMin}°
                  </div>
                </div>
                <div className="text-right">
                  <WeatherGlyph code={day.weatherCode} className="w-4 h-4 text-[#1b4d3a] ml-auto" />
                  <div className="text-[10px] font-mono-tabular text-[#145b68]">
                    {day.rainMm > 0 ? `${day.rainMm}mm` : `${day.rainProbPct}%`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
