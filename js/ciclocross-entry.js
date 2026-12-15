// Entrada de ciclocross.html: la página de torneo (`?torneo=`, o con el torneo ya
// pintado) sigue siendo js/ciclocross.js; el resto de /ciclocross/ son las próximas
// carreras de ciclocross (js/proximas.js). Hoy de ciclocross vive en /hoy/ciclocross/.
const root = document.getElementById('cxAgendaContent');
const tournament = new URLSearchParams(location.search).has('torneo')
  || !!root?.querySelector('[data-cx-tournament-id]') || !!root?.dataset.cxTournamentId;
await import(tournament ? './ciclocross.js' : './proximas.js');
