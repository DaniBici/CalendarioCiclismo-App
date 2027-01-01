import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VIDEO_THUMBNAIL,
  STAGE_DESC_FALLBACK_EN,
  STAGE_DESC_FALLBACK_ES,
  buildVideoObject,
  cxVideoObjects,
  stageDescriptionTail,
  stageVideoObjects,
  videoFeedObjects,
  videosJsonLdPayload,
} from '../shared/video-schema.js';
import { entidadSameAs } from '../../tools/publicacion/familia-equipos.mjs';

const ROOT = resolve(import.meta.dirname, '../..');

function extractJsonLdBlocks(relativePath) {
  const html = readFileSync(resolve(ROOT, relativePath), 'utf8');
  const matches = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  return matches.map(m => JSON.parse(m[1]));
}

describe('grafo de entidades en portada y about (ES y EN)', () => {
  const files = ['index.html', 'en/index.html', 'about/index.html', 'en/about/index.html'];

  for (const file of files) {
    it(`${file} conecta Organization, Person y sameAs reales con @id compartido`, () => {
      const blocks = extractJsonLdBlocks(file);
      expect(blocks.length).toBeGreaterThanOrEqual(1);
      const nodes = blocks.flatMap(b => (Array.isArray(b['@graph']) ? b['@graph'] : [b]));
      const org = nodes.find(n => n['@type'] === 'Organization');
      const person = nodes.find(n => n['@type'] === 'Person');
      expect(org?.['@id']).toBe('https://calendariociclismo.app/#organization');
      expect(org?.founder).toEqual({ '@id': 'https://calendariociclismo.app/about/#dani-sanchez' });
      expect(org?.sameAs).toEqual([
        'https://x.com/CalCiclismo',
        'https://apps.apple.com/es/app/calendario-ciclismo/id6761902611',
        'https://play.google.com/store/apps/details?id=app.calendariociclismo.android',
      ]);
      expect(person?.['@id']).toBe('https://calendariociclismo.app/about/#dani-sanchez');
      expect(person?.name).toBe('Dani Sánchez');
      expect(person?.sameAs).toEqual([
        'https://x.com/danibvo_',
        'https://linkedin.com/in/danibvo',
        'https://danisanchez.info',
      ]);
    });
  }

  it('index.html y en/index.html enlazan WebSite con publisher/author', () => {
    for (const [file, lang] of [['index.html', 'es'], ['en/index.html', 'en']]) {
      const [graphDoc] = extractJsonLdBlocks(file);
      const site = graphDoc['@graph'].find(n => n['@type'] === 'WebSite');
      expect(site?.inLanguage).toBe(lang);
      expect(site?.publisher).toEqual({ '@id': 'https://calendariociclismo.app/#organization' });
      expect(site?.author).toEqual({ '@id': 'https://calendariociclismo.app/about/#dani-sanchez' });
    }
  });
});

describe('entidadSameAs para SportsTeam y Person', () => {
  it('extrae Wikidata desde profileSource ignorando fuentes de terceros', () => {
    expect(entidadSameAs({
      profileSource: {
        external: 'https://stats.example.invalid/rider/tadej-pogacar',
        wikidata: 'https://www.wikidata.org/wiki/Q26921401',
        nested: { url: 'http://www.wikidata.org/wiki/Q26921401' },
      },
    })).toEqual(['https://www.wikidata.org/wiki/Q26921401']);
  });

  it('acepta websiteUrl, redes sociales y wikidataId explícitos y devuelve vacío si no hay datos', () => {
    expect(entidadSameAs({
      websiteUrl: 'https://movistarteam.com',
      instagramUrl: 'https://www.instagram.com/movistar_team/',
      xUrl: 'https://x.com/Movistar_Team',
      tiktokUrl: 'https://www.tiktok.com/@movistarteam',
      wikidataId: 'Q505832',
    })).toEqual([
      'https://movistarteam.com',
      'https://www.instagram.com/movistar_team/',
      'https://x.com/Movistar_Team',
      'https://www.tiktok.com/@movistarteam',
      'https://www.wikidata.org/wiki/Q505832',
    ]);
    expect(entidadSameAs({ name: 'Sin URLs' })).toEqual([]);
  });
});

describe('respuesta directa en descripciones de jornada', () => {
  const rd = {
    neutralStartTimeUtc: '2026-07-04T11:30:00Z',
    estimatedFinishTimeUtc: '2026-07-04T15:15:00Z',
    isRestDay: false,
    isCancelledDay: false,
  };
  const broadcasts = [
    { id: 'b3', channel: 'Eurosport', country: 'EUROPA', sortOrder: 2 },
    { id: 'b1', channel: 'Teledeporte', country: 'ES', sortOrder: 1 },
    { id: 'b4', channel: 'Sporza', country: 'BE', sortOrder: 0 },
    { id: 'b2', channel: 'Eurosport', country: 'ES', sortOrder: 3 },
    { id: 'b5', channel: 'HBO Max', country: 'ALL', sortOrder: 4 },
    { id: 'b6', channel: 'RTVE Play', country: 'ES', sortOrder: 5 },
  ];

  it('emite horario peninsular y hasta 3 cadenas españolas deduplicadas en ES', () => {
    expect(stageDescriptionTail({ rd, race: {}, broadcasts, lang: 'es' }))
      .toBe('Salida 13:30, meta ~17:15 (hora peninsular). TV en España: Teledeporte, Eurosport, HBO Max.');
  });

  it('emite horario GMT en EN y respalda con texto genérico si faltan datos o está cancelada', () => {
    expect(stageDescriptionTail({ rd, race: {}, broadcasts, lang: 'en' }))
      .toBe('Start 11:30 GMT, finish ~15:15 GMT. Route, profile and TV.');
    expect(stageDescriptionTail({ rd: { ...rd, isCancelledDay: true }, race: {}, broadcasts, lang: 'es' }))
      .toBe(STAGE_DESC_FALLBACK_ES);
    expect(stageDescriptionTail({ rd: {}, race: {}, broadcasts: [], lang: 'en' }))
      .toBe(STAGE_DESC_FALLBACK_EN);
  });
});

describe('marcado JSON-LD VideoObject', () => {
  it('genera embedUrl y miniatura de YouTube solo si es insertable', () => {
    const embeddable = buildVideoObject({
      name: 'Tour 2026 - Etapa 1: Resumen',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      embeddable: true,
      dateKey: '2026-07-04',
      channel: 'Eurosport',
    });
    expect(embeddable).toMatchObject({
      '@type': 'VideoObject',
      embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
      thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      uploadDate: '2026-07-04T12:00:00Z',
      publisher: { '@type': 'Organization', name: 'Eurosport' },
    });

    const nonEmbeddable = buildVideoObject({
      name: 'Resumen externo',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      embeddable: false,
      dateKey: '2026-07-04',
    });
    expect(nonEmbeddable).not.toHaveProperty('embedUrl');

    const nonYt = buildVideoObject({
      name: 'Vídeo RTVE',
      url: 'https://www.rtve.es/play/videos/ciclismo/etapa-1/',
    });
    expect(nonYt?.thumbnailUrl).toBe(DEFAULT_VIDEO_THUMBNAIL);
    expect(nonYt).not.toHaveProperty('embedUrl');
  });

  it('alinea stageVideoObjects, cxVideoObjects y videoFeedObjects con deduplicación', () => {
    const stageVos = stageVideoObjects({
      rd: { stageNumber: 1, dateKey: '2026-07-04' },
      race: { name: 'Tour de Francia', year: 2026, raceFormat: 'stage_race' },
      videos: [
        { id: 'v1', kind: 'summary', title: 'Resumen oficial', url: 'https://youtu.be/aaaaaaaaaaa', channel: 'Eurosport', sortOrder: 1, updatedAt: '2026-07-04T17:00:00Z' },
        { id: 'v2', kind: 'summary', title: 'Duplicado', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', sortOrder: 2 },
      ],
      lang: 'es',
    });
    expect(stageVos).toHaveLength(1);
    expect(stageVos[0].name).toBe('Tour de Francia 2026 - Etapa 1: Resumen oficial');
    expect(stageVos[0].uploadDate).toBe('2026-07-04T17:00:00Z');
    expect(videosJsonLdPayload(stageVos)).toMatchObject({ '@context': 'https://schema.org', '@type': 'VideoObject' });

    const cxVos = cxVideoObjects({
      race: { name: 'Gavere', dateKey: '2026-12-26' },
      videos: [
        { url: 'https://youtu.be/bbbbbbbbbbb', title: 'Carrera élite', channel: 'UCI' },
        { url: 'https://youtu.be/ccccccccccc', fullRace: true, channel: 'Sporza' },
      ],
      lang: 'es',
    });
    expect(cxVos).toHaveLength(2);
    expect(videosJsonLdPayload(cxVos)).toMatchObject({ '@context': 'https://schema.org', '@graph': expect.any(Array) });

    const feedVos = videoFeedObjects({
      days: [{
        date: '2026-12-26',
        entries: [{
          discipline: 'cx',
          race: { name: 'Gavere' },
          videos: [{ url: 'https://youtu.be/bbbbbbbbbbb', title: 'Resumen élite', channel: 'UCI' }],
        }],
      }],
      lang: 'es',
    });
    expect(feedVos).toHaveLength(1);
    expect(feedVos[0].name).toBe('Gavere: Resumen élite');
  });
});
