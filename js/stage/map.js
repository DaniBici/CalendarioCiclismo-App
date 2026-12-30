// Mapa del recorrido a pantalla completa con cabecera flotante y Puntos clave:
// montaje común de js/mapa-pub.js y de la página publicada (tools/publicacion/cliente/mapa.js).
import { mountRouteMap } from '../route-map.js';
import { getLang } from '../i18n.js';
import { mountStageKeyPoints } from './profile.js';
import { profileThemeName } from './profile-theme.js';
import { supabase } from '../shared/supabase.js';
import { loadRaceWeatherMap } from './weather.js';
import { mountWeatherLayer, weatherMapData } from './weather-map.js';

const MOBILE_QUERY = '(max-width: 760px)';

// Calcula el padding útil para fitBounds/selectRoute descontando la cabecera
// flotante y el panel lateral (escritorio) o la hoja inferior (móvil).
function stageMapPadding(stage) {
  const rect = stage.getBoundingClientRect();
  if (!rect.width || !rect.height) return { top: 80, right: 48, bottom: 60, left: 48 };
  const isMobile = window.matchMedia(MOBILE_QUERY).matches;
  const head = stage.querySelector('[data-cc-map-head]');
  const headH = head ? head.getBoundingClientRect().height : 0;
  const sheet = stage.querySelector('[data-cc-map-sheet]');
  const collapsed = stage.classList.contains('cc-map-stage--sheet-collapsed');
  if (isMobile) {
    const peekH = sheet ? Math.min(sheet.getBoundingClientRect().height, 190) : 0;
    return {
      top: Math.min(Math.round(headH + 56), Math.round(rect.height * 0.42)),
      right: 48,
      bottom: Math.min(Math.round(peekH + 28), Math.round(rect.height * 0.42)),
      left: 32,
    };
  }
  const sheetW = sheet && !collapsed ? sheet.getBoundingClientRect().width : 0;
  return {
    top: Math.min(Math.round(headH + 36), Math.round(rect.height * 0.35)),
    right: Math.min(Math.round(sheetW + 68), Math.round(rect.width * 0.48)),
    bottom: 64,
    left: 40,
  };
}

// Interacciones de la escena a pantalla completa: altura dinámica de cabecera
// (--map-head-h), plegado del panel lateral en escritorio, hoja deslizable en
// móvil y cierre del selector de etapas al pulsar fuera o con Escape.
function wireMapStage(stage) {
  const head = stage.querySelector('[data-cc-map-head]');
  const syncHeadHeight = () => {
    if (!head) return;
    const h = Math.round(head.getBoundingClientRect().height);
    if (h > 0) stage.style.setProperty('--map-head-h', `${h}px`);
  };
  syncHeadHeight();
  if (head && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(syncHeadHeight).observe(head);
  }

  // Selector de etapas (<details>): cerrar al pulsar fuera o con Escape.
  const stageMenu = stage.querySelector('[data-cc-map-stage-menu]');
  if (stageMenu) {
    document.addEventListener('click', event => {
      if (stageMenu.open && !stageMenu.contains(event.target)) stageMenu.open = false;
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && stageMenu.open) stageMenu.open = false;
    });
  }

  const sheet = stage.querySelector('[data-cc-map-sheet]');
  const reopenBtn = stage.querySelector('.cc-map-sheet-reopen');
  const collapseBtn = stage.querySelector('.cc-map-sheet__collapse');
  const handleBtn = stage.querySelector('[data-cc-map-sheet-toggle]');

  // Escritorio: plegar/desplegar el panel lateral de Puntos clave.
  const setDesktopCollapsed = (collapsed) => {
    stage.classList.toggle('cc-map-stage--sheet-collapsed', collapsed);
    if (reopenBtn) {
      reopenBtn.hidden = !collapsed;
      reopenBtn.setAttribute('aria-expanded', String(!collapsed));
    }
    if (collapseBtn) collapseBtn.setAttribute('aria-expanded', String(!collapsed));
  };
  stage.querySelectorAll('[data-cc-map-panel-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      setDesktopCollapsed(!stage.classList.contains('cc-map-stage--sheet-collapsed'));
    });
  });

  // Móvil: hoja inferior plegable con toque o arrastre vertical.
  const setMobileOpen = (open) => {
    if (!sheet) return;
    sheet.classList.toggle('cc-map-sheet--open', open);
    if (handleBtn) handleBtn.setAttribute('aria-expanded', String(open));
  };

  if (sheet) {
    const dragSurface = [handleBtn, sheet.querySelector('.stage-profile-heading')].filter(Boolean);
    let dragY = null;
    let moved = false;
    for (const el of dragSurface) {
      el.addEventListener('pointerdown', event => {
        if (!window.matchMedia(MOBILE_QUERY).matches) return;
        if (event.target.closest('.stage-key-toggle')) return;
        dragY = event.clientY;
        moved = false;
      });
      el.addEventListener('pointermove', event => {
        if (dragY == null) return;
        if (Math.abs(event.clientY - dragY) > 10) moved = true;
      });
      el.addEventListener('pointerup', event => {
        if (dragY == null) return;
        const delta = event.clientY - dragY;
        dragY = null;
        if (Math.abs(delta) > 28) {
          setMobileOpen(delta < 0);
        } else if (!moved && (el === handleBtn || event.target.closest('.stage-profile-heading'))) {
          setMobileOpen(!sheet.classList.contains('cc-map-sheet--open'));
        }
      });
      el.addEventListener('pointercancel', () => { dragY = null; });
    }
  }

  return { setMobileOpen };
}

// `weatherClient`: el de Supabase o, en la web publicada, el estático sobre d/tiempo-mapa.json.
export function mountStageMap(host, { rd, race, timeZoneLabel = null, weatherClient = supabase }) {
  if (!host) return;
  const stage = host.closest('[data-cc-map-stage]');
  const root = stage || host.parentElement;
  const panel = root?.querySelector('.stage-key-panel');
  const stageApi = stage ? wireMapStage(stage) : null;
  const ready = mountRouteMap(host, {
    gpxUrl: rd.routeGpxUrl, distanceKm: rd.distanceKm, colorHex: race?.colorHex,
    elevationProfile: rd.elevationProfile, summits: rd.profileSummits ?? [], waypoints: rd.profileWaypoints ?? [],
    primaryType: rd.primaryType, profileTheme: profileThemeName(race, rd), lang: getLang() === 'en' ? 'en' : 'es',
    fullscreen: Boolean(stage),
    getPadding: stage ? () => stageMapPadding(stage) : null,
  });
  // Capa del tiempo: solo con previsión horaria sobre el trazado (de hoy a pasado mañana).
  if (rd.id && !rd.isCancelledDay) {
    Promise.all([ready, loadRaceWeatherMap(weatherClient, rd.id)]).then(([map, row]) => {
      const data = map && weatherMapData(row, rd);
      if (data) mountWeatherLayer(map, host, data, { lang: getLang() === 'en' ? 'en' : 'es', isDark: () => !document.documentElement.classList.contains('light') });
    });
  }
  if (!panel) return;
  mountStageKeyPoints(panel, {
    day: rd, race, timeZoneLabel,
    onSelect: (from, to) => {
      if (stageApi && to != null && window.matchMedia(MOBILE_QUERY).matches) {
        stageApi.setMobileOpen(false);
      }
      ready.then(map => map?.selectRoute(from, to));
    },
    onCursor: km => ready.then(map => map?.showRouteKm(km)),
  });
}
