// ─────────────────────────────────────────────────────────────────
//  PANEL DE ADMINISTRACIÓN — Editor de jornada: clasificaciones de Resultados
// ─────────────────────────────────────────────────────────────────
//
// El editor de jornada solo gestiona los resultados (clasificaciones, enlace
// UCI, política de sincronización y relegaciones). La ficha de la jornada
// (identidad, TV, perfil, GPX y documentos) se edita con la skill
// `cc-jornadas-perfiles` y las de assets y emisiones.

import { panelEditorTopbarHtml } from './editor-ui.js';
import { supabase, countryFlag, stageLabel } from '../shared.js';
import { openDrawer } from '../components/drawer.js';
import { panelState } from './state.js';
import { formatDateTime, panelIconSvg } from './helpers.js';
import { setupUciResultsSection } from './results.js';

// El editor vive en el drawer. `#editorArea` es el contenedor que el drawer
// monta en su body; las secciones de resultados lo localizan por id.
function _ensureEditorArea() {
  // Si el drawer ya tiene el editor montado, reusarlo (re-render in situ).
  let area = document.getElementById('editorArea');
  if (area && area.closest('#ccDrawer1Body')) return area;

  openDrawer({
    title: 'Jornada',
    level: 1,
    wide: true,
    render: (body) => {
      body.innerHTML = '<section class="editor-area" id="editorArea"></section>';
    },
    onClose: () => { panelState.currentRaceDayId = null; },
  });
  return document.getElementById('editorArea');
}

export async function openEditor(raceDayId) {
  panelState.currentRaceDayId = raceDayId;

  // Marcar activo en sidebar
  document.querySelectorAll('.sidebar-item').forEach(el => el.classList.remove('active'));

  const area = _ensureEditorArea();
  area.innerHTML = '<div class="loading editor-loading">Cargando jornada</div>';

  try {
    const { data: rd, error } = await supabase.from('race_days').select('*').eq('id', raceDayId).single();
    if (error || !rd) throw new Error('No existe');
    if (panelState.currentRaceDayId !== raceDayId) return;
    const race = panelState.allRaces.find(r => r.id === rd.raceId) || {};
    renderEditor(rd, race);
  } catch (err) {
    console.error(err);
    area.innerHTML = `<div class="editor-placeholder">
      <div class="editor-placeholder__icon">${panelIconSvg('warning')}</div>
      <div class="editor-placeholder__title">Error al cargar la jornada</div>
    </div>`;
  }
}

function renderEditor(rd, race) {
  const area = document.getElementById('editorArea');
  const editorStage = stageLabel(rd.stageNumber, rd._stageSuffix);
  const publicUrl = rd.slug
    ? `${CONFIG.basePath}/jornada/${rd.slug}/`
    : `${CONFIG.basePath}/jornada.html?id=${rd.id}`;

  area.innerHTML = `
    ${panelEditorTopbarHtml({name:race.name||'Jornada',flagHtml:countryFlag(race.countryCode),detail:editorStage,date:rd.dateKey,published:rd.editorialStatus==='published',updated:rd.updatedAt?formatDateTime(rd.updatedAt):'',actionsHtml:`
        <a class="btn btn--ghost" href="${publicUrl}" target="_blank" rel="noopener">Ver ↗</a>`})}
    <div class="editor-content">
      <div class="editor-section">
        <div class="editor-section__header">
          <span class="editor-section__title">Clasificaciones</span>
        </div>
        <div class="editor-section__body" id="ruSectionBody">
          <div class="u-c-muted u-fs-2">Cargando clasificaciones…</div>
        </div>
      </div>
      <div class="u-h-300"></div>
    </div><!-- /editor-content -->
  `;

  area.dataset.raceId = rd.raceId || '';
  area.dataset.rdId   = rd.id;

  // Título del drawer (cabecera fija): nombre de la carrera + etapa
  const _drawerTitle = document.getElementById('ccDrawer1Title');
  if (_drawerTitle) _drawerTitle.textContent = `${race.name || 'Jornada'}${editorStage ? ` · ${editorStage}` : ''}`;

  // Clasificaciones UCI in-house (carga async)
  if (!rd.isRestDay) setupUciResultsSection(rd, race);
  else document.getElementById('ruSectionBody').innerHTML = '<div class="u-c-muted u-fs-2">Jornada de descanso: sin clasificaciones.</div>';
}
