"""Comprueba el sitemap real con filas locales, sin consultar la base de datos."""
import os
from datetime import date
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from xml.etree import ElementTree as ET

import gen_sitemap


class SitemapTest(unittest.TestCase):
    def test_bilingual_catalog_and_sector_results_have_entries(self):
        day = {'id': 'day-a', 'raceId': 'race-1', 'slug': 'vuelta-etapa-1a',
               'slugEn': 'tour-stage-1a', 'stageNumber': 1, 'dateKey': '2026-09-24',
               'neutralStartTimeUtc': '2026-09-24T08:00:00Z', 'updatedAt': '2026-09-24',
               'elevationProfile': {'points': [[0, 0], [1, 1]]}, 'routeGpxUrl': 'https://example.com/a.gpx'}
        day_b = {**day, 'id': 'day-b', 'slug': 'vuelta-etapa-1b', 'slugEn': 'tour-stage-1b',
                 'neutralStartTimeUtc': '2026-09-24T14:00:00Z'}
        race = {'id': 'race-1', 'slug': 'vuelta', 'slugEn': 'tour', 'name': 'Vuelta',
                'nameEn': 'Tour', 'year': 2026, 'raceFormat': 'stage_race',
                'startDate': '2026-09-24', 'endDate': '2026-09-25'}
        archived = {**race, 'id': 'race-2025', 'slug': 'vuelta-2025', 'slugEn': 'tour-2025',
                    'year': 2025, 'startDate': '2024-10-25', 'endDate': '2024-10-26'}
        archived_day = {**day, 'id': 'day-2025', 'raceId': 'race-2025', 'slug': 'vuelta-2025-etapa-1',
                        'slugEn': 'tour-2025-stage-1', 'dateKey': '2024-10-25'}

        def rows(path):
            if path.startswith('races?'): return [race, archived]
            if path.startswith('race_days?') and 'startOrderImportedAt' in path:
                return [{**archived_day, 'startOrderImportedAt': '2024-10-24'}]
            if path.startswith('race_days?'): return [day, day_b, archived_day]
            if path.startswith('startlist_teams?'): return [{'raceId': 'race-2025'}]
            if path.startswith('race_uci_stages?'):
                return [{'raceId': 'race-1', 'raceDayId': 'day-a', 'stageNumber': 1},
                        {'raceId': 'race-1', 'raceDayId': 'day-b', 'stageNumber': 1},
                        {'raceId': 'race-2025', 'raceDayId': 'day-2025', 'stageNumber': 1}]
            return []

        with TemporaryDirectory() as directory, patch.object(gen_sitemap, 'supabase_get', rows), \
                patch.object(gen_sitemap, 'today', '2026-09-24'), \
                patch.object(gen_sitemap, 'today_d', date(2026, 9, 24)), \
                patch.object(gen_sitemap, 'cx_race_in_season', lambda _: True), \
                patch.object(gen_sitemap, 'fetch_teams_scope',
                             lambda: {'teams': [{'slug': 'movistar-team-2027'}], 'riders': ['mas-enric', 'Mal/id']}):
            old = os.getcwd()
            try:
                os.chdir(directory)
                gen_sitemap.generate_full()
                ns = {'s': 'http://www.sitemaps.org/schemas/sitemap/0.9',
                      'x': 'http://www.w3.org/1999/xhtml'}
                index = ET.parse('sitemap.xml').getroot()
                self.assertEqual(index.tag, '{http://www.sitemaps.org/schemas/sitemap/0.9}sitemapindex')
                urlset = ET.parse('sitemap-1.xml').getroot()
                by_loc = {node.findtext('s:loc', namespaces=ns): node for node in urlset}
                for suffix in ('1a', '1b'):
                    self.assertIn(f'https://calendariociclismo.app/resultados/vuelta/etapa-{suffix}/', by_loc)
                    self.assertIn(f'https://calendariociclismo.app/en/results/tour/stage-{suffix}/', by_loc)
                es = by_loc['https://calendariociclismo.app/jornada/vuelta-etapa-1a/']
                en = by_loc['https://calendariociclismo.app/en/stage/tour-stage-1a/']
                self.assertEqual([link.attrib['href'] for link in es.findall('x:link', ns)],
                                 [link.attrib['href'] for link in en.findall('x:link', ns)])
                self.assertEqual([loc for loc in by_loc if '2025' in loc], [])
                for es_url, en_url in (('equipos/', 'en/teams/'), ('equipos/movistar-team-2027/', 'en/teams/movistar-team-2027/'),
                                       ('corredores/mas-enric/', 'en/riders/mas-enric/')):
                    es = by_loc[f'https://calendariociclismo.app/{es_url}']
                    self.assertIn(f'https://calendariociclismo.app/{en_url}',
                                  [link.attrib['href'] for link in es.findall('x:link', ns)])
                self.assertEqual([loc for loc in by_loc if 'Mal' in loc], [])
            finally:
                os.chdir(old)

    def test_startlist_and_results_listed_only_when_populated(self):
        def race(rid, **extra):
            return {'id': rid, 'slug': rid, 'slugEn': rid + '-en', 'name': rid, 'nameEn': rid, 'year': 2027,
                    'raceFormat': 'one_day', 'startDate': '2027-01-20', 'endDate': '2027-01-20', **extra}

        races = [
            race('proxima'),
            race('cancelada-sin-res', isCancelled=True),
            race('solo-resultados', resultsOnly=True),
            race('con-lista', startDate='2027-01-19', endDate='2027-01-19'),
            race('vuelta-activa', raceFormat='stage_race', startDate='2027-01-19', endDate='2027-01-21'),
        ]
        days = [
            {'id': 'd-proxima', 'raceId': 'proxima', 'slug': 'j-proxima', 'slugEn': 'j-proxima-en', 'dateKey': '2027-01-20'},
            {'id': 'd-cancelada', 'raceId': 'cancelada-sin-res', 'slug': 'j-cancelada', 'slugEn': 'j-cancelada-en',
             'dateKey': '2027-01-20', 'isCancelledDay': True},
            {'id': 'd-solo', 'raceId': 'solo-resultados', 'slug': 'j-solo', 'slugEn': 'j-solo-en', 'dateKey': '2027-01-20'},
            {'id': 'd-lista', 'raceId': 'con-lista', 'slug': 'j-lista', 'slugEn': 'j-lista-en', 'dateKey': '2027-01-19'},
            {'id': 'd-v1', 'raceId': 'vuelta-activa', 'slug': 'v-e1', 'slugEn': 'v-s1', 'stageNumber': 1, 'dateKey': '2027-01-19'},
            {'id': 'd-v2', 'raceId': 'vuelta-activa', 'slug': 'v-e2', 'slugEn': 'v-s2', 'stageNumber': 2, 'dateKey': '2027-01-20', 'isCancelledDay': True},
            {'id': 'd-v3', 'raceId': 'vuelta-activa', 'slug': 'v-e3', 'slugEn': 'v-s3', 'stageNumber': 3, 'dateKey': '2027-01-21'},
        ]

        def rows(path):
            if path.startswith('races?'): return races
            if path.startswith('race_days?') and 'startOrderImportedAt' in path: return []
            if path.startswith('race_days?'): return days
            if path.startswith('startlist_teams?'): return [{'raceId': 'con-lista'}]
            if path.startswith('race_uci_stages?'):
                return [{'raceId': 'vuelta-activa', 'raceDayId': 'd-v1', 'stageNumber': 1}]
            return []

        with patch.object(gen_sitemap, 'supabase_get', rows), \
                patch.object(gen_sitemap, 'today', '2027-01-14'):
            sections, _ = gen_sitemap.road_sections(gen_sitemap.fetch_road())

        locs_sl = ' '.join(sections['inscritos'])
        self.assertIn('/inscritos/con-lista/', locs_sl)
        self.assertIn('/en/startlist/con-lista-en/', locs_sl)
        for excluded in ('proxima', 'cancelada-sin-res', 'solo-resultados', 'vuelta-activa'):
            self.assertNotIn(f'/inscritos/{excluded}/', locs_sl)

        locs_res = ' '.join(sections['resultados'])
        # Etapa con resultados reales y etapa cancelada de vuelta con resultados: sí entran.
        self.assertIn('/resultados/vuelta-activa/etapa-1/', locs_res)
        self.assertIn('/en/results/vuelta-activa-en/stage-1/', locs_res)
        self.assertIn('/resultados/vuelta-activa/etapa-2/', locs_res)
        self.assertIn('/en/results/vuelta-activa-en/stage-2/', locs_res)
        # Etapa futura sin resultados ni carrera de un día vacía/cancelada: fuera del sitemap.
        self.assertNotIn('/resultados/vuelta-activa/etapa-3/', locs_res)
        self.assertNotIn('/resultados/proxima/', locs_res)
        self.assertNotIn('/resultados/cancelada-sin-res/', locs_res)


if __name__ == '__main__':
    unittest.main()
