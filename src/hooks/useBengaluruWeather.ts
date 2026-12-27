import { useCallback, useEffect, useState } from 'react';
import { ABBS_CAMPUS_CENTER } from '../lib/campusGeo';

export interface DailyForecastPoint {
  date: string;
  label: string;
  tempMax: number;
  tempMin: number;
  rainMm: number;
  rainProbPct: number;
  weatherCode: number;
}

export interface BengaluruWeatherData {
  temperatureC: number;
  apparentTempC: number;
  humidityPct: number;
  windKph: number;
  cloudCoverPct: number;
  precipitationMm: number;
  shortwaveRadiationWm2: number;
  weatherCode: number;
  conditionLabel: string;
  fetchedAt: string;
  todayRainMm: number;
  todayMaxC: number;
  todayMinC: number;
  daily: DailyForecastPoint[];
}

export function describeWmoWeatherCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code === 1) return 'Mainly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Light drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code === 66 || code === 67) return 'Freezing rain';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Variable clouds';
}

export function useBengaluruWeather() {
  const [data, setData] = useState<BengaluruWeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchWeather = useCallback(async () => {
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${ABBS_CAMPUS_CENTER.lat}` +
        `&longitude=${ABBS_CAMPUS_CENTER.lng}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,wind_speed_10m,shortwave_radiation` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max` +
        `&timezone=Asia%2FKolkata&forecast_days=5`;

      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`Weather service returned HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          apparent_temperature?: number;
          precipitation?: number;
          weather_code?: number;
          cloud_cover?: number;
          wind_speed_10m?: number;
          shortwave_radiation?: number;
        };
        daily?: {
          time?: string[];
          weather_code?: number[];
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
          precipitation_sum?: number[];
          precipitation_probability_max?: number[];
        };
      };

      const cur = json.current;
      if (!cur || typeof cur.temperature_2m !== 'number') {
        throw new Error('Incomplete weather response');
      }

      const times = json.daily?.time ?? [];
      const daily: DailyForecastPoint[] = times.map((date, idx) => {
        const d = new Date(`${date}T12:00:00+05:30`);
        const label =
          idx === 0
            ? 'Today'
            : d.toLocaleDateString('en-IN', { weekday: 'short' });
        return {
          date,
          label,
          tempMax: Math.round(json.daily?.temperature_2m_max?.[idx] ?? cur.temperature_2m ?? 0),
          tempMin: Math.round(json.daily?.temperature_2m_min?.[idx] ?? cur.temperature_2m ?? 0),
          rainMm: Number((json.daily?.precipitation_sum?.[idx] ?? 0).toFixed(1)),
          rainProbPct: Math.round(json.daily?.precipitation_probability_max?.[idx] ?? 0),
          weatherCode: json.daily?.weather_code?.[idx] ?? 0,
        };
      });

      const weatherCode = cur.weather_code ?? 0;
      setData({
        temperatureC: Number(cur.temperature_2m.toFixed(1)),
        apparentTempC: Number((cur.apparent_temperature ?? cur.temperature_2m).toFixed(1)),
        humidityPct: Math.round(cur.relative_humidity_2m ?? 0),
        windKph: Number((cur.wind_speed_10m ?? 0).toFixed(1)),
        cloudCoverPct: Math.round(cur.cloud_cover ?? 0),
        precipitationMm: Number((cur.precipitation ?? 0).toFixed(1)),
        shortwaveRadiationWm2: Math.round(cur.shortwave_radiation ?? 0),
        weatherCode,
        conditionLabel: describeWmoWeatherCode(weatherCode),
        fetchedAt: new Date().toISOString(),
        todayRainMm: daily[0]?.rainMm ?? 0,
        todayMaxC: daily[0]?.tempMax ?? Math.round(cur.temperature_2m),
        todayMinC: daily[0]?.tempMin ?? Math.round(cur.temperature_2m),
        daily,
      });
    } catch (err) {
      setError(
        err instanceof Error && err.name === 'AbortError'
          ? 'Weather request timed out — check network connection.'
          : 'Live Bengaluru weather is temporarily unavailable offline.'
      );
    } finally {
      window.clearTimeout(timeout);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchWeather();
  }, [fetchWeather]);

  return { data, loading, error, refresh: fetchWeather };
}
