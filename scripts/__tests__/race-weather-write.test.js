import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { normalizeForecast } from '../weather/met-client.mjs';
import { summarizeRace, writeRaceWeather } from '../weather/race-summary.mjs';

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/met-locationforecast-waregem.json', import.meta.url), 'utf8'));

// Base mínima en memoria: una fila por jornada con su huella.
function fakeDb() {
  const rows = new Map();
  const writes = [];
  const query = async (sql, params) => {
    if (sql.startsWith('SELECT')) { const r = rows.get(params[0]); return { rows: r ? [r] : [] }; }
    writes.push(params[0]);
    rows.set(params[0], { responseDigest: params[7], status: params[3] });
    return { rows: [] };
  };
  return { query, writes };
}

describe('escritura de race_weather', () => {
  const { series } = normalizeForecast(FIXTURE);
  const base = () => ({
    raceDayId: 'rd-1', windowStartUtc: '2026-12-13T10:40:00.000Z', windowEndUtc: '2026-12-13T16:10:00.000Z',
    forecastIssuedAt: '2026-12-12T11:21:15Z', inputDigest: 'x', status: 'forecast',
    summary: summarizeRace({ startUtc: '2026-12-13T10:40:00Z', finishUtc: '2026-12-13T16:10:00Z', startSeries: series }),
  });

  it('no repite la escritura si el resumen no cambia y la rehace si cambia', async () => {
    const db = fakeDb();
    expect(await writeRaceWeather(db.query, base())).toBe('inserted');
    expect(await writeRaceWeather(db.query, { ...base(), forecastIssuedAt: '2026-12-12T17:00:00Z' })).toBe('unchanged');
    const changed = base();
    changed.summary = { ...changed.summary, tempC: changed.summary.tempC + 1 };
    expect(await writeRaceWeather(db.query, changed)).toBe('updated');
    expect(db.writes).toHaveLength(2);
    // La capa del mapa cambia sin que cambie el resumen: también se reescribe.
    const layer = { segments: { v: 1, mountain: false, itt: false, stripes: [] }, points: { v: 1, markers: [], arrows: [] } };
    expect(await writeRaceWeather(db.query, { ...changed, ...layer })).toBe('updated');
    expect(await writeRaceWeather(db.query, { ...changed, ...layer })).toBe('unchanged');
  });

  it('no reescribe una fila final', async () => {
    const db = fakeDb();
    await writeRaceWeather(db.query, { ...base(), status: 'final' });
    const changed = base();
    changed.summary = { ...changed.summary, tempC: 99 };
    expect(await writeRaceWeather(db.query, changed)).toBe('unchanged');
  });
});
