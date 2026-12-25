// @ts-check
import { getLang } from '../i18n.js';

// ── Grupo regional del usuario (por zona horaria) ─────────────────
// Devuelve { group, isEuropean }:
//   - group: el grupo de broadcasts.country que aplica al usuario
//     (ES, PT, FR, BE, NL, IT, DE_AT_CH, UK_IE, SCANDI, EE,
//      LATAM, NORTEAM, ASIAPAC, AFRICA, MENA) o null si no detectable.
//   - isEuropean: true si el usuario está en Europa (cubierto o no por un
//     grupo fino). Determina si ve también EUROPA (pan-europeo).
const _COUNTRY_TZ_MAP = new Map([
  // Europa cubierta por grupo fino
  ['Europe/Madrid', 'ES'], ['Atlantic/Canary', 'ES'], ['Africa/Ceuta', 'ES'],
  ['Europe/Lisbon', 'PT'], ['Atlantic/Azores', 'PT'], ['Atlantic/Madeira', 'PT'],
  ['Europe/Paris', 'FR'], ['Europe/Monaco', 'FR'],
  ['Europe/Brussels', 'BE'],
  ['Europe/Amsterdam', 'NL'],
  ['Europe/Rome', 'IT'], ['Europe/Vatican', 'IT'], ['Europe/San_Marino', 'IT'], ['Europe/Malta', 'IT'],
  ['Europe/Berlin', 'DE_AT_CH'], ['Europe/Busingen', 'DE_AT_CH'],
  ['Europe/Vienna', 'DE_AT_CH'],
  ['Europe/Zurich', 'DE_AT_CH'], ['Europe/Vaduz', 'DE_AT_CH'],
  ['Europe/London', 'UK_IE'], ['Europe/Belfast', 'UK_IE'], ['Europe/Guernsey', 'UK_IE'],
  ['Europe/Jersey', 'UK_IE'], ['Europe/Isle_of_Man', 'UK_IE'], ['Europe/Gibraltar', 'UK_IE'],
  ['Europe/Dublin', 'UK_IE'],
  ['Europe/Copenhagen', 'SCANDI'], ['Atlantic/Faroe', 'SCANDI'],
  ['Europe/Oslo', 'SCANDI'], ['Arctic/Longyearbyen', 'SCANDI'],
  ['Europe/Stockholm', 'SCANDI'],
  ['Europe/Helsinki', 'SCANDI'], ['Europe/Mariehamn', 'SCANDI'],
  ['Atlantic/Reykjavik', 'SCANDI'],
  ['Europe/Warsaw', 'EE'], ['Europe/Prague', 'EE'], ['Europe/Bratislava', 'EE'],
  ['Europe/Ljubljana', 'EE'], ['Europe/Zagreb', 'EE'], ['Europe/Budapest', 'EE'],
  ['Europe/Bucharest', 'EE'], ['Europe/Sofia', 'EE'], ['Europe/Tallinn', 'EE'],
  ['Europe/Riga', 'EE'], ['Europe/Vilnius', 'EE'], ['Europe/Belgrade', 'EE'],
  ['Europe/Sarajevo', 'EE'], ['Europe/Skopje', 'EE'], ['Europe/Podgorica', 'EE'],
  ['Europe/Tirane', 'EE'], ['Europe/Chisinau', 'EE'], ['Europe/Kiev', 'EE'],
  ['Europe/Kyiv', 'EE'], ['Europe/Uzhgorod', 'EE'], ['Europe/Zaporozhye', 'EE'],
  ['Europe/Simferopol', 'EE'], ['Europe/Minsk', 'EE'],
  ['Europe/Athens', 'EE'], ['Asia/Nicosia', 'EE'], ['Europe/Nicosia', 'EE'],
  ['Europe/Istanbul', 'EE'], ['Asia/Istanbul', 'EE'], ['Turkey', 'EE'],
]);

// Mapeo a grupos extracontinentales por prefijo de TZ (más fiable que listar
// todos los TZ de la zona).
/** @param {string} tz */
function _extracontinentalGroup(tz) {
  // América del Norte
  if (tz === 'America/New_York' || tz === 'America/Chicago' || tz === 'America/Denver'
      || tz === 'America/Los_Angeles' || tz === 'America/Phoenix' || tz === 'America/Anchorage'
      || tz === 'America/Adak' || tz === 'America/Toronto' || tz === 'America/Vancouver'
      || tz === 'America/Edmonton' || tz === 'America/Winnipeg' || tz === 'America/Halifax'
      || tz === 'America/St_Johns' || tz === 'America/Detroit' || tz === 'America/Indianapolis'
      || tz === 'America/Boise' || tz === 'America/Juneau' || tz === 'Pacific/Honolulu'
      || tz === 'America/Regina') return 'NORTEAM';
  // América Latina (todo el resto de America/*)
  if (tz.startsWith('America/')) return 'LATAM';
  // MENA: Norte de África + Oriente Medio
  if (tz === 'Africa/Cairo' || tz === 'Africa/Algiers' || tz === 'Africa/Tunis'
      || tz === 'Africa/Casablanca' || tz === 'Africa/El_Aaiun' || tz === 'Africa/Tripoli'
      || tz === 'Africa/Khartoum' || tz === 'Asia/Riyadh' || tz === 'Asia/Dubai'
      || tz === 'Asia/Qatar' || tz === 'Asia/Kuwait' || tz === 'Asia/Bahrain'
      || tz === 'Asia/Muscat' || tz === 'Asia/Baghdad' || tz === 'Asia/Tehran'
      || tz === 'Asia/Jerusalem' || tz === 'Asia/Tel_Aviv' || tz === 'Asia/Beirut'
      || tz === 'Asia/Damascus' || tz === 'Asia/Amman' || tz === 'Asia/Aden'
      || tz === 'Asia/Hebron' || tz === 'Asia/Gaza') return 'MENA';
  // África subsahariana (resto de Africa/*)
  if (tz.startsWith('Africa/')) return 'AFRICA';
  // Asia / Pacífico
  if (tz.startsWith('Asia/') || tz.startsWith('Pacific/') || tz.startsWith('Australia/')
      || tz === 'Indian/Christmas' || tz === 'Indian/Cocos') return 'ASIAPAC';
  return null;
}

const _EUROPE_EXTRA = new Set(['Atlantic/Azores', 'Atlantic/Madeira', 'Atlantic/Faroe',
  'Arctic/Longyearbyen', 'Atlantic/Canary', 'Africa/Ceuta', 'Atlantic/Reykjavik']);

function _detectUserGroup() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  // Europa cubierta por grupo fino
  const fine = _COUNTRY_TZ_MAP.get(tz);
  if (fine) return { group: fine, isEuropean: true };
  // Europa no cubierta (pan-europeo)
  if (tz.startsWith('Europe/') || _EUROPE_EXTRA.has(tz)) {
    return { group: null, isEuropean: true };
  }
  // Fuera de Europa
  return { group: _extracontinentalGroup(tz), isEuropean: false };
}
const { group: _userCountryGroup, isEuropean: _userIsEuropean } = _detectUserGroup();

// Etiqueta corta de la región de una emisión ajena (carretera y ciclocross).
export function broadcastRegionBadgeLabel(country) {
  if (!country || country === 'ALL') return '';
  if (getLang() !== 'en') {
    return {
      UK_IE: 'GB / IRL',
      SCANDI: 'ESCANDI',
    }[country] || country;
  }
  return {
    EUROPA: 'EUROPE',
    UK_IE: 'UK / IRL',
    NORTEAM: 'NORTH AM.',
  }[country] || country;
}

// Filtra broadcasts según el país del usuario.
// Reglas:
//   Usuario europeo (cualquier país, cubierto o no):
//     → ALL + EUROPA + (su grupo si está cubierto)
//   Usuario fuera de Europa:
//     → ALL + (su grupo si está cubierto)
//   broadcasts sin `country` se consideran globales (compatibilidad).
//
// Excepción `EUROPA` ↔ `UK_IE`: la marca paneuropea (Eurosport / HBO Max)
// no opera en Reino Unido ni Irlanda, donde su lugar lo ocupa TNT Sports
// (que ya pertenece al grupo `UK_IE`). Por eso, a los usuarios de `UK_IE`
// no se les muestran los broadcasts marcados como `EUROPA`.
/**
 * @template {Broadcast} T
 * @param {T[]} broadcasts
 */
export function filterBroadcastsByRegion(broadcasts) {
  if (!broadcasts || !broadcasts.length) return broadcasts;
  return broadcasts.filter(b => {
    if (!b.country || b.country === 'ALL') return true;
    if (b.country === 'EUROPA') return _userIsEuropean && _userCountryGroup !== 'UK_IE';
    if (_userCountryGroup && b.country === _userCountryGroup) return true;
    return false;
  });
}
