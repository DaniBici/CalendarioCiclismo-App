import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createMetClient, normalizeForecast, userAgent } from '../weather/met-client.mjs';

// Respuesta real de Locationforecast 2.0 (complete) para Waregem, 2026-12-12; paso horario hasta
// 2026-12-14T23:00Z y de 6 horas después.
const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/met-locationforecast-waregem.json', import.meta.url), 'utf8'));

describe('MET Norway', () => {
  it('convierte m/s a km/h y distingue los pasos de 1 y 6 horas', () => {
    const { issuedAt, series } = normalizeForecast(FIXTURE);
    expect(issuedAt).toBe('2026-12-12T11:21:15Z');
    expect(series[0]).toMatchObject({ stepHours: 1, tempC: 4.8, windKmh: 11.9, windFromDeg: 191.8, symbol: 'fair_day' });
    expect(series[59].stepHours).toBe(1);
    expect(series[60]).toMatchObject({ timeUtc: '2026-12-15T00:00:00Z', stepHours: 6, symbol: 'cloudy' });
  });

  it('compone el User-Agent con el contacto solo si existe', () => {
    expect(userAgent({})).toBe('calendariociclismo-bot/1.0 (+https://calendariociclismo.app)');
    expect(userAgent({ MET_CONTACT: 'a@b.es' })).toBe('calendariociclismo-bot/1.0 (+https://calendariociclismo.app; contacto: a@b.es)');
  });

  it('pide con 4 decimales, usa If-Modified-Since y reutiliza la caché ante un 304', async () => {
    const calls = [];
    const fetchImpl = async (url, { headers }) => {
      calls.push({ url: String(url), headers });
      return calls.length === 1
        ? { status: 503, headers: new Headers() }
        : { status: 304, headers: new Headers({ expires: new Date(Date.now() + 1800_000).toUTCString() }) };
    };
    const client = createMetClient({ env: {}, fetchImpl, sleep: async () => {} });
    const cache = { lastModified: 'Sat, 12 Dec 2026 12:17:43 GMT', expires: 0, json: FIXTURE };
    const out = await client.fetchForecast({ lat: 50.885812345, lon: 3.424712345, altitude: 20.4 }, cache);
    expect(out.status).toBe('not_modified');
    expect(out.json).toBe(FIXTURE);
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toContain('lat=50.8858&lon=3.4247&altitude=20');
    expect(calls[1].headers['If-Modified-Since']).toBe(cache.lastModified);
  });
});
