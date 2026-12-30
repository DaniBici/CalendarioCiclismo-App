// Publicación por página: pinta con un proceso por idioma, comprime con Brotli y
// escribe con renombrado atómico. Una página cuyo contenido no cambia no se toca.
// Una jornada nueva se publica como cualquier otra; una que desaparece de su
// carrera se retira y, si solo cambió de slug, deja una redirección.
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { turnos } from './turnos.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIRS = { es: 'jornada', en: 'en/stage', 'inscritos-es': 'inscritos', 'inscritos-en': 'en/startlist' };
const IDIOMAS = ['es', 'en'];
const ZONAS = { es: 'Europe/Madrid', en: 'Etc/GMT' };
const CALIDAD_BROTLI = 5;
const LOTE_PINTADO = 25;
// nginx sirve el Brotli (brotli_static) y, a quien no lo acepta, el gzip: en el VPS se escriben los dos.
const CON_GZIP = process.env.CC_GZ === '1';

// Jornadas e inscritos: la clave da su directorio y lo que dejan en disco se reconcilia.
const enDirectorio = clave => clave.split('/')[0] in DIRS;

// Fundido entre páginas: en el propio HTML. En la hoja de estilos no basta: si la de la página de
// destino aún no está en caché, el navegador no sabe a tiempo que debe hacer el fundido.
const REGLA_FUNDIDO = '@view-transition{navigation:auto}';
// Precarga del documento de destino al apuntar a un enlace o empezar a tocarlo (reglas de especulación,
// Chromium): solo descarga el HTML, sin ejecutar nada, porque varias páginas leen al cargarse el estado que
// la anterior guarda en el clic (`cc_nav`). Misma regla en tools/site/version_assets.py.
export const REGLAS_PRECARGA = '<script type="speculationrules">{"prefetch":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":["/panel/*","/rest/*","/functions/*","/a/*","/d/*","/v/*","/flags/*","/*.ics","/*.xml","/*.json","/*.pdf","/*.txt"]}},{"not":{"selector_matches":"[download],[target=_blank]"}}]},"eagerness":"moderate"}]}</script>';
const conFundido = html => {
  let resultado = html.includes(REGLA_FUNDIDO) ? html : html.replace('<head>', `<head><style>@media(prefers-reduced-motion:no-preference){${REGLA_FUNDIDO}}</style>`);
  if (!resultado.includes('type="speculationrules"')) resultado = resultado.replace('</head>', `${REGLAS_PRECARGA}</head>`);
  return resultado;
};

let secuencia = 0;
function escribirAtomico(file, contenido) {
  mkdirSync(dirname(file), { recursive: true });
  const temporal = `${file}.${process.pid}.${++secuencia}.tmp`;
  writeFileSync(temporal, contenido);
  renameSync(temporal, file);
}

function comprimir(texto) {
  return brotliCompressSync(Buffer.from(texto), { params: { [constants.BROTLI_PARAM_QUALITY]: CALIDAD_BROTLI } });
}

/** Los comprimidos primero y el original después: nadie lee uno de una versión anterior que el original ya no respalde. */
function publicarArchivo(file, texto) {
  const br = comprimir(texto);
  escribirAtomico(`${file}.br`, br);
  if (CON_GZIP) escribirAtomico(`${file}.gz`, gzipSync(Buffer.from(texto), { level: 6 }));
  escribirAtomico(file, texto);
  return br.length;
}

/** Ruta pública de una clave `es/<slug>` o `en/<slug>`. */
export function rutaDe(clave) {
  const [lang, slug] = clave.split('/');
  return `/${DIRS[lang]}/${encodeURIComponent(slug)}/`;
}

export class Publicador {
  constructor({ salida, activos, estado = null }) {
    this.salida = salida;
    this.activos = activos;
    this.firmas = new Map();
    // clave → { raceId, dayId, ruta }: lo publicado, para saber qué retirar.
    this.publicadas = new Map();
    // Archivo con lo que no se deduce del disco: sobrevive a un reinicio del proceso.
    this.estado = estado;
    this.grupos = {};
    this.pasada = null;
    // clave retirada → clave de destino.
    this.redirecciones = new Map();
    this.trabajadores = {};
    // Procesos de pintado que el publicador ha cerrado (reinicio): su salida no es un fallo.
    this.cerrados = new WeakSet();
    // Llamada si un proceso de pintado termina sin que el publicador lo haya cerrado.
    this.alPerderTrabajador = null;
    this.pendientes = new Map();
    // Puerta de frescura (puerta.mjs): claves pintadas con el código vigente. Un proceso nuevo empieza sin
    // ninguna y una recarga de código caduca las de las familias que cambian; la puerta pinta al pedirla la
    // que falte.
    this.frescas = new Set();
    // Sello de los datos con que se escribió cada clave por última vez (performance.now(), reloj monótono del
    // proceso): una pintura con datos más antiguos que lo ya escrito no lo pisa. Las pinturas de la puerta y las
    // del bucle pueden solaparse.
    this.sellos = new Map();
    // Ruta publicada (sin barras, como `ruta`) → clave: la puerta resuelve con ella las páginas con ruta propia.
    this.rutas = new Map();
  }

  async iniciar() {
    this.leerEstado();
    const rutaAlcance = join(this.salida, 'equipos/alcance.json');
    if (existsSync(rutaAlcance)) {
      try { this.activos.alcance = JSON.parse(readFileSync(rutaAlcance, 'utf8')); } catch {}
    }
    for (const lang of IDIOMAS) {
      const hijo = fork(join(HERE, 'trabajador.mjs'), [lang], { env: { ...process.env, TZ: ZONAS[lang] }, serialization: 'advanced' });
      hijo.on('message', mensaje => {
        if (mensaje.listo) return hijo.emit('listo');
        const pendiente = this.pendientes.get(mensaje.id);
        if (!pendiente) return;
        this.pendientes.delete(mensaje.id);
        pendiente.resolver(mensaje);
      });
      await new Promise((done, fail) => {
        hijo.once('listo', done);
        hijo.once('exit', code => fail(new Error(`Trabajador ${lang}: código ${code}`)));
        hijo.once('error', fail);
      });
      hijo.removeAllListeners('exit');
      hijo.removeAllListeners('listo');
      hijo.removeAllListeners('error');
      // Errores de canal IPC (p. ej. ERR_IPC_CHANNEL_CLOSED en un relevo): resolver pendientes sin tumbar el proceso.
      hijo.on('error', error => {
        this.fallarPendientesDe(hijo, `Trabajador ${lang}: ${error.message}`);
      });
      // Un proceso que termina con pintados pendientes no respondería nunca: se dan por fallidos. Si no lo ha
      // cerrado el propio publicador, sin él no se puede pintar nada: el servicio sale y systemd lo arranca.
      hijo.on('exit', code => {
        this.fallarPendientesDe(hijo, `Trabajador ${lang}: terminado (${code})`);
        if (!this.cerrados.has(hijo)) this.alPerderTrabajador?.(lang, code);
      });
      this.trabajadores[lang] = hijo;
    }
  }

  fallarPendientesDe(hijo, mensaje) {
    for (const [id, pendiente] of [...this.pendientes]) {
      if (pendiente.hijo !== hijo) continue;
      this.pendientes.delete(id);
      pendiente.resolver({ salida: [], errores: [mensaje], ms: 0 });
    }
  }

  cerrar() {
    for (const [lang, hijo] of Object.entries(this.trabajadores)) {
      this.cerrados.add(hijo);
      delete this.trabajadores[lang];
      hijo.kill();
    }
  }

  leerEstado() {
    if (!this.estado || !existsSync(this.estado)) return;
    const { familias = {}, grupos = {} } = JSON.parse(readFileSync(this.estado, 'utf8'));
    for (const [clave, dueño] of Object.entries(familias)) {
      this.publicadas.set(clave, dueño);
      if (dueño.ruta != null) this.rutas.set(dueño.ruta, clave);
    }
    this.grupos = grupos;
  }

  guardarEstado() {
    if (!this.estado) return;
    const familias = Object.fromEntries([...this.publicadas].filter(([clave, dueño]) => !enDirectorio(clave) && dueño.raceId != null));
    escribirAtomico(this.estado, JSON.stringify({ familias, grupos: this.grupos }));
  }

  /** Procesos nuevos: la fecha que los módulos fijan al cargarse (temporada de Hoy y del calendario) se vuelve a calcular. */
  async reiniciar() {
    // Un pintado en curso en los procesos antiguos no respondería nunca.
    while (this.pendientes.size) await new Promise(hecho => setTimeout(hecho, 100));
    this.cerrar();
    await this.iniciar();
  }

  pintar(lang, items) {
    const id = ++secuencia;
    return new Promise(resolver => {
      const hijo = this.trabajadores[lang];
      if (!hijo || !hijo.connected) {
        resolver({ salida: [], errores: [`Trabajador ${lang}: canal IPC cerrado`], ms: 0 });
        return;
      }
      const fallar = error => {
        const pendiente = this.pendientes.get(id);
        if (!pendiente) return;
        this.pendientes.delete(id);
        pendiente.resolver({ salida: [], errores: [`Trabajador ${lang}: ${error.message}`], ms: 0 });
      };
      this.pendientes.set(id, { resolver, hijo });
      try {
        hijo.send({ id, items, activos: this.activos }, error => {
          if (error) fallar(error);
        });
      } catch (error) {
        // Proceso cerrado (reinicio en curso): el pintado falla sin quedar pendiente.
        fallar(error);
      }
    });
  }

  /** Trabajos por idioma; las mismas condiciones de existencia que gen_og_pages.py. */
  trabajos(entradas, transformar = null) {
    const salida = { es: [], en: [] };
    for (const input of entradas) {
      const preparado = transformar ? transformar(input) : input;
      if (preparado.familia === 'portada') {
        for (const lang of IDIOMAS) salida[lang].push({ familia: 'portada', slug: preparado.destino, destino: preparado.destino, input: preparado });
        continue;
      }
      if (preparado.familia === 'etapa') {
        for (const lang of IDIOMAS) salida[lang].push({ familia: 'etapa', slug: preparado.entrada.rd.id, input: preparado });
        continue;
      }
      if (preparado.familia === 'carrera') {
        for (const lang of IDIOMAS) salida[lang].push({ familia: 'carrera', slug: preparado.race.id, input: preparado });
        continue;
      }
      if (preparado.familia === 'calendario') {
        for (const lang of IDIOMAS) salida[lang].push({ familia: 'calendario', slug: 'temporada', input: preparado });
        continue;
      }
      if (preparado.familia === 'regeneradas') {
        for (const lang of IDIOMAS) salida[lang].push({ familia: 'regeneradas', slug: preparado.tipo, input: preparado });
        continue;
      }
      if (preparado.familia === 'hoy') {
        for (const lang of IDIOMAS) salida[lang].push({ familia: 'hoy', slug: 'hoy', input: preparado });
        continue;
      }
      if (preparado.familia === 'mercado') {
        for (const lang of IDIOMAS) salida[lang].push({ familia: 'mercado', slug: 'mercado', input: preparado });
        continue;
      }
      if (preparado.familia === 'videos') {
        for (const lang of IDIOMAS) salida[lang].push({ familia: 'videos', slug: 'videos', input: preparado });
        continue;
      }
      if (preparado.familia === 'resultados') {
        for (const lang of IDIOMAS) salida[lang].push({ familia: 'resultados', slug: 'feed', input: preparado });
        continue;
      }
      if (preparado.familia === 'equipos') {
        for (const lang of IDIOMAS) salida[lang].push({ familia: 'equipos', slug: preparado.slug, input: preparado });
        continue;
      }
      if (preparado.familia === 'inscritos') {
        const { race } = preparado;
        if (race.slug) salida.es.push({ familia: 'inscritos', slug: race.slug, input: preparado });
        if (race.slugEn && (race.nameEn || race.name)) salida.en.push({ familia: 'inscritos', slug: race.slugEn, input: preparado });
        continue;
      }
      if (preparado.rd.slug) salida.es.push({ slug: preparado.rd.slug, input: preparado });
      if (preparado.rd.slugEn && (preparado.race.nameEn || preparado.race.name)) salida.en.push({ slug: preparado.rd.slugEn, input: preparado });
    }
    return salida;
  }

  /**
   * Pinta las jornadas `entradas` (Datos.entradas) y publica las que cambian.
   * Devuelve tiempos, recuentos y claves. `transformar(input)`, para simular un cambio.
   */
  async publicar(entradas, { transformar = null, forzar = false, sello = performance.now() } = {}) {
    const trabajos = this.trabajos(entradas, transformar);
    const inicio = performance.now();
    // Procesos de pintado con que se pinta: si cambian a mitad (código nuevo), lo pintado no es fresco.
    const procesos = this.trabajadores.es;
    const resultados = await Promise.all(Object.entries(trabajos).filter(([, items]) => items.length).map(async ([lang, items]) => {
      // Lotes: IPC con muchos documentos pesa más que el pintado. Pequeños, para que una pintura de la puerta
      // (puerta.mjs), que espera detrás del lote en curso, no tarde más que unos pocos documentos.
      const salida = [];
      const errores = [];
      let ms = 0;
      for (let at = 0; at < items.length; at += LOTE_PINTADO) {
        const parte = await this.pintar(lang, items.slice(at, at + LOTE_PINTADO));
        salida.push(...parte.salida);
        errores.push(...parte.errores);
        ms += parte.ms;
      }
      return { salida, errores, ms };
    }));
    const pintado = performance.now();
    const paginas = resultados.flatMap(result => result.salida);
    const clavesCambiadas = [];
    let bytes = 0;
    let bytesBr = 0;
    const ceder = turnos();
    for (const pagina of paginas) {
      // Comprimir y escribir ocupa el hilo que contesta a la puerta (puerta.mjs): una tanda grande lo retenía más de
      // 4 s. Solo se cede entre página y página: cada una, con sus archivos y su versión, se escribe de una vez.
      await ceder();
      // Ya escrita con datos más recientes (otra pintura que terminó antes): esta no la pisa.
      if ((this.sellos.get(pagina.clave) ?? -Infinity) > sello) continue;
      this.sellos.set(pagina.clave, sello);
      if (procesos === this.trabajadores.es) this.frescas.add(pagina.clave);
      this.publicadas.set(pagina.clave, { raceId: pagina.raceId, dayId: pagina.dayId, ruta: pagina.ruta ?? null });
      if (pagina.ruta != null) this.rutas.set(pagina.ruta, pagina.clave);
      for (const ruta of Object.keys(pagina.archivos || {})) this.rutas.set(ruta, pagina.clave);
      this.pasada?.claves.add(pagina.clave);
      this.quitarRedireccion(pagina.clave);
      // Archivos que acompañan a la página, antes que ella.
      for (const [ruta, texto] of Object.entries(pagina.archivos || {})) {
        const firmaArchivo = createHash('sha1').update(texto).digest('hex');
        if (!forzar && this.firmas.get(ruta) === firmaArchivo) continue;
        this.firmas.set(ruta, firmaArchivo);
        publicarArchivo(join(this.salida, ruta), texto);
      }
      pagina.pagina = conFundido(pagina.pagina);
      const firma = createHash('sha1').update(pagina.pagina).update(pagina.datos ?? '').digest('hex');
      if (!forzar && this.firmas.get(pagina.clave) === firma) continue;
      this.firmas.set(pagina.clave, firma);
      clavesCambiadas.push(pagina.clave);
      const base = pagina.ruta != null ? join(this.salida, pagina.ruta) : join(this.salida, DIRS[pagina.clave.split('/')[0]], pagina.slug);
      if (pagina.datos != null) publicarArchivo(join(this.salida, 'd', `${pagina.clave}.json`), pagina.datos);
      if (pagina.fragmento != null) publicarArchivo(join(this.salida, 'f', `${pagina.clave}.html`), pagina.fragmento);
      bytesBr += publicarArchivo(join(base, 'index.html'), pagina.pagina);
      bytes += Buffer.byteLength(pagina.pagina);
      // La versión al final: una pestaña abierta solo la ve con todo lo anterior escrito.
      escribirAtomico(join(this.salida, 'v', `${pagina.clave}.txt`), pagina.version);
    }
    const fin = performance.now();
    if (this.pasada && resultados.some(result => result.errores.length)) this.pasada.conErrores = true;
    return {
      paginas: paginas.length, cambiadas: clavesCambiadas.length, clavesCambiadas, bytes, bytesBr,
      claves: paginas.map(pagina => pagina.clave),
      errores: resultados.flatMap(result => result.errores),
      pintadoMs: pintado - inicio,
      pintadoCpuMs: resultados.reduce((sum, result) => sum + result.ms, 0),
      escrituraMs: fin - pintado,
      totalMs: fin - inicio,
    };
  }

  /** Publica una carrera y retira lo publicado de ella que ya no existe. */
  async publicarCarrera(raceId, entradas, opciones = {}) {
    const fase = await this.publicar(entradas, opciones);
    if (fase.errores.length) return { ...fase, retiradas: [], redirigidas: [] };
    return { ...fase, ...this.retirarAusentes(fase.claves, (dueño, clave) => enDirectorio(clave) && dueño.raceId === raceId) };
  }

  /** Publica todo lo vigente y retira lo demás, también lo que solo está en disco. */
  async sincronizar(entradas, opciones = {}) {
    const fase = await this.publicar(entradas, opciones);
    // Una página que no se ha podido pintar no ha dejado de existir.
    if (fase.errores.length) return { ...fase, retiradas: [], redirigidas: [] };
    // Solo jornadas e inscritos: el resto de familias se publica aparte (retirarFamilia, cerrarPasada).
    const { retiradas, redirigidas } = this.retirarAusentes(fase.claves, (dueño, clave) => enDirectorio(clave) && dueño.raceId != null);
    return { ...fase, retiradas: [...retiradas, ...this.reconciliar()], redirigidas };
  }

  /** Con todas las jornadas e inscritos pintados en la pasada abierta: retira los que ya no salen. */
  retirarTrasTandas() {
    const vigentes = [...this.pasada.claves].filter(clave => enDirectorio(clave) && this.publicadas.has(clave));
    const { retiradas, redirigidas } = this.retirarAusentes(vigentes, (dueño, clave) => enDirectorio(clave) && dueño.raceId != null);
    return { retiradas: [...retiradas, ...this.reconciliar()], redirigidas };
  }

  retirarAusentes(claves, afecta) {
    const vigentes = new Set(claves);
    const destinoPorDia = new Map();
    for (const clave of claves) {
      // Otra publicación pudo retirarla mientras se escribía la tanda.
      const dueño = this.publicadas.get(clave);
      if (dueño) destinoPorDia.set(`${clave.split('/')[0]}|${dueño.dayId}`, clave);
    }
    const retiradas = [];
    const redirigidas = [];
    for (const [clave, dueño] of [...this.publicadas]) {
      if (!afecta(dueño, clave) || vigentes.has(clave)) continue;
      const destino = destinoPorDia.get(`${clave.split('/')[0]}|${dueño.dayId}`) || null;
      this.retirar(clave, destino);
      (destino ? redirigidas : retiradas).push(clave);
    }
    return { retiradas, redirigidas };
  }

  /** Tras publicar `familia` (carrera, etapa) para `carreras`: retira lo de ellas que ya no sale. */
  retirarFamilia(familia, claves, carreras) {
    const vigentes = new Set(claves);
    const retiradas = [];
    for (const [clave, dueño] of [...this.publicadas]) {
      if (!clave.startsWith(`${familia}-`) || !carreras.has(dueño.raceId) || vigentes.has(clave)) continue;
      this.retirar(clave);
      retiradas.push(clave);
    }
    return retiradas;
  }

  /** Pasada completa: al cerrarla se retira lo que no ha salido, también lo que dejó un proceso anterior. */
  abrirPasada() {
    this.pasada = { claves: new Set(), conErrores: false };
  }

  cerrarPasada() {
    const { claves, conErrores } = this.pasada;
    this.pasada = null;
    const retiradas = [];
    if (!conErrores) {
      for (const [clave, dueño] of [...this.publicadas]) {
        if (enDirectorio(clave) || dueño.raceId == null || claves.has(clave)) continue;
        this.retirar(clave);
        retiradas.push(clave);
      }
    }
    this.guardarEstado();
    return retiradas;
  }

  /** Archivos escritos sin clave propia (`grupo`): se borra lo que estaba en la vez anterior y ya no. */
  retirarRutasAusentes(grupo, vigentes) {
    const retiradas = (this.grupos[grupo] || []).filter(ruta => !vigentes.has(ruta));
    for (const ruta of retiradas) {
      for (const extension of ['', '.br', '.gz']) rmSync(join(this.salida, `${ruta}${extension}`), { force: true });
      this.firmas.delete(ruta);
    }
    this.grupos[grupo] = [...vigentes];
    this.guardarEstado();
    return retiradas;
  }

  /** Publica archivos sueltos (ruta → texto): entre uno y otro cede el turno. */
  async publicarRutas(archivos) {
    const ceder = turnos();
    for (const [ruta, texto] of Object.entries(archivos)) {
      await ceder();
      this.publicarRuta(ruta, texto);
    }
  }

  /** Publica un archivo suelto: datos de la agenda o del cintillo. */
  publicarRuta(ruta, texto) {
    const contenido = ruta.endsWith('.html') ? conFundido(texto) : texto;
    const firma = createHash('sha1').update(contenido).digest('hex');
    if (this.firmas.get(ruta) === firma) return 0;
    this.firmas.set(ruta, firma);
    return publicarArchivo(join(this.salida, ruta), contenido);
  }

  /**
   * Activos nuevos sin repintar: sustituye en lo publicado cada nombre antiguo de `pares` (Map, `/a/…` → `/a/…`)
   * por el nuevo. Recorre HTML y JSON fuera de `a/` y reescribe solo los que cambian, comprimidos antes que el
   * original, como al publicar. `v/` no cambia: los datos de la página son los mismos. Cede cada `trozo` archivos
   * leídos con el recuento { leidos, reescritos }, que también devuelve al final: quien lo recorre atiende entre
   * uno y otro lo que tenga pendiente. Cada archivo se lee y se escribe sin ceder el turno.
   */
  async* reescribirPorTrozos(pares, trozo = 1000) {
    const antiguos = [...pares.keys()];
    const cuenta = { leidos: 0, reescritos: 0 };
    if (!antiguos.length) return cuenta;
    const patron = new RegExp(antiguos.map(nombre => nombre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
    const carpetas = [this.salida];
    while (carpetas.length) {
      const dir = carpetas.pop();
      let entradas;
      // Una carpeta retirada entre dos trozos ya no está.
      try { entradas = readdirSync(dir, { withFileTypes: true }); } catch { continue; }
      for (const entrada of entradas) {
        const ruta = join(dir, entrada.name);
        if (entrada.isDirectory()) {
          if (!(dir === this.salida && entrada.name === 'a')) carpetas.push(ruta);
          continue;
        }
        if (!/\.(html|json)$/.test(entrada.name) || entrada.name.includes('.tmp')) continue;
        if (++cuenta.leidos % trozo === 0) yield { ...cuenta };
        let texto;
        try { texto = readFileSync(ruta, 'utf8'); } catch { continue; }
        if (!texto.includes('/a/')) continue;
        const nuevo = texto.replace(patron, nombre => pares.get(nombre));
        if (nuevo === texto) continue;
        // Lo que se publicó sin comprimir sigue así (index-ruta.html, copiado del sitio base).
        if (existsSync(`${ruta}.br`) || existsSync(`${ruta}.gz`)) publicarArchivo(ruta, nuevo);
        else escribirAtomico(ruta, nuevo);
        cuenta.reescritos++;
      }
    }
    return cuenta;
  }

  /** Retira una página. Con `destino` (clave), su URL pasa a redirigir allí. */
  retirar(clave, destino = null) {
    const [lang, slug] = clave.split('/');
    const ruta = this.publicadas.get(clave)?.ruta;
    if (ruta != null) {
      // Su directorio puede contener las páginas de otras claves: solo su documento.
      for (const extension of ['', '.br', '.gz']) rmSync(join(this.salida, ruta, `index.html${extension}`), { force: true });
    } else {
      rmSync(join(this.salida, DIRS[lang], slug), { recursive: true, force: true });
    }
    for (const raiz of ['d', 'f']) {
      for (const extension of raiz === 'd' ? ['json', 'json.br', 'json.gz'] : ['html', 'html.br', 'html.gz']) {
        rmSync(join(this.salida, raiz, `${clave}.${extension}`), { force: true });
      }
    }
    this.firmas.delete(clave);
    this.frescas.delete(clave);
    this.sellos.delete(clave);
    if (ruta != null && this.rutas.get(ruta) === clave) this.rutas.delete(ruta);
    this.publicadas.delete(clave);
    const version = join(this.salida, 'v', `${clave}.txt`);
    if (destino) {
      // Una pestaña abierta ve el traslado en su siguiente comprobación.
      escribirAtomico(version, `→${rutaDe(destino)}`);
      this.fijarRedireccion(clave, destino);
      // Lo que apuntaba aquí pasa a apuntar al destino final.
      for (const [origen, anterior] of [...this.redirecciones]) if (anterior === clave) this.fijarRedireccion(origen, destino);
    } else {
      rmSync(version, { force: true });
    }
  }

  fijarRedireccion(origen, destino) {
    this.redirecciones.set(origen, destino);
    escribirAtomico(join(this.salida, 'r', `${origen}.txt`), rutaDe(destino));
  }

  quitarRedireccion(clave) {
    if (!this.redirecciones.delete(clave)) return;
    rmSync(join(this.salida, 'r', `${clave}.txt`), { force: true });
  }

  /** Retira lo que hay en disco y no está publicado (cambios con el proceso parado). */
  reconciliar() {
    const raiz = join(this.salida, 'v');
    const huerfanas = [];
    for (const lang of Object.keys(DIRS)) {
      const dir = join(raiz, lang);
      if (!existsSync(dir)) continue;
      for (const nombre of readdirSync(dir)) {
        if (!nombre.endsWith('.txt')) continue;
        const clave = `${lang}/${nombre.slice(0, -4)}`;
        if (this.publicadas.has(clave)) continue;
        // Las trasladadas conservan su marca: la redirección sigue vigente.
        if (readFileSync(join(dir, nombre), 'utf8').startsWith('→')) continue;
        this.retirar(clave);
        huerfanas.push(clave);
      }
    }
    return huerfanas;
  }
}
