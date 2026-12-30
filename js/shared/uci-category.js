// @ts-check
import { getLang } from '../i18n.js';
import { femaleMark } from './race-name.js';

// ── Badge de categoría UCI (color por tier) ──────────────────────
/**
 * @param {string|null|undefined} uci
 * @param {boolean} [isFemale]
 */
export function categoryBadge(uci, isFemale) {
  const WT  = ['1.UWT','2.UWT','1.WWT','2.WWT'];
  const PRO = ['1.Pro','2.Pro','1.1','2.1'];
  const WC  = ['WC','JO','CC','JC','JR'];
  const MINOR = ['1.2','2.2','1.2U','2.2U'];
  const cls = !uci                ? null
            : WC.includes(uci)    ? 'wc'
            : WT.includes(uci)    ? 'wt'
            : PRO.includes(uci)   ? 'pro'
            : MINOR.includes(uci) ? '2'
            : '1';
  const uciBadge  = cls ? `<span class="badge badge--${cls}">${uci}</span>` : '';
  // La categoría WWT ya indica que la prueba es femenina.
  const genBadge  = isFemale && !/WWT$/.test(uci || '') ? femaleMark() : '';
  return uciBadge + genBadge;
}

// ── Nombre legible de la categoría UCI ──────────────────────────
// Las siglas sin contexto (CC, WC) se escriben completas en las cabeceras;
// las clases numéricas (2.2, 1.Pro) se leen con el prefijo UCI.
const UCI_CATEGORY_NAMES = {
  es: { CC: 'Campeonato continental', WC: 'Campeonato del mundo', NC: 'Campeonato nacional',
        JO: 'Juegos Olímpicos', JC: 'Juegos continentales', JR: 'Juegos regionales',
        UWT: 'UCI WorldTour', WWT: 'UCI Women\u2019s WorldTour', Pro: 'UCI ProSeries' },
  en: { CC: 'Continental Championships', WC: 'World Championships', NC: 'National Championships',
        JO: 'Olympic Games', JC: 'Continental Games', JR: 'Regional Games',
        UWT: 'UCI WorldTour', WWT: 'UCI Women\u2019s WorldTour', Pro: 'UCI ProSeries' },
};
/** @param {string|null|undefined} uci */
export function uciCategoryName(uci) {
  if (!uci) return '';
  const names = UCI_CATEGORY_NAMES[getLang()] || UCI_CATEGORY_NAMES.es;
  if (names[uci]) return names[uci];
  const tier = uci.split('.')[1];
  if (names[tier]) return names[tier];
  return /^\d\./.test(uci) ? `UCI ${uci}` : uci;
}
