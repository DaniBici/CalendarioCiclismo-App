// Filas de Próximas desde los archivos publicados, para filtrar sin Supabase:
// `d/cx/<temporada>.json` (filas y rondas) y `d/proximas-ruta.json` (carreras de carretera con sus jornadas).
const leer = ruta => fetch(ruta, { cache: 'no-cache' }).then(respuesta => {
  if (!respuesta.ok) throw new Error(`${ruta}: ${respuesta.status}`);
  return respuesta.json();
});

export async function cargarProximas(kind, temporada) {
  if (kind === 'cx') {
    const { rows, rondas, rondasExternas } = await leer(`/d/cx/${temporada}.json`);
    return { rows, rondas, rondasExternas };
  }
  return { rows: await leer('/d/proximas-ruta.json'), rondas: null, rondasExternas: null };
}
