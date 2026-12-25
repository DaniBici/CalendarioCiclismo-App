// @ts-check
import { t } from '../i18n.js';
import { esc } from './html.js';

// ── Helpers de hora ──────────────────────────────────────────────
// Convierte segundos Unix o ISO string a un objeto {seconds, toDate}
// para compatibilidad con el código que usa .seconds y .toDate()
export function formatTime(ts) {
  if (!ts) return null;
  const d = typeof ts === 'string' ? new Date(ts) : (ts.toDate ? ts.toDate() : new Date(ts));
  return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
}

// Formateadores de formatTimeUser por zona: equivalen a toLocaleTimeString
// ('es-ES', hora y minutos) y a toLocaleString('en-US') con esa zona, sin
// crear uno nuevo en cada llamada (cada hora de cada página, también en el
// build).
const _timeFormatters = new Map();
function _timeFormatter(kind, timeZone) {
  const key = `${kind}|${timeZone}`;
  let formatter = _timeFormatters.get(key);
  if (!formatter) {
    formatter = kind === 'time'
      ? new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone })
      : kind === 'date'
        ? new Intl.DateTimeFormat('en-US', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone })
        : new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', timeZone });
    _timeFormatters.set(key, formatter);
  }
  return formatter;
}

// Fecha AAAA-MM-DD de un instante en una zona.
function _dateKeyIn(d, timeZone) {
  const p = Object.fromEntries(_timeFormatter('date', timeZone).formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// Abreviatura del día de la semana («sáb.», «Sat») de una fecha AAAA-MM-DD.
function _weekdayAbbr(dateKey) {
  return t('days.abbr')[new Date(`${dateKey}T12:00:00Z`).getUTCDay()];
}

// Hora de la zona del visitante; si difiere de Madrid, `tooltip` lleva la de
// Madrid. Con `dateKey` (fecha en que aparece la jornada), `day` es la
// abreviatura del día cuando la hora, en la zona del visitante, cae en otra
// fecha (salida de Asia u Oceanía la víspera en Europa, llegada pasada la
// medianoche).
export function formatTimeUser(ts, dateKey = null) {
  if (!ts) return null;
  const d = typeof ts === 'string' ? new Date(ts) : (ts.toDate ? ts.toDate() : new Date(ts));
  const invalid = Number.isNaN(d.getTime());
  const userTZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Fecha inválida: Intl.DateTimeFormat#format lanza; toLocale* devuelve «Invalid Date».
  const time = timeZone => (invalid ? d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone }) : _timeFormatter('time', timeZone).format(d));
  const wall = timeZone => new Date(invalid ? d.toLocaleString('en-US', { timeZone }) : _timeFormatter('wall', timeZone).format(d)).getTime();
  // Día solo en la zona del visitante, frente a la fecha en que aparece la jornada.
  const withDay = () => {
    if (!dateKey) return {};
    if (invalid) return { day: null };
    const key = _dateKeyIn(d, userTZ);
    return { day: key === dateKey ? null : _weekdayAbbr(key) };
  };
  const madridStr = time('Europe/Madrid');
  if (Math.round((wall(userTZ) - wall('Europe/Madrid')) / 60000) === 0) return { display: madridStr, tooltip: null, ...withDay() };
  return { display: time(userTZ), tooltip: madridStr, ...withDay() };
}

// Línea «(sáb.)» bajo una hora de los bloques de horario, dentro de
// .route-block__place para que comparta su tooltip.
export function routeBlockDayHtml(tu) {
  return tu?.day ? `<div class="route-block__day">(${esc(tu.day)})</div>` : '';
}

// Hora de formatTimeUser con el día entre paréntesis cuando es otra fecha, en
// una sola línea («22:45 (sáb.)»).
export function timeWithDay(tu) {
  if (!tu?.display) return null;
  return tu.day ? `${tu.display} (${tu.day})` : tu.display;
}

// Etiquetas de salida/meta de una jornada: en CRI/CRE ("salida neutralizada"/
// "llegada prevista" no tienen sentido — cada corredor/equipo sale y llega en
// un momento distinto) se sustituyen por "salida 1º corredor/equipo" y
// "meta último corredor/equipo". `rd` necesita `primaryType`; `race` (opcional)
// aporta el género para la variante femenina de corredor.
/**
 * @param {RaceDay} rd
 * @param {Race|null} [race]
 */
export function startFinishLabels(rd, race) {
  const isITT = rd.primaryType === 'itt';
  const isTTT = rd.primaryType === 'ttt';
  const fem   = race?.gender === 'female';
  const startLabel  = isITT ? (fem ? t('stage.startFirstRiderF') : t('stage.startFirstRider'))
                     : isTTT ? t('stage.startFirstTeam')
                     : t('stage.neutralStart');
  const finishLabel = isITT ? (fem ? t('stage.finishLastRiderF') : t('stage.finishLastRider'))
                     : isTTT ? t('stage.finishLastTeam')
                     : t('stage.estimatedFinish');
  return { startLabel, finishLabel };
}
