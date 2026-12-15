// Motivo de «fuera de carrera» de una fila de corredor: «ABN · etapa 2»,
// «ABN · prólogo» o solo «ABN» en pruebas de un día. Lo usan la lista de
// inscritos (js/inscritos-html.js) y Busca dorsal (js/bib-search.js).
import { t, getLang } from '../i18n.js';
import { irmLabel } from '../results/uci-irm.js';

export function riderOutText(out) {
  const label = irmLabel(out.irm, getLang()) || out.irm;
  if (out.stageNumber == null) return t('startlist.dnfReason', { label });
  return Number(out.stageNumber) === 0
    ? t('startlist.dnfReasonPrologue', { label })
    : t('startlist.dnfReasonStage', { label, n: out.stageNumber });
}
