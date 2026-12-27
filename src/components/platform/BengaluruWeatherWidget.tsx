import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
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
import { auth } from '../../lib/firebase';
import { computeSolarAndRainAutopilot } from '../../lib/impactReceipts';

function WeatherGlyph({ code, className }: { code: number; className?: string }) {
  if (code >= 51) return <CloudRain className={className} />;
  if (code >= 2 && code <= 48) return <Cloud className={className} />;
  return <Sun className={className} />;
}

export function BengaluruWeatherWidget() {
  const { buildings, settings, alertEmail, alertChannelConfig, showToast } = useEarthlytics();
  const { data, loading, error, refresh } = useBengaluruWeather();
  const [flushConfirmed, setFlushConfirmed] = useState(false);
  const [notifying, setNotifying] = useState(false);

  const autopilot = useMemo(() => {
    if (!data) return null;
    return computeSolarAndRainAutopilot(data, buildings, 50);
  }, [buildings, data]);

  const handleNotifyFacilities = async () => {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      showToast('Sign in with Google first to send live RWH reminders.');
      return;
    }
    const targetEmail = (alertEmail || fbUser.email || '').trim();
    const webhookUrl = (alertChannelConfig.webhookUrl || '').trim();
    if (!targetEmail && !webhookUrl) {
      showToast('Configure an alert email or webhook in Integrations & Alerts first.');
      return;
    }

    const primaryBlock = buildings.find((b) => !b.isConcept) || buildings[0];
    const spikes = [
      {
        buildingId: primaryBlock?.id || 'adm',
        buildingCode: primaryBlock?.code || 'RWH',
        buildingName: `${primaryBlock?.name || 'ABBS Campus'} · RWH First-Flush Valve`,
        resource: 'water' as const,
        month: new Date().toISOString().slice(0, 7),
        currentValue: Math.max(1, Math.round((data?.todayRainMm ?? 5) * 10)),
        baselineAvg: 10,
        deviationPct: Math.max(25, Math.round(data?.todayRainMm ?? 10) * 5),
        unit: 'kL' as const,
        severity: 'high' as const,
      },
    ];

    setNotifying(true);
    try {
      const idToken = await fbUser.getIdToken();
      const useWebhook = Boolean(webhookUrl);
      const endpoint = useWebhook ? '/api/alerts/dispatch' : '/api/alerts/email';
      const body = useWebhook
        ? {
            channelType: alertChannelConfig.channelType,
            webhookUrl,
            campusName: settings.campusName,
            channelLabel: `${alertChannelConfig.channelLabel || 'Facilities'} · RWH First-Flush`,
            thresholdPct: 20,
            recipientEmail: targetEmail || undefined,
            spikes,
          }
        : {
            to: targetEmail,
            campusName: settings.campusName,
            reportType: 'spike_alert',
            thresholdPct: 20,
            spikes,
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        showToast(json.error || `Alert service returned ${res.status}. Configure SMTP/Webhook in Settings.`);
        return;
      }
      showToast(
        useWebhook
          ? 'RWH first-flush reminder sent to Facilities channel'
          : `RWH first-flush reminder emailed to ${targetEmail}`
      );
    } catch {
      showToast('Could not reach alert server right now.');
    } finally {
      setNotifying(false);
    }
  };

  const cooling = useMemo(() => {
    if (!data) return null;
    const level: 'high' | 'moderate' | 'low' =
      data.apparentTempC >= 30
        ? 'high'
        : data.apparentTempC >= 25.5
          ? 'moderate'
          : 'low';
    const title =
      level === 'high'
        ? 'Elevated Cooling Load'
        : level === 'moderate'
          ? 'Moderate Comfort Band'
          : 'Natural Ventilation Window';
    const advice =
      level === 'high'
        ? 'Hold AC at 24°C, close west-facing blinds in ARY/CHN, and pre-cool before 2 PM peak.'
        : level === 'moderate'
          ? 'Use ceiling fans with 25–26°C AC setpoints across occupied lecture halls.'
          : 'Mild Bengaluru weather — switch off classroom ACs and open cross-ventilation windows.';
    return { level, title, advice };
  }, [data]);

  return (
    <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4 print:hidden">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#52635b]">
            <span className="font-semibold text-[#1b4d3a]">
              Live Andrahalli / Bengaluru Weather &amp; Solar-Rain Autopilot
            </span>
            <span aria-hidden="true">·</span>
            <span>ABBS Campus (12.99°N, 77.50°E)</span>
            {data && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {data.cloudCoverPct}% cloud cover · Updated{' '}
                  {new Date(data.fetchedAt).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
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

      {/* RWH First-Flush Valve Maintenance Prompt */}
      {autopilot?.firstFlushAlert && (
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            flushConfirmed
              ? 'bg-[#f1f7f3] border-[#b7d6c2] text-[#1b4d3a]'
              : 'bg-[#fef9e7] border-[#e6ad3a] text-[#78350f]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {flushConfirmed ? (
              <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0 mt-0.5" />
            )}
            <div className="text-xs leading-relaxed">
              <div className="font-bold">
                {flushConfirmed
                  ? 'RWH First-Flush Valve Logged Open'
                  : 'Maintenance Prompt: Open RWH First-Flush Valves'}
              </div>
              <p className="opacity-90 mt-0.5">{autopilot.firstFlushReason}</p>
            </div>
          </div>
          {!flushConfirmed && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleNotifyFacilities()}
                disabled={notifying}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#e6ad3a] text-[#78350f] text-xs font-bold hover:bg-[#fffdf5] whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Bell className="w-3.5 h-3.5" />
                {notifying ? 'Sending...' : 'Send RWH Reminder'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlushConfirmed(true);
                  showToast('Logged RWH first-flush valve inspection');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#1b4d3a] text-[#facc15] text-xs font-bold hover:bg-[#143b2c] whitespace-nowrap cursor-pointer"
              >
                Mark Valve Open
              </button>
            </div>
          )}
        </div>
      )}

      {data && autopilot && cooling && (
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
                cooling.level === 'high'
                  ? 'bg-[#fdf3f2] border-[#a63d32]/30'
                  : cooling.level === 'moderate'
                    ? 'bg-[#fef9e7] border-[#d99b26]/30'
                    : 'bg-[#f1f7f3] border-[#1b4d3a]/30'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#10201a]">
                <Thermometer
                  className={`w-3.5 h-3.5 ${
                    cooling.level === 'high'
                      ? 'text-[#a63d32]'
                      : cooling.level === 'moderate'
                        ? 'text-[#b47409]'
                        : 'text-[#1b4d3a]'
                  }`}
                />
                {cooling.title}
              </div>
              <p className="text-[11px] text-[#3b5146] mt-1.5 leading-relaxed">
                {cooling.advice}
              </p>
            </div>

            {/* Live + Full-Day Rooftop PV Potential */}
            <div className="p-4 rounded-xl bg-[#f6f8f5] border border-[#d9e2dc]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#10201a] inline-flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-[#d99b26]" /> Today&apos;s Solar Harvest
                </span>
                <span className="font-mono-tabular font-bold text-[#1b4d3a]">{autopilot.solarPct}%</span>
              </div>
              <div className="font-mono-tabular text-xl font-bold text-[#b47409] mt-1">
                ~{autopilot.expectedTodayPvKwh.toLocaleString()}{' '}
                <span className="text-xs font-medium text-[#52635b]">kWh today</span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-[#e4ece6] overflow-hidden">
                <div
                  className="h-full bg-[#d99b26] transition-all"
                  style={{ width: `${autopilot.solarPct}%` }}
                />
              </div>
              <div className="text-[10.5px] text-[#52635b] mt-1.5 font-mono-tabular">
                {data.shortwaveRadiationWm2} W/m² · {autopilot.liveSolarKw} kW live (50 kWp)
              </div>
            </div>

            {/* Rainwater Catchment Potential */}
            <div className="p-4 rounded-xl bg-[#f6f8f5] border border-[#d9e2dc]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#10201a]">
                <Droplets className="w-3.5 h-3.5 text-[#145b68]" /> Today&apos;s Rain Harvest
              </div>
              <div className="font-mono-tabular text-xl font-bold text-[#145b68] mt-1">
                {autopilot.harvestableRainLiters.toLocaleString()}{' '}
                <span className="text-xs font-medium text-[#52635b]">L</span>
              </div>
              <div className="text-[11px] text-[#52635b] mt-1 font-mono-tabular">
                {data.todayRainMm} mm × {autopilot.catchmentAreaSqm.toLocaleString()} m² roof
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
