// @ts-check
import { LOGO_ONERROR, logoPlaceholderHtml } from '../components/logo-placeholder.js';
import { fixedDecimal } from '../fixed-number.js';
import { t, getLang } from '../i18n.js';
import { effectiveCountryCode, countryFlag } from './countries.js';
import { formatDateKeyLong } from './dates.js';
import { SEP, sepHtml, esc } from './html.js';
import { raceName, needsFemaleMark, femaleMark } from './race-name.js';
import { stageLabel, stageTypesHtml, rdLocation } from './stage-labels.js';
import { uciCategoryName } from './uci-category.js';
import { raceUrl } from './urls.js';

const ROUTE_ARROW_SVG = '<svg class="route-arrow" viewBox="0 0 14 22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><line x1="7" y1="0" x2="7" y2="17" stroke-width="1.5" stroke-linecap="round"/><polyline points="3,13 7,19 11,13" fill="none" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>';
const ROUTE_PIN_SVG = '<svg class="route-block__pin" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>';

// ── Marco de la ficha de carrera (escritorio) ──────────────────────
// El marco es HTML puro (sin DOM): lo generan los constructores de página
// (jornada, resultados, inscritos, orden de salida…) y por eso es idéntico en
// el build y en el navegador. Por debajo de 1360px el CSS lo deja en una
// columna; desde ahí, la tarjeta de cabecera ocupa todo el ancho, como en los
// demás anchos, y debajo van dos columnas:
//   card  → tarjeta de cabecera, como en las apps: la cabecera de la carrera
//           (`headerHtml`) y lo que la vista ponga dentro (`cardHtml`: tira de
//           acciones y, en la jornada, lugares y datos).
//   side  → lista de etapas o de pruebas (`sideHtml`). Sin ella no hay columna
//           lateral y la principal ocupa todo el ancho.
//   main  → migas de pan (si la vista las lleva) y el resto de la página, en su orden.
export function raceLayoutHtml({ headerHtml = '', cardHtml = '', sideHtml = '', crumbsHtml = '', mainHtml = '' } = {}) {
  const card = headerHtml || cardHtml ? `<div class="race-headcard">${headerHtml}${cardHtml}</div>` : '';
  const side = sideHtml ? `<aside class="race-layout__side">${sideHtml}</aside>` : '';
  return `<div class="race-layout">${card}${side}<div class="race-layout__main">${crumbsHtml}${mainHtml}</div></div>`;
}

/**
 * Lugares, tipo de terreno, distancia y desnivel dentro de `.race-headcard`,
 * como `StageInfoHeader` y `StageInfoBlock` en las apps. Común a Jornada,
 * Perfil, Mapa, Clasificaciones y Orden de salida.
 *
 * @param {RaceDay|null|undefined} rd
 * @param {Race|null|undefined} race
 * @param {{ showEmptyRoute?: boolean, showEmptyKm?: boolean }} [opciones]
 */
export function raceHeadcardRouteHtml(rd, race, { showEmptyRoute = false, showEmptyKm = false } = {}) {
  if (!rd) return '';
  const isEn = getLang() === 'en';
  const startName = rdLocation(rd, 'startLocation');
  const finishName = rdLocation(rd, 'finishLocation');
  const hasLocation = !!(startName || finishName);
  const sameLocation = !!(startName && (!finishName || startName === finishName));

  let routeBlock = '';
  if (hasLocation) {
    const body = sameLocation
      ? `${ROUTE_PIN_SVG}<div class="route-block__place route-block__place--solo">${esc(startName)}</div><div class="route-block__note">${t('search.startAndFinish')}</div>`
      : `${ROUTE_PIN_SVG}<div class="route-block__place">${esc(startName) || '-'}</div>${ROUTE_ARROW_SVG}<div class="route-block__place">${esc(finishName) || '-'}</div>`;
    routeBlock = `<div class="route-grid__block"><div class="route-grid__title">${t('stage.route')}</div><div class="route-grid__body route-grid__body--route">${body}</div></div>`;
  } else if (showEmptyRoute) {
    routeBlock = `<div class="route-grid__block"><div class="route-grid__title">${t('stage.route')}</div><div class="route-grid__body route-grid__body--route"><div class="route-block__note route-block__note--empty">${t('stage.noData')}</div></div></div>`;
  }

  const kmFormatted = rd.distanceKm ? fixedDecimal(rd.distanceKm, { lang: isEn ? 'en' : 'es' }) : null;
  const kmHtml = kmFormatted
    ? `<div class="route-block__km">${kmFormatted}${isEn ? 'km' : ' km'}</div>`
    : (showEmptyKm ? '<div class="route-block__km route-block__km--empty">-</div>' : '');
  const elevGain = rd.elevationProfile?.elevationGain;
  const elevHtml = elevGain != null
    ? `<div class="route-block__elev">+${String(Math.round(elevGain / 10) * 10).replace(/\B(?=(\d{3})+(?!\d))/g, isEn ? ',' : '.')} m</div>`
    : '';
  const typesHtml = rd.primaryType ? stageTypesHtml(rd.primaryType, rd.secondaryType, race?.countryCode, race ? raceName(race) : '') : '';
  const tipoHtml = typesHtml ? `<div class="route-block__type">${typesHtml}</div>` : '';
  const metricsBody = `${kmHtml}${elevHtml}${tipoHtml}`;
  const metricsBlock = metricsBody
    ? `<div class="route-grid__block route-grid__block--type"><div class="route-grid__title">${t('stage.distanceAndType')}</div><div class="route-grid__body">${metricsBody}</div></div>`
    : '';

  if (!routeBlock && !metricsBlock) return '';
  return `<div class="race-headcard__route">${routeBlock}${metricsBlock}</div>`;
}

// ── Hero de carrera (logo, bandera, nombre, categoría, fecha) ────
// Wrapper sobre buildRaceHeader para la vista de jornada: detalle = etapa ·
// categoría, más la fecha larga y, si procede, el banner de jornada anulada.
// `stage` sustituye al texto de etapa calculado desde la jornada (resultados,
// donde la etapa activa puede ser la clasificación final; competición e
// inscritos, el número de etapas) y `date`, a la fecha de la jornada.
// Es la cabecera de todas las vistas de una carrera de carretera: las mismas
// líneas en el mismo orden, para que nada se mueva al pasar de una a otra. Lo
// propio de una vista va en la columna principal (raceViewHeadHtml). Inscritos
// prescinde de la categoría (`showCategory: false`) para aligerar la cabecera,
// como las apps.
/**
 * @param {RaceDay} rd
 * @param {Race|null|undefined} race
 * @param {{ showCancelledBanner?: boolean, stage?: string, date?: string, shortDate?: string,
 *           nameHref?: string|null, asideHtml?: string, showCategory?: boolean,
 *           stageHeader?: boolean, facts?: string }} [opciones]
 */
export function buildRaceHero(rd, race, { showCancelledBanner = false, stage: stageText, date, shortDate = '', nameHref, asideHtml = '', showCategory = true, stageHeader = Boolean(rd?.dateKey), facts = '' } = {}) {
  const showFlag = !(race?.hideFlag && !rd.countryCode);
  const stage = stageText !== undefined ? stageText : stageLabel(rd.stageNumber, rd._stageSuffix);
  const uci = showCategory ? (race?.uciCategory || '') : '';
  const catName = uciCategoryName(uci);

  const cancelledHtml = showCancelledBanner && rd.isCancelledDay
    ? `<div class="jornada-cancelled-banner">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
        ${race?.raceFormat === 'one_day' ? t('race.cancelled') : t('race.stageCancelled')}
      </div>`
    : '';

  return buildRaceHeader({
    race,
    countryCode: effectiveCountryCode(rd, race || {}),
    hideFlag: !showFlag,
    stage: stageHeader ? stage : '',
    category: stageHeader ? catName : '',
    compStages: stageHeader ? '' : stage,
    compCategory: stageHeader ? '' : catName,
    date: date ?? (rd.dateKey ? formatDateKeyLong(rd.dateKey) : ''),
    shortDate: stageHeader ? '' : shortDate,
    nameHref,
    extraHtml: cancelledHtml,
    asideHtml,
    facts,
  });
}

/**
 * Número de etapas de una vuelta («5 etapas»), para buildRaceHero; '' en una prueba de un día.
 * @param {Race|null|undefined} race
 * @param {RaceDay[]|null|undefined} days
 */
export function stagesCountText(race, days) {
  const n = (days || []).filter(day => !day.isRestDay && day.dateKey).length;
  return race?.raceFormat === 'one_day' || !n ? '' : t(n === 1 ? 'stage.stagesCount_one' : 'stage.stagesCount_other', { n });
}

/**
 * Fila propia de una vista de carrera (dorsales, orden de salida), bajo la
 * barra de pestañas: `label` destacado, `detail`, `stats` y `action` (HTML) a la
 * derecha. Va aquí y no en la cabecera, que es igual en todas las vistas.
 */
export function raceViewHeadHtml({ label, detail = '', stats = '', action = '' }) {
  const rest = [detail, stats].filter(Boolean).map(text => `${SEP}${sepHtml(text)}`).join('');
  return `<div class="race-view-head"><p class="race-view-head__text"><strong>${esc(label)}</strong>${rest}</p>${action}</div>`;
}

/**
 * Cabecera de carrera unificada (web). En carretera la usa buildRaceHero, igual
 * en todas las vistas; en ciclocross, la ficha y el torneo.
 *
 * El nombre se muestra TAL CUAL está en la BD (caja normal — la BD ya
 * guarda la grafía canónica: "Strade Bianche", "E3 Saxo Classic"…).
 *
 * Opciones:
 *  - race          objeto de carrera (logoUrl, name/nameEn, gender, colorHex…)
 *  - countryCode   código ISO-2 para la bandera (override de race.countryCode)
 *  - hideFlag      true para ocultar la bandera
 *  - nameHref      si se pasa, el nombre enlaza ahí; por defecto enlaza a la
 *                  competición salvo carreras de un día (one_day)
 *  - detail        línea de detalle (partes ya unidas por " · ")
 *  - date          línea de fecha (debajo del subtítulo)
 *  - extraHtml     HTML extra al final (p.ej. banner de carrera anulada)
 *  - asideHtml     bloque a la derecha, centrado en vertical (nota de la lista
 *                  en inscritos, js/startlist/level.js)
 *  - facts         datos del torneo de ciclocross (cxTournamentFactsHtml)
 *
 * @param {{ race?: Race|null, countryCode?: string|null, hideFlag?: boolean, nameHref?: string|null,
 *           stage?: string, category?: string, compStages?: string, compCategory?: string,
 *           detail?: string, date?: string, shortDate?: string, extraHtml?: string,
 *           asideHtml?: string, logoHtml?: string|null, facts?: string }} [opciones]
 */
export function buildRaceHeader({
  race,
  countryCode,
  hideFlag = false,
  nameHref = undefined,
  stage = '',
  category = '',
  compStages = '',
  compCategory = '',
  detail = '',
  date = '',
  shortDate = '',
  extraHtml = '',
  asideHtml = '',
  logoHtml: logoOverride = null,
  facts = '',
} = {}) {
  const r = race || {};
  const name = raceName(r) || '';
  const female = needsFemaleMark({ gender: r.gender, name, uciCategory: r.uciCategory })
    ? femaleMark()
    : '';
  const flag = countryFlag(countryCode != null ? countryCode : r.countryCode || '');
  const showFlag = !hideFlag;
  // `logoHtml`: un logo propio (ficha CX, con fuente de respaldo) en lugar del de la carrera.
  // Sin logo (o si no carga), el hueco de la marca; nunca en los Nacionales.
  const national = r.uciCategory === 'CN';
  const logoHtml = logoOverride ?? (r.logoUrl
    ? `<img class="race-header__logo" src="${r.logoUrl}" alt="${esc(name)}" loading="lazy" ${national ? `onerror="this.style.display='none'"` : LOGO_ONERROR}>`
    : (national || !r.id ? '' : logoPlaceholderHtml('race-header__logo')));

  // Resolución del enlace del nombre: explícito → o competición (no one_day) → o sin enlace
  const href = nameHref !== undefined
    ? nameHref
    : (r.raceFormat !== 'one_day' && r.id ? raceUrl(r) : '');
  // El nombre de la carrera es el título real de la página: va en <h1>, no en
  // un <div> con estilos. Sin él la navegación por encabezados de estas
  // páginas —las más profundas del sitio— empezaba en nivel 2 (WCAG 1.3.1).
  const inlineFlagHtml = logoHtml && showFlag && flag
    ? ` <span class="race-header__inline-flag">${flag}</span>`
    : '';
  const nameHtml = name
    ? (href
        ? `<h1 class="race-header__name"><a href="${href}" style="text-decoration:none;display:inline;color:inherit">${esc(name)}</a>${inlineFlagHtml}${female}</h1>`
        : `<h1 class="race-header__name">${esc(name)}${inlineFlagHtml}${female}</h1>`)
    : '';

  const colorVar = r.colorHex ? ` style="--card-color:${r.colorHex}"` : '';
  // Cuando llegan `stage` o `category` separados (buildRaceHero, CX), se marcan
  // por separado para que en móvil el nombre vaya con la categoría junto al
  // logo y la etapa o fecha baje tras un separador, como en las apps; en
  // escritorio siguen en línea separados por el filete. En Competición e
  // Inscritos (`compStages` / `compCategory`), escritorio mantiene «N etapas |
  // categoría» y móvil los ordena como `RaceHeaderCard` de iOS.
  let subtitleHtml = '';
  if (stage || category) {
    const pieces = [];
    if (stage) pieces.push(`<span class="race-header__stage">${esc(stage)}</span>`);
    if (category) pieces.push(`<span class="race-header__category">${esc(category)}</span>`);
    if (detail) pieces.push(`<span class="race-header__detail">${sepHtml(detail)}</span>`);
    subtitleHtml = `<div class="race-header__subtitle">${pieces.join(' <span class="sep race-header__sub-sep" aria-hidden="true">·</span> ')}</div>`;
  } else if (compStages || compCategory) {
    const pieces = [];
    if (compStages) pieces.push(`<span class="race-header__comp-stages">${esc(compStages)}</span>`);
    if (compCategory) pieces.push(`<span class="race-header__comp-cat">${esc(compCategory)}</span>`);
    subtitleHtml = `<div class="race-header__subtitle">${pieces.join(' <span class="sep race-header__comp-sep" aria-hidden="true">·</span> ')}</div>`;
  } else if (detail) {
    subtitleHtml = `<div class="race-header__subtitle">${sepHtml(detail)}</div>`;
  }

  const dateHtml = date
    ? (shortDate
        ? `<div class="race-header__date"><span class="race-header__date-long">${date}</span><span class="race-header__date-short">${esc(shortDate)}</span></div>`
        : `<div class="race-header__date">${date}</div>`)
    : '';

  return `<div class="race-header"${colorVar}>
    <div class="race-header__inner">
      <div class="race-header__main">
        ${logoHtml
          ? `<div class="race-header__brand">
               ${logoHtml}
             </div>`
          : (showFlag ? `<div class="race-header__flag race-header__flag--solo">${flag}</div>` : '')
        }
        <div class="race-header__text">
          ${nameHtml}
          ${subtitleHtml}
          ${dateHtml}
          ${facts || ''}
        </div>
      </div>
      ${asideHtml || ''}
    </div>
    ${extraHtml || ''}
  </div>`;
}
