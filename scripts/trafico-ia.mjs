#!/usr/bin/env node
// Resume, a partir del registro de acceso de nginx, cuánto leen la web los
// asistentes de IA y cuántas visitas llegan desde ellos. Sin dependencias y sin
// datos personales en la salida: solo recuentos, rutas y fechas.
//
//   node scripts/trafico-ia.mjs /var/log/nginx/access.log /var/log/nginx/access.log.*.gz
//   zcat -f /var/log/nginx/access.log* | node scripts/trafico-ia.mjs [--top 15] [--json]
//
// Espera el formato `combined` de nginx (el predeterminado). Las líneas que no
// casan se cuentan en «sin interpretar»: si son muchas, el formato es otro.
//
// Tres lecturas:
//   1. Peticiones de cada rastreador de IA, por uso. `usuario` es la que más
//      importa: una persona ha preguntado y el asistente ha leído la página en
//      ese momento. `búsqueda` alimenta el índice del buscador del asistente y
//      `entrenamiento` no produce citas. Googlebot y Bingbot van como
//      referencia (Bing surte a Copilot y a la búsqueda de ChatGPT).
//   2. Páginas más leídas por los asistentes.
//   3. Visitas de personas que llegan desde un asistente (cabecera Referer o
//      `utm_source` en la URL) y sus páginas de entrada.
//
// El agente de usuario se puede falsificar: los recuentos son una aproximación.
import { createReadStream } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';

// Orden: la primera coincidencia gana (los nombres más específicos, antes).
const BOTS = [
  ['ChatGPT-User', 'OpenAI', 'usuario'],
  ['OAI-SearchBot', 'OpenAI', 'búsqueda'],
  ['GPTBot', 'OpenAI', 'entrenamiento'],
  ['Claude-User', 'Anthropic', 'usuario'],
  ['Claude-SearchBot', 'Anthropic', 'búsqueda'],
  ['ClaudeBot', 'Anthropic', 'entrenamiento'],
  ['anthropic-ai', 'Anthropic', 'entrenamiento'],
  ['Perplexity-User', 'Perplexity', 'usuario'],
  ['PerplexityBot', 'Perplexity', 'búsqueda'],
  ['MistralAI-User', 'Mistral', 'usuario'],
  ['DuckAssistBot', 'DuckDuckGo', 'usuario'],
  ['meta-externalfetcher', 'Meta', 'usuario'],
  ['meta-externalagent', 'Meta', 'entrenamiento'],
  ['Google-CloudVertexBot', 'Google', 'entrenamiento'],
  ['GoogleOther', 'Google', 'entrenamiento'],
  ['Applebot', 'Apple', 'búsqueda'],
  ['Amazonbot', 'Amazon', 'búsqueda'],
  ['YouBot', 'You.com', 'búsqueda'],
  ['cohere-ai', 'Cohere', 'usuario'],
  ['Bytespider', 'ByteDance', 'entrenamiento'],
  ['CCBot', 'Common Crawl', 'entrenamiento'],
  ['bingbot', 'Bing', 'buscador'],
  ['Googlebot', 'Google', 'buscador'],
].map(([marca, empresa, uso]) => ({ marca, empresa, uso, patron: marca.toLowerCase() }));

// Asistente, dominios de su Referer y palabra que lo delata en utm_source.
const ASISTENTES = [
  ['ChatGPT', ['chatgpt.com', 'chat.openai.com'], 'chatgpt'],
  ['Perplexity', ['perplexity.ai'], 'perplexity'],
  ['Claude', ['claude.ai'], 'claude'],
  ['Gemini', ['gemini.google.com'], 'gemini'],
  ['Copilot', ['copilot.microsoft.com'], 'copilot'],
  ['Le Chat', ['chat.mistral.ai'], 'mistral'],
  ['DeepSeek', ['chat.deepseek.com'], 'deepseek'],
  ['Grok', ['grok.com'], 'grok'],
  ['Meta AI', ['meta.ai'], 'meta.ai'],
  ['You.com', ['you.com'], 'you.com'],
  ['Phind', ['phind.com'], 'phind'],
];

const LINEA = /^\S+ \S+ \S+ \[(\d{2})\/(\w{3})\/(\d{4}):[^\]]+\] "(?:[A-Z]+) (\S+)[^"]*" (\d{3}) \S+ "([^"]*)" "([^"]*)"/;
const MESES = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
// Una página es una ruta sin extensión de recurso; `/a/` y `/d/` son los
// paquetes y los datos del publicador.
const RECURSO = /\.(?:js|mjs|css|json|png|jpe?g|webp|avif|svg|ico|gif|woff2?|ttf|map|xml|txt|gpx|pdf|webmanifest)$/i;
const esPagina = ruta => !RECURSO.test(ruta) && !/^\/(?:a|d|css|js|img|fonts|i18n)\//.test(ruta);

const argumentos = process.argv.slice(2);
const opcion = nombre => { const at = argumentos.indexOf(nombre); return at < 0 ? null : argumentos.splice(at, 2)[1]; };
const top = Number(opcion('--top')) || 15;
const comoJson = argumentos.includes('--json') && argumentos.splice(argumentos.indexOf('--json'), 1).length > 0;

const sumar = (mapa, clave, n = 1) => mapa.set(clave, (mapa.get(clave) || 0) + n);
const bots = new Map();          // marca → { total, paginas, estados: Map, dias: Set }
const paginasBot = new Map();    // uso → Map(ruta → n)
const visitas = new Map();       // asistente → n
const entradas = new Map();      // ruta → n
const porDia = new Map();        // día → { usuario, busqueda, visitas }
let lineas = 0;
let sinInterpretar = 0;
let primero = null;
let ultimo = null;

function asistenteDe(referer, ruta) {
  let host = '';
  try { host = referer && referer !== '-' ? new URL(referer).hostname.toLowerCase() : ''; } catch { /* Referer no válido. */ }
  const utm = /[?&]utm_source=([^&#]+)/i.exec(ruta)?.[1]?.toLowerCase() || '';
  for (const [nombre, dominios, palabra] of ASISTENTES) {
    if (host && dominios.some(dominio => host === dominio || host.endsWith(`.${dominio}`))) return nombre;
    if (utm.includes(palabra)) return nombre;
  }
  return null;
}

function leer(linea) {
  if (!linea) return;
  lineas += 1;
  const m = LINEA.exec(linea);
  if (!m) { sinInterpretar += 1; return; }
  const [, dd, mes, año, destino, estado, referer, agente] = m;
  const dia = `${año}-${MESES[mes] || '00'}-${dd}`;
  if (!primero || dia < primero) primero = dia;
  if (!ultimo || dia > ultimo) ultimo = dia;
  const ruta = destino.split('?')[0];
  const delDia = porDia.get(dia) || porDia.set(dia, { usuario: 0, búsqueda: 0, visitas: 0 }).get(dia);
  const ua = agente.toLowerCase();
  const bot = BOTS.find(b => ua.includes(b.patron));
  if (bot) {
    const fila = bots.get(bot.marca) || bots.set(bot.marca, { ...bot, total: 0, paginas: 0, estados: new Map(), dias: new Set() }).get(bot.marca);
    fila.total += 1;
    sumar(fila.estados, `${estado[0]}xx`);
    fila.dias.add(dia);
    if (esPagina(ruta)) {
      fila.paginas += 1;
      if (estado[0] === '2' || estado === '304') {
        const mapa = paginasBot.get(bot.uso) || paginasBot.set(bot.uso, new Map()).get(bot.uso);
        sumar(mapa, ruta);
      }
      if (bot.uso in delDia) delDia[bot.uso] += 1;
    }
    return;
  }
  if (!esPagina(ruta) || estado[0] !== '2') return;
  const asistente = asistenteDe(referer, destino);
  if (!asistente) return;
  sumar(visitas, asistente);
  sumar(entradas, ruta);
  delDia.visitas += 1;
}

async function recorrer(flujo) {
  for await (const linea of createInterface({ input: flujo, crlfDelay: Infinity })) leer(linea);
}

if (argumentos.length) {
  for (const archivo of argumentos) {
    const bruto = createReadStream(archivo);
    await recorrer(archivo.endsWith('.gz') ? bruto.pipe(createGunzip()) : bruto);
  }
} else {
  await recorrer(process.stdin);
}

const orden = mapa => [...mapa].sort((a, b) => b[1] - a[1]);
const USOS = ['usuario', 'búsqueda', 'entrenamiento', 'buscador'];
const filasBots = [...bots.values()].sort((a, b) => USOS.indexOf(a.uso) - USOS.indexOf(b.uso) || b.paginas - a.paginas);

if (comoJson) {
  console.log(JSON.stringify({
    desde: primero, hasta: ultimo, lineas, sinInterpretar,
    bots: filasBots.map(b => ({ marca: b.marca, empresa: b.empresa, uso: b.uso, peticiones: b.total, paginas: b.paginas, dias: b.dias.size, estados: Object.fromEntries(b.estados) })),
    paginas: Object.fromEntries(USOS.slice(0, 2).map(uso => [uso, orden(paginasBot.get(uso) || new Map()).slice(0, top)])),
    visitas: orden(visitas), entradas: orden(entradas).slice(0, top),
    porDia: [...porDia].sort().map(([dia, valores]) => ({ dia, ...valores })),
  }, null, 2));
} else {
  const tabla = (titulos, filas) => {
    const anchos = titulos.map((titulo, at) => Math.max(titulo.length, ...filas.map(fila => String(fila[at]).length)));
    const pintar = fila => fila.map((celda, at) => (at ? String(celda).padStart(anchos[at]) : String(celda).padEnd(anchos[at]))).join('  ');
    console.log(pintar(titulos));
    filas.forEach(fila => console.log(pintar(fila)));
  };
  console.log(`Registro del ${primero || '-'} al ${ultimo || '-'}: ${lineas} líneas, ${sinInterpretar} sin interpretar.\n`);
  console.log('Rastreadores');
  if (filasBots.length) {
    tabla(['Agente', 'Uso', 'Páginas', 'Peticiones', 'Días', '2xx', '3xx', '4xx', '5xx'],
      filasBots.map(b => [b.marca, b.uso, b.paginas, b.total, b.dias.size, ...['2xx', '3xx', '4xx', '5xx'].map(clase => b.estados.get(clase) || 0)]));
  } else console.log('Ninguno.');
  for (const uso of USOS.slice(0, 2)) {
    const lista = orden(paginasBot.get(uso) || new Map()).slice(0, top);
    console.log(`\nPáginas más leídas (${uso})`);
    if (lista.length) tabla(['Página', 'Lecturas'], lista); else console.log('Ninguna.');
  }
  console.log('\nVisitas de personas desde un asistente');
  if (visitas.size) {
    tabla(['Asistente', 'Visitas'], orden(visitas));
    console.log('\nPáginas de entrada');
    tabla(['Página', 'Visitas'], orden(entradas).slice(0, top));
  } else console.log('Ninguna.');
  console.log('\nPor día');
  tabla(['Día', 'Lecturas a petición', 'Lecturas de índice', 'Visitas'], [...porDia].sort().map(([dia, v]) => [dia, v.usuario, v.búsqueda, v.visitas]));
}
