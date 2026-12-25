// @ts-check
import { t, getLang } from '../i18n.js';
import { SEP } from './html.js';

// TYPE_LABELS: proxy que devuelve la etiqueta en el idioma activo
export const TYPE_LABELS = new Proxy({}, {
  get(_, /** @type {string} */ key) { return t(`types.${key}`) || key; },
});

// ── Orden y ranking UCI ──────────────────────────────────────────
/**
 * @param {number|string|null|undefined} n
 * @param {string|null} [suffix]
 */
export function stageLabel(n, suffix, isFinal = false) {
  const finalStr = isFinal ? ' (Final)' : '';
  if (n === 0 || n === '0') return t('stage.prologue') + (suffix ? ` ${suffix}` : '') + finalStr;
  return n ? `${t('stage.stage')} ${n}${suffix || ''}${finalStr}` : '';
}

// ── Tipo de etapa ────────────────────────────────────────────────
function typeLabel(t) { return TYPE_LABELS[t] || t || ''; }

// El tipo es un dato fijo de la jornada: texto en seminegrita con el color de
// su terreno, nunca un distintivo.
const TYPE_COLOR = {
  flat: 'flat', cobbles: 'cobbles',
  rolling: 'rolling',
  cotas: 'cotas',
  medium_mountain: 'medium', monopuerto: 'high',
  high_mountain: 'high', summit_finish: 'high', uphill_finish: 'uphill',
  itt: 'chrono', ttt: 'chrono', chrono_climb: 'chrono',
  sterrato: 'sterra', ribinou: 'sterra',
};

function typeText(type) {
  const cls = TYPE_COLOR[type];
  return cls ? `<span class="stage-type stage-type--${cls}">${typeLabel(type)}</span>` : '';
}

/**
 * Tipo de etapa como texto de color; dos tipos, unidos por el separador.
 * @param {string|null|undefined} primary
 * @param {string|null} [secondary]
 * @param {string|null} [countryCode]
 */
export function stageTypesHtml(primary, secondary, countryCode) {
  let parts;
  if (primary === 'sterrato' && countryCode?.toUpperCase() === 'FR') parts = [typeText('ribinou')];
  else if (primary === 'flat' && secondary === 'summit_finish') parts = [typeText('monopuerto')];
  else if (primary === 'itt' && (secondary === 'chrono_climb' || secondary === 'summit_finish')) parts = [typeText('chrono_climb')];
  else parts = [typeText(primary), secondary ? typeText(secondary) : ''];
  const html = parts.filter(Boolean).join(SEP);
  return html ? `<span class="stage-types">${html}</span>` : '';
}

// ── Localidad de salida/llegada según idioma ─────────────────────
// field: 'startLocation' | 'finishLocation'
/**
 * @param {RaceDay|null|undefined} rd
 * @param {'startLocation'|'finishLocation'} field
 */
export function rdLocation(rd, field) {
  if (!rd) return '';
  const enField = field + 'En';
  if (getLang() === 'en' && rd[enField]) return rd[enField];
  return rd[field] || '';
}
