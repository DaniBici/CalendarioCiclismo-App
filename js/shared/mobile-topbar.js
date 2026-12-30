// @ts-check
import { t } from '../i18n.js';
import { esc, sepHtml } from './html.js';
import { raceName } from './race-name.js';
import { stageLabel } from './stage-labels.js';
import { raceUrl } from './urls.js';

// ── Acceso a la competición desde la cabecera (móvil) ─────────────
// El mismo botón que llevan las apps arriba a la derecha de una jornada o de
// sus clasificaciones: lista de etapas, con el dibujo de `CompetitionMilestones`
// (iOS) e `ic_competition_milestones` (Android). En móvil sustituye al selector
// de etapas; en escritorio no se muestra (css/app.css).
export function competitionLinkHtml(raceHref, className = 'hero-competition-link') {
  if (!raceHref) return '';
  const label = esc(t('stage.viewAll'));
  return `<a class="${className}" href="${esc(raceHref)}" aria-label="${label}" title="${label}"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M4.4 5v14" stroke-width="1.6"/><circle cx="4.4" cy="5" r="2.6" fill="currentColor" stroke="none"/><circle cx="4.4" cy="12" r="2.6" fill="currentColor" stroke="none"/><circle cx="4.4" cy="19" r="2.6" fill="currentColor" stroke="none"/><path d="M11 5h10M11 12h10M11 19h10" stroke-width="2.8"/></svg></a>`;
}

const TOPBAR_ACTION_ICONS = {
  search: '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  download: '<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/></svg>',
};

// ── Barra superior de las fichas en móvil ────────────────────────
// HTML del título y de las acciones derechas (solo el acceso a la
// competición): lo escriben también el build y el publicador en la cabecera,
// para que la barra exista sin el JS de la página; mountMobileTopbar la rehace.
export function mobileTopbarHtml({ title = '', competitionHref = '', trailingHtml = '' } = {}) {
  const trailing = trailingHtml || competitionLinkHtml(competitionHref, 'site-header__competition');
  return `<span class="site-header__title">${sepHtml(title)}</span>`
    + `<span class="site-header__trailing"${trailing ? '' : ' aria-hidden="true"'}>${trailing}</span>`;
}

/**
 * Título («Carrera · Etapa N») y acceso a la competición de la barra de una ficha de etapa.
 * @param {RaceDay|null|undefined} rd
 * @param {Race|null|undefined} race
 */
export function stageTopbarParts(rd, race) {
  const oneDay = race?.raceFormat === 'one_day';
  return {
    title: [raceName(race), oneDay ? '' : stageLabel(rd?.stageNumber, rd?._stageSuffix ?? rd?.stageSuffix)].filter(Boolean).join(' · '),
    competitionHref: oneDay || !race ? '' : raceUrl(race),
  };
}

// En móvil, la cabecera del sitio de una ficha (jornada, clasificaciones,
// inscritos, orden de salida, equipo de fichajes, ciclocross) hace de barra
// superior como la de las apps: volver, el título de la vista y las acciones
// derechas (búsqueda, PDF, competición). En escritorio no cambia nada.
/**
 * @param {{ title?: string, competitionHref?: string,
 *           actions?: { icon: string, label?: string, onClick?: (event: MouseEvent) => void }[] }} [barra]
 */
export function mountMobileTopbar({ title = '', competitionHref = '', actions = [] } = {}) {
  if (typeof document === 'undefined') return;
  const apply = () => {
    const inner = document.querySelector('#siteHeader .site-header__inner');
    if (!inner) return false;
    inner.querySelectorAll('.site-header__title, .site-header__competition, .site-header__trailing').forEach(el => el.remove());
    const trailing = document.createElement('span');
    trailing.className = 'site-header__trailing';
    for (const action of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'site-header__action';
      btn.setAttribute('aria-label', action.label || '');
      btn.title = action.label || '';
      btn.innerHTML = TOPBAR_ACTION_ICONS[action.icon] || '';
      if (action.onClick) btn.addEventListener('click', action.onClick);
      trailing.appendChild(btn);
    }
    if (competitionHref) {
      trailing.insertAdjacentHTML('beforeend', competitionLinkHtml(competitionHref, 'site-header__competition'));
    }
    if (!trailing.childElementCount) {
      trailing.setAttribute('aria-hidden', 'true');
    }
    const titleEl = document.createElement('span');
    titleEl.className = 'site-header__title';
    titleEl.innerHTML = sepHtml(title);
    inner.append(titleEl, trailing);
    document.documentElement.classList.add('has-mobile-topbar');
    const header = document.getElementById('siteHeader');
    if (header) {
      const sticky = getComputedStyle(header).position === 'sticky';
      document.documentElement.style.setProperty('--site-header-h', `${sticky ? header.getBoundingClientRect().height : 0}px`);
    }
    return true;
  };
  if (apply() || typeof MutationObserver === 'undefined') return;
  const observer = new MutationObserver(() => { if (apply()) observer.disconnect(); });
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

export function unmountMobileTopbar() {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.remove('has-mobile-topbar');
  document.querySelectorAll('#siteHeader .site-header__title, #siteHeader .site-header__competition, #siteHeader .site-header__trailing').forEach(el => el.remove());
  const header = document.getElementById('siteHeader');
  if (header) {
    const sticky = getComputedStyle(header).position === 'sticky';
    document.documentElement.style.setProperty('--site-header-h', `${sticky ? header.getBoundingClientRect().height : 0}px`);
  }
}
