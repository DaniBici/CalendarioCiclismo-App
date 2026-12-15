// ─────────────────────────────────────────────────────────────────
//  PANEL — Relegaciones de los comisarios en la clasificación de una etapa o de una clásica
// ─────────────────────────────────────────────────────────────────
// Anotación manual (race_result_relegations): el puesto con el que el corredor cruzó la
// meta. No toca las filas de la clasificación ni exige desbloquearla; la web y las apps la
// pintan cuando la clasificación ya sitúa al corredor por detrás de ese puesto.

import { supabase, esc } from '../shared.js';
import { showToast } from './helpers.js';

/** ¿La clasificación `st` admite relegaciones? La de una etapa, o el resultado de una clásica. */
export function acceptsRelegations(st, race) {
  return st.classKind === 'stage' || (st.classKind === 'gc' && race?.raceFormat === 'one_day' && st.stageNumber == null);
}

/**
 * Bloque de relegaciones encima de la tabla del editor. `rows`: las filas cargadas;
 * `nameOf(row)`: el nombre que pinta el editor.
 */
export async function mountRelegations(container, st, rd, race, rows, nameOf) {
  const riders = rows.filter(r => r.globalRiderId && r.rank != null)
    .sort((a, b) => a.rank - b.rank);
  const byRider = new Map(riders.map(r => [r.globalRiderId, r]));
  const stageNumber = race?.raceFormat === 'one_day' ? null : st.stageNumber;
  let list = [];

  const load = async () => {
    let query = supabase.from('race_result_relegations').select('id, globalRiderId, fromRank')
      .eq('raceId', rd.raceId).eq('classKind', st.classKind);
    query = stageNumber == null ? query.is('stageNumber', null) : query.eq('stageNumber', stageNumber);
    const { data, error } = await query.order('fromRank');
    if (error) throw error;
    list = data || [];
  };

  const itemHtml = g => {
    const row = byRider.get(g.globalRiderId);
    const name = row ? nameOf(row) : g.globalRiderId;
    const state = !row ? 'no figura en la clasificación'
      : row.rank > g.fromRank ? `cruzó ${g.fromRank}.º, ahora ${row.rank}.º`
        : `cruzó ${g.fromRank}.º; la clasificación aún lo tiene ${row.rank}.º y no se muestra`;
    return `<li class="u-row u-gap-050"><span><b>${esc(name)}</b> · ${esc(state)}</span>
      <button type="button" class="btn btn--ghost btn--danger u-fs-1" data-rel-del="${esc(g.id)}">Quitar</button></li>`;
  };

  const render = () => {
    container.innerHTML = `
      <details class="u-mb-060"${list.length ? ' open' : ''}>
        <summary class="u-fs-2">Relegaciones${list.length ? ` (${list.length})` : ''}</summary>
        <ul class="u-fs-2 u-mt-060">${list.map(itemHtml).join('')}</ul>
        <div class="u-row u-wrap u-gap-050 u-mt-060">
          <select class="ru-in" id="ruRelRider" aria-label="Corredor relegado">
            <option value="">— corredor —</option>
            ${riders.map(r => `<option value="${esc(r.globalRiderId)}">${r.rank}. ${esc(nameOf(r))}</option>`).join('')}
          </select>
          <input class="ru-in u-w-500" id="ruRelFrom" type="number" min="1" placeholder="Puesto en meta" aria-label="Puesto con el que cruzó la meta">
          <button type="button" class="btn btn--ghost u-fs-1" id="ruRelSave">Guardar relegación</button>
        </div>
      </details>`;
  };

  const refresh = async () => {
    try { await load(); } catch (err) { showToast('No se pudieron leer las relegaciones: ' + (err.message || err)); }
    render();
  };

  container.addEventListener('click', async event => {
    const del = event.target.closest('[data-rel-del]');
    if (del) {
      const { error } = await supabase.rpc('admin_delete_race_result_relegation', { p_id: del.dataset.relDel });
      if (error) { showToast('Error al quitar: ' + error.message); return; }
      showToast('Relegación quitada', 'success');
      await refresh();
      return;
    }
    if (!event.target.closest('#ruRelSave')) return;
    const riderId = container.querySelector('#ruRelRider').value;
    const fromRank = Number(container.querySelector('#ruRelFrom').value);
    if (!riderId || !Number.isInteger(fromRank) || fromRank < 1) {
      showToast('Elige el corredor y el puesto con el que cruzó la meta');
      return;
    }
    const { data, error } = await supabase.rpc('admin_save_race_result_relegation', {
      p_race_id: rd.raceId, p_rider_id: riderId, p_from_rank: fromRank, p_stage_number: stageNumber,
    });
    if (error) { showToast('Error al guardar: ' + error.message); return; }
    showToast(data?.applied
      ? 'Relegación guardada'
      : `Guardada, pero la clasificación aún lo tiene ${data?.currentRank ?? '?'}.º: no se mostrará hasta que la fuente la aplique`,
    'success', 6000);
    await refresh();
  });

  await refresh();
}
