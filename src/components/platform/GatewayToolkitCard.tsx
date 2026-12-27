import { useMemo, useState } from 'react';
import { Activity, Check, Copy, Cpu, Radio, WifiOff } from 'lucide-react';
import type { TelemetryDeviceRecord } from '../../types/earthlytics';
import { useEarthlytics } from '../../context/EarthlyticsContext';

type TemplateId = 'esp32' | 'nodered' | 'modbus_py';

export function GatewayToolkitCard({ devices }: { devices: TelemetryDeviceRecord[] }) {
  const { showToast } = useEarthlytics();
  const [template, setTemplate] = useState<TemplateId>('esp32');
  const [copied, setCopied] = useState(false);
  const [staleHours, setStaleHours] = useState(24);
  const [samplePayload, setSamplePayload] = useState(
    JSON.stringify(
      {
        deviceId: 'cpl-meter-01',
        buildingCode: 'CPL',
        resource: 'electricity',
        month: '2026-12',
        value: 14120,
        unit: 'kWh',
        notes: 'Replay validation check',
      },
      null,
      2
    )
  );
  const [validationResult, setValidationResult] = useState<{ ok: boolean; message: string } | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-earthlytics-url';
  const endpoint = `${origin}/api/ingest-meter`;

  const heartbeats = useMemo(() => {
    const now = Date.now();
    return devices.map((d) => {
      if (d.status === 'revoked') {
        return { device: d, state: 'revoked' as const, ageHours: null };
      }
      if (!d.lastSeenAt) {
        return { device: d, state: 'never' as const, ageHours: null };
      }
      const ageHours = Math.max(0, Math.round((now - new Date(d.lastSeenAt).getTime()) / 3_600_000));
      const state = ageHours >= staleHours ? ('stale' as const) : ('online' as const);
      return { device: d, state, ageHours };
    });
  }, [devices, staleHours]);

  const staleCount = heartbeats.filter((h) => h.state === 'stale' || h.state === 'never').length;

  const snippet = useMemo(() => {
    if (template === 'esp32') {
      return `// ESP32 Arduino HTTPClient → Earthlytics Smart-Meter Ingest
#include <WiFi.h>
#include <HTTPClient.h>

const char* ENDPOINT = "${endpoint}";
const char* TOKEN    = "PASTE_DEVICE_TOKEN_HERE";

void pushReading(float kwh) {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(ENDPOINT);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + TOKEN);
  String body = "{\\"deviceId\\":\\"cpl-meter-01\\",\\"buildingCode\\":\\"CPL\\",\\"resource\\":\\"electricity\\",\\"month\\":\\"2026-12\\",\\"value\\":" + String(kwh, 1) + "}";
  int code = http.POST(body);
  http.end();
}`;
    }
    if (template === 'nodered') {
      return JSON.stringify(
        [
          {
            id: 'earthlytics-http',
            type: 'http request',
            name: 'Push to Earthlytics',
            method: 'POST',
            ret: 'obj',
            url: endpoint,
            headers: [
              { keyType: 'other', keyValue: 'Authorization', valueType: 'str', valueValue: 'Bearer PASTE_DEVICE_TOKEN_HERE' },
              { keyType: 'other', keyValue: 'Content-Type', valueType: 'str', valueValue: 'application/json' },
            ],
          },
        ],
        null,
        2
      );
    }
    return `# Python Modbus-RTU / RS485 → Earthlytics HTTPS Bridge
import requests

ENDPOINT = "${endpoint}"
TOKEN = "PASTE_DEVICE_TOKEN_HERE"

payload = {
    "deviceId": "cpl-meter-01",
    "buildingCode": "CPL",
    "resource": "electricity",
    "month": "2026-12",
    "value": 14120.5,
    "unit": "kWh",
    "notes": "Modbus register 40001 read"
}

resp = requests.post(
    ENDPOINT,
    json=payload,
    headers={"Authorization": f"Bearer {TOKEN}"},
    timeout=10,
)
print(resp.status_code, resp.text)`;
  }, [template, endpoint]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      showToast('Copied gateway template');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Clipboard unavailable');
    }
  };

  const handleDryRunValidate = () => {
    try {
      const parsed = JSON.parse(samplePayload) as Record<string, unknown>;
      const validBuilding = typeof parsed.buildingCode === 'string' && /^[A-Z0-9_-]{2,10}$/.test(parsed.buildingCode);
      const validResource = parsed.resource === 'electricity' || parsed.resource === 'water' || parsed.resource === 'waste';
      const validMonth = typeof parsed.month === 'string' && /^\d{4}-\d{2}$/.test(parsed.month);
      const validValue = typeof parsed.value === 'number' && parsed.value >= 0;

      if (!validBuilding || !validResource || !validMonth || !validValue) {
        setValidationResult({
          ok: false,
          message: 'Schema mismatch: ensure buildingCode (2-10 uppercase), resource (electricity/water/waste), month (YYYY-MM), and numeric value >= 0.',
        });
        return;
      }
      setValidationResult({
        ok: true,
        message: `Payload valid for ${parsed.buildingCode} (${parsed.value} ${parsed.unit || parsed.resource}) — ready for POST ${endpoint}.`,
      });
    } catch {
      setValidationResult({ ok: false, message: 'Invalid JSON syntax.' });
    }
  };

  return (
    <div className="space-y-5 mt-6">
      {/* Stale-Sensor Heartbeat Monitor */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#1b4d3a] inline-flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" /> Stale-Sensor Heartbeat Monitor
            </div>
            <h2 className="text-base font-bold text-[#10201a] mt-0.5">
              Offline / Silent Meter Detection
            </h2>
          </div>
          <label className="inline-flex items-center gap-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg px-2.5 py-1.5">
            <span>Stale after</span>
            <input
              type="number"
              min={1}
              max={720}
              value={staleHours}
              onChange={(e) => setStaleHours(Math.max(1, Math.min(720, Number(e.target.value) || 24)))}
              className="w-14 bg-white border border-[#d9e2dc] rounded px-1 py-0.5 font-mono-tabular text-center"
            />
            <span>h</span>
          </label>
        </div>

        {heartbeats.length === 0 ? (
          <div className="text-xs text-[#52635b] bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg p-4">
            No registered smart meters yet. Issue a device token above to start heartbeat tracking.
          </div>
        ) : (
          <div className="space-y-2">
            {staleCount > 0 && (
              <div className="text-xs font-semibold text-[#9c6b12] bg-[#fef9e7] border border-[#e6ad3a]/70 rounded-lg px-3 py-2 inline-flex items-center gap-2">
                <WifiOff className="w-4 h-4" />
                {staleCount} active meter(s) have not reported within {staleHours}h.
              </div>
            )}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {heartbeats.map(({ device, state, ageHours }) => (
                <div key={device.deviceId} className="border border-[#d9e2dc] rounded-lg p-3 bg-[#f6f8f5] text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular font-bold text-[#10201a] truncate">{device.deviceId}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        state === 'online'
                          ? 'bg-[#eef6f1] text-[#1b4d3a]'
                          : state === 'revoked'
                            ? 'bg-[#e2e8f0] text-[#475569]'
                            : 'bg-[#fee2e2] text-[#a63d32]'
                      }`}
                    >
                      {state}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#52635b] truncate">{device.label}</div>
                  <div className="font-mono-tabular text-[10px] text-[#52635b]">
                    {state === 'never'
                      ? 'Awaiting first heartbeat'
                      : ageHours !== null
                        ? `Last seen ${ageHours}h ago`
                        : 'Token revoked'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Protocol Gateway Templates + Payload Replay */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#10201a] inline-flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#1b4d3a]" /> Protocol Gateway Templates
            </h2>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#10201a] text-[#facc15] text-[11px] font-bold cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="flex gap-1.5">
            {([
              ['esp32', 'ESP32 C++'],
              ['nodered', 'Node-RED JSON'],
              ['modbus_py', 'Modbus Python'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTemplate(id)}
                className={`px-3 py-1.5 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                  template === id
                    ? 'bg-[#1b4d3a] text-[#facc15] border-[#1b4d3a]'
                    : 'bg-[#f6f8f5] text-[#10201a] border-[#d9e2dc]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <pre className="p-3 rounded-lg bg-[#10201a] text-[#e2f2e9] text-[11px] overflow-x-auto max-h-64 leading-relaxed font-mono-tabular">
            {snippet}
          </pre>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#10201a] inline-flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#145b68]" /> Payload Schema Replay Tester
          </h2>
          <textarea
            value={samplePayload}
            onChange={(e) => setSamplePayload(e.target.value)}
            rows={10}
            className="w-full p-3 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-[11px] font-mono-tabular text-[#10201a]"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleDryRunValidate}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] cursor-pointer"
            >
              Validate Ingestion Schema
            </button>
            <span className="text-[11px] text-[#52635b]">POST /api/ingest-meter</span>
          </div>
          {validationResult && (
            <div
              className={`rounded-lg px-3 py-2 text-xs font-medium border ${
                validationResult.ok
                  ? 'bg-[#eef6f1] border-[#b9d7c5] text-[#1b4d3a]'
                  : 'bg-[#fee2e2] border-[#fca5a5] text-[#a63d32]'
              }`}
            >
              {validationResult.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
