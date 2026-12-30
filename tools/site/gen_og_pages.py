import argparse, json, os, html, sys, traceback, re, unicodedata
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from urllib.parse import quote
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
import site_data
from archived_seasons import ROBOTS_INDEX, ROBOTS_NOINDEX, race_robots
from results_routes import (
    result_entry_key,
    result_entry_sort_key,
    result_segment,
    result_stage_label,
    sector_suffixes,
    without_ambiguous_plain_entries,
)

SUPABASE_URL = "https://bcecwlkynpgovnzhbpah.supabase.co"
ANON_KEY = os.environ.get("SUPABASE_ANON_KEY")
BASE_URL = "https://calendariociclismo.app"
BASE_URL_EN = os.environ.get("EN_BASE_URL", "https://calendariociclismo.app/en")
DEFAULT_OG_IMAGE = "https://assets.calendariociclismo.app/og/calendario-ciclismo-2026-12.jpg"
DEFAULT_OG_IMAGE_ALT = "Calendario Ciclismo"

if not ANON_KEY:
    print("FATAL: SUPABASE_ANON_KEY no está definido", file=sys.stderr)
    sys.exit(1)

def supabase_get(path):
    # PostgREST limita cada respuesta a 1000 filas. Paginamos con el header
    # Range hasta agotar resultados (una página corta = fin). Sin esto, las
    # consultas grandes (p. ej. race_days, que ya supera las 1000 filas
    # publicadas) se truncaban silenciosamente y las jornadas con dateKey
    # más tardío (posición >1000 en el orden) no generaban su página.
    # Con el volcado compartido del build (site_data.py) responde en local.
    shared = site_data.get(path)
    if shared is not None:
        return shared
    PAGE = 1000
    all_rows = []
    offset = 0
    while True:
        req = Request(f"{SUPABASE_URL}/rest/v1/{path}")
        req.add_header("apikey", ANON_KEY)
        req.add_header("Authorization", f"Bearer {ANON_KEY}")
        req.add_header("Range-Unit", "items")
        req.add_header("Range", f"{offset}-{offset + PAGE - 1}")
        try:
            with urlopen(req) as res:
                chunk = json.loads(res.read())
        except HTTPError as e:
            body = e.read().decode("utf-8", errors="replace")[:1000]
            print(f"ERROR Supabase {e.code} en {path}\n  body: {body}", file=sys.stderr)
            raise
        except Exception as e:
            print(f"ERROR Supabase en {path}: {e}", file=sys.stderr)
            raise
        # Las respuestas escalares (count(), agregados) no son listas: devolver tal cual.
        if not isinstance(chunk, list):
            return chunk
        all_rows.extend(chunk)
        if len(chunk) < PAGE:
            break
        offset += PAGE
    return all_rows

def supabase_rpc(fn, payload=None):
    # POST a /rest/v1/rpc/<fn>. Se pagina con Range igual que supabase_get: hoy
    # startlist_counts() devuelve ~410 filas, pero si el catálogo crece más allá
    # de 1000 PostgREST truncaría la respuesta EN SILENCIO (el mismo fallo que
    # documenta supabase_get para race_days).
    shared = site_data.rpc(fn) if payload is None else None
    if shared is not None:
        return shared
    PAGE = 1000
    all_rows = []
    offset = 0
    body = json.dumps(payload or {}).encode("utf-8")
    while True:
        req = Request(f"{SUPABASE_URL}/rest/v1/rpc/{fn}", data=body, method="POST")
        req.add_header("apikey", ANON_KEY)
        req.add_header("Authorization", f"Bearer {ANON_KEY}")
        req.add_header("Content-Type", "application/json")
        req.add_header("Range-Unit", "items")
        req.add_header("Range", f"{offset}-{offset + PAGE - 1}")
        try:
            with urlopen(req) as res:
                chunk = json.loads(res.read())
        except HTTPError as e:
            detail = e.read().decode("utf-8", errors="replace")[:1000]
            print(f"ERROR Supabase {e.code} en rpc/{fn}\n  body: {detail}", file=sys.stderr)
            raise
        except Exception as e:
            print(f"ERROR Supabase en rpc/{fn}: {e}", file=sys.stderr)
            raise
        if not isinstance(chunk, list):
            return chunk
        all_rows.extend(chunk)
        if len(chunk) < PAGE:
            break
        offset += PAGE
    return all_rows

def esc(s):
    if s is None: return ""
    return html.escape(str(s), quote=True)

def norm_txt(s):
    s = unicodedata.normalize("NFKD", (s or "")).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s

def canonical_group_key(rd):
    """Agrupa posibles slugs duplicados de una misma jornada para elegir canónico."""
    rid = str(rd.get("raceId") or "")
    sn = str(rd.get("stageNumber") if rd.get("stageNumber") is not None else "")
    dk = str(rd.get("dateKey") or "")
    st = norm_txt(rd.get("startLocation") or "")
    fn = norm_txt(rd.get("finishLocation") or "")
    return "|".join([rid, sn, dk, st, fn])

# ── JSON-LD helpers ─────────────────────────────────────────
def json_ld_script(obj):
    """Serializa un objeto JSON-LD listo para <script>."""
    # separators sin espacios redundantes; ensure_ascii=False para conservar tildes
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))

def breadcrumb_list(items):
    """items: list de (name, url). url=None omite el campo."""
    element = []
    for i, (name, url) in enumerate(items, start=1):
        li = {"@type": "ListItem", "position": i, "name": name}
        if url:
            li["item"] = url
        element.append(li)
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": element,
    }

def stage_event_bounds(rd, date_key):
    """startDate y endDate del SportsEvent de una jornada: salida y llegada
    estimada con hora y zona (ISO 8601) si existen; si no, la fecha. Así
    buscadores y LLM conocen la hora exacta sin depender del JS."""
    start = rd.get("neutralStartTimeUtc") or date_key or None
    end = rd.get("estimatedFinishTimeUtc") or start
    return start, end


def sports_event(name, start_date, end_date, url, description,
                 image=None, location_name=None, location_country=None,
                 cancelled=False,
                 date_published=None, date_modified=None,
                 organizer_url=None, same_as=None, organizer_name=None,
                 sport="Ciclismo en ruta"):
    # Google solo considera elegible un Event con nombre, fecha y ubicación
    # física. No publicamos un SportsEvent parcial: el resto del JSON-LD y del
    # SEO de la página se conserva.
    if not (name and start_date and end_date and location_name and location_country):
        return None
    ev = {
        "@context": "https://schema.org",
        "@type": "SportsEvent",
        "name": name,
        "url": url,
        "description": description,
        "sport": sport,
        "eventStatus": ("https://schema.org/EventCancelled" if cancelled
                        else "https://schema.org/EventScheduled"),
        "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
    }
    # Organizador: la propia carrera con su web oficial. Sin web se omite;
    # Calendario Ciclismo no organiza las pruebas.
    if organizer_name and organizer_url:
        ev["organizer"] = {
            "@type": "Organization",
            "name": organizer_name,
            "url": organizer_url,
        }
    if start_date:      ev["startDate"]     = start_date
    if end_date:        ev["endDate"]       = end_date
    if date_published:  ev["datePublished"] = date_published
    if date_modified:   ev["dateModified"]  = date_modified
    if image:           ev["image"]         = image
    ev["location"] = {
        "@type": "Place",
        "name": location_name,
        "address": {
            "@type": "PostalAddress",
            "addressCountry": location_country,
        },
    }
    ev["mainEntityOfPage"] = {
        "@type": "WebPage",
        "@id": url,
    }
    if same_as:
        ev["sameAs"] = same_as
    return ev

def item_list(name, items):
    """items: list de (position, name, url)."""
    return {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": name,
        "numberOfItems": len(items),
        "itemListElement": [
            {"@type": "ListItem", "position": pos, "name": n, "url": u}
            for pos, n, u in items
        ],
    }

# ── Shell compartido (header + footer) ─────────────────────
# Paridad con jornada.html / competicion.html / inscritos.html.
# Uso de rutas absolutas (/js/..., /css/...) porque estas páginas viven
# bajo /jornada/<slug>/ etc.
SITE_HEADER_HTML = (
    # Header común montado en runtime por js/header.js (fuente única).
    # data-back → estas subpáginas muestran el botón "← Volver".
    '<header class="site-header" id="siteHeader" data-back></header>'
    '<script type="module" src="/js/header.js"></script>'
)

_FOOTER_YEAR = datetime.now(ZoneInfo("Europe/Madrid")).year

SITE_FOOTER_HTML = (
    '<footer class="site-footer">'
    f'<p>&copy; {_FOOTER_YEAR} Calendario Ciclismo - Ideado y editado por '
    '<a href="https://danisanchez.info" target="_blank" rel="noopener">Dani&nbsp;S&aacute;nchez</a> '
    '- <a href="/privacidad.html">Privacidad</a> - <a href="/terminos.html">T&eacute;rminos</a></p>'
    '</footer>'
)

SITE_FOOTER_HTML_EN = (
    '<footer class="site-footer">'
    f'<p>&copy; {_FOOTER_YEAR} Calendario Ciclismo - Created and edited by '
    '<a href="https://danisanchez.info" target="_blank" rel="noopener">Dani&nbsp;S&aacute;nchez</a> '
    '- <a href="/en/privacy/">Privacy</a> - <a href="/en/terms/">Terms</a></p>'
    '</footer>'
)

# Contenido SEO presente en el DOM pero oculto visualmente (sr-only).
# Los crawlers lo leen del HTML; el usuario ve el .prerender-loading.
# Al hidratar, la SPA hace content.innerHTML = html y borra ambos.
PRERENDER_STYLE = (
    '<style>'
    '.static-prerender{position:absolute!important;width:1px;height:1px;'
    'padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);'
    'clip-path:inset(50%);white-space:nowrap;border:0}'
    '.static-prerender--visible{position:static!important;width:auto;height:auto;'
    'padding:0;margin:0;overflow:visible;clip:auto;clip-path:none;'
    'white-space:normal;border:0}'
    '.prerender-loading{display:flex;flex-direction:column;align-items:center;'
    'justify-content:center;gap:.9rem;padding:4rem 1.5rem;min-height:50vh}'
    '.prerender-loading__dots{display:flex;gap:.4rem}'
    '.prerender-loading__dots span{width:8px;height:8px;border-radius:50%;'
    'background:var(--accent);opacity:.3;'
    'animation:pr-dot 1.2s ease-in-out infinite}'
    '.prerender-loading__dots span:nth-child(2){animation-delay:.2s}'
    '.prerender-loading__dots span:nth-child(3){animation-delay:.4s}'
    '@keyframes pr-dot{0%,80%,100%{opacity:.3;transform:scale(1)}'
    '40%{opacity:1;transform:scale(1.3)}}'
    '</style>'
)

PRERENDER_LOADING_HTML = (
    '<div class="prerender-loading" aria-hidden="true">'
    '<div class="prerender-loading__dots">'
    '<span></span><span></span><span></span>'
    '</div></div>'
)

JORNADA_SCRIPT = "/js/jornada.js"
COMPETICION_SCRIPT = "/js/competicion.js"
APP_STYLESHEET = "/css/app.css"


def page_stylesheets(spa_script):
    """Hojas de estilo de la página: app.css y, en las páginas que muestran
    clasificaciones, orden de salida o ciclocross, resultados.css."""
    links = f'<link rel="stylesheet" href="{APP_STYLESHEET}">'
    if spa_script in ("/js/resultados.js", "/js/orden-salida.js", "/js/cx-race.js", "/js/ciclocross.js"):
        links += '\n<link rel="stylesheet" href="/css/resultados.css">'
    return links

# Assets de MapLibre (CSS + JS) para las páginas de /mapa/. El <script>
# es clásico (no módulo) → define window.maplibregl antes de que el
# módulo diferido mapa-pub.js se ejecute. Espejo de mapa.html. Sin esto,
# initRouteMap encuentra `typeof maplibregl === 'undefined'` y sale en
# silencio → mapa en blanco en TODOS los navegadores.
# Con `defer` no bloquea el pintado (≈210 KB gzip) y conserva ese orden: los
# scripts diferidos y los módulos se ejecutan en el orden del documento.
LEAFLET_HEAD = (
    '<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">'
    '<link rel="preconnect" href="https://tiles.openfreemap.org">'
    '<script defer src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>'
)

def page_id_meta(page_ids):
    """Identificadores de la página para que la SPA omita la resolución
    slug→id: {"race-day-id": ..., "race-id": ..., "cx-race-id": ...}."""
    return "".join(
        f'\n<meta name="cc:{name}" content="{esc(value)}">'
        for name, value in (page_ids or {}).items() if value
    )


# ── Página HTML base ───────────────────────────────────────
def og_page(title, description, canonical_url,
            og_image=None,
            body_html="", json_ld_objs=None,
            container_id="jornadaContent", spa_script=JORNADA_SCRIPT,
            main_class="",
            prerender_visible=True, show_loading=True,
            date_published=None, date_modified=None,
            head_extra="", robots=ROBOTS_INDEX, en_url=None, page_ids=None):
    img     = og_image if og_image and og_image.startswith("http") else DEFAULT_OG_IMAGE
    img_alt = DEFAULT_OG_IMAGE_ALT
    hreflang_en = f'\n<link rel="alternate" hreflang="en" href="{esc(en_url)}">' if en_url else ''
    # Asignar id estable según @type para que la SPA pueda sobrescribirlos
    # sin duplicar bloques. Fallback: sin id.
    ld_tags = ""
    for obj in (json_ld_objs or []):
        if not isinstance(obj, dict):
            continue
        t = obj.get("@type") if isinstance(obj, dict) else None
        graph = obj.get("@graph") if isinstance(obj, dict) else None
        is_videos = (
            t == "VideoObject"
            or (isinstance(graph, list) and graph
                and all(isinstance(n, dict) and n.get("@type") == "VideoObject" for n in graph))
        )
        if   t == "SportsEvent":    sid = ' id="jsonld-main"'
        elif t == "BreadcrumbList": sid = ' id="jsonld-breadcrumbs"'
        elif is_videos:             sid = ' id="jsonld-videos"'
        else:                       sid = ""
        ld_tags += f'\n<script type="application/ld+json"{sid}>{json_ld_script(obj)}</script>'

    return f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="color-scheme" content="light dark">
<script>!function(){{var t;try{{t=localStorage.getItem("cc-theme")}}catch(e){{}}var l="light"===t||"dark"!==t&&window.matchMedia("(prefers-color-scheme: light)").matches,d=document.documentElement;d.classList.toggle("light",l);d.classList.toggle("dark",!l);d.style.backgroundColor=l?"#eef1f5":"#0b0c0f";d.style.colorScheme="light"===t?"light only":"dark"===t?"dark":"light dark"}}()</script>
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="#222429" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="robots" content="{esc(robots)}">
<meta name="apple-itunes-app" content="app-id=6761902611">{f'<meta name="date" content="{esc(date_published)}">' if date_published else ''}{f'<meta name="last-modified" content="{esc(date_modified)}">' if date_modified else ''}
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<link rel="canonical" href="{esc(canonical_url)}">
<link rel="alternate" hreflang="es" href="{esc(canonical_url)}">{hreflang_en}
<link rel="alternate" hreflang="x-default" href="{esc(canonical_url)}">
<link rel="alternate" type="application/atom+xml" title="Calendario Ciclismo - Próximas jornadas" href="{BASE_URL}/atom.xml">
<link rel="alternate" type="text/plain" title="LLMs.txt" href="{BASE_URL}/llms.txt">
<link rel="preconnect" href="https://bcecwlkynpgovnzhbpah.supabase.co" crossorigin>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="preconnect" href="https://assets.calendariociclismo.app">{page_id_meta(page_ids)}
<meta property="og:type" content="website">
<meta property="og:locale" content="es_ES">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(canonical_url)}">
<meta property="og:image" content="{esc(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{esc(img_alt)}">
<meta property="og:site_name" content="Calendario Ciclismo">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(description)}">
<meta name="twitter:image" content="{esc(img)}">
<meta name="twitter:image:alt" content="{esc(img_alt)}">{ld_tags}
<script src="/js/theme.js"></script>
{page_stylesheets(spa_script)}
{PRERENDER_STYLE}
<link rel="icon" type="image/x-icon" href="/favicon.ico">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
{head_extra}
</head>
<body>
{SITE_HEADER_HTML}
<main id="{container_id}"{f' class="{main_class}"' if main_class else ''}>
<div class="{'static-prerender static-prerender--visible' if prerender_visible else 'static-prerender'}">
{body_html}
</div>
{PRERENDER_LOADING_HTML if show_loading else ''}
</main>
{SITE_FOOTER_HTML}
<script src="/js/config.js"></script>
<script src="/js/cookie-consent.js"></script>
<script src="/js/analytics.js"></script>
<script type="module" src="{spa_script}"></script>
<script src="/js/apps-modal.js"></script>
<script src="/js/lang-switch.js"></script>
</body>
</html>"""

# ── Body builders (contenido pre-renderizado dentro de .static-prerender) ─
def breadcrumb_html(items):
    """items: list de (name, url). Última entrada sin enlace."""
    parts = []
    for i, (name, url) in enumerate(items):
        sep = ' › ' if i > 0 else ''
        if url and i < len(items) - 1:
            parts.append(f'{sep}<a href="{esc(url)}">{esc(name)}</a>')
        else:
            parts.append(f'{sep}<span>{esc(name)}</span>')
    return f'<nav aria-label="Migas de pan" class="crumbs">{"".join(parts)}</nav>'

def jornada_body(display_title, fecha_larga, description, km,
                 start_loc, finish_loc, same_or_one, crumbs,
                 links_paragraph=""):
    parts = [breadcrumb_html(crumbs)]
    parts.append(f'<h1>{esc(display_title)}</h1>')
    if fecha_larga:
        cap = fecha_larga[0].upper() + fecha_larga[1:]
        parts.append(f'<p class="static-date">{esc(cap)}</p>')
    parts.append(f'<p>{esc(description)}</p>')
    if km:
        parts.append(f'<p class="static-meta"><strong>Distancia:</strong> {esc(str(km).replace(".", ","))} km</p>')
    if start_loc:
        route = start_loc if same_or_one else f"{start_loc} → {finish_loc}"
        parts.append(f'<p class="static-meta"><strong>Recorrido:</strong> {esc(route)}</p>')
    parts.append(links_paragraph)
    return ''.join(parts)

def competicion_body(display_title, description, start, end, crumbs, race, stages=None):
    parts = [breadcrumb_html(crumbs)]
    parts.append(f'<h1>{esc(display_title)}</h1>')
    if start or end:
        parts.append(f'<p class="static-date">{esc(date_range_es(start, end))}</p>')
    parts.append(f'<p>{esc(description)}</p>')
    sl_url = startlist_url(race)
    if sl_url:
        parts.append(f'<p class="static-meta static-links"><a href="{esc(sl_url)}">Dorsales e inscritos</a></p>')
    if stages:
        items = []
        for s in stages:
            s_slug = s.get("slug", "")
            sn = s.get("stageNumber")
            label = stage_label(sn) if sn is not None else "Jornada"
            s_start = s.get("startLocation") or ""
            s_finish = s.get("finishLocation") or ""
            route = s_start if (not s_finish or s_start == s_finish) else f"{s_start} › {s_finish}"
            km_s = s.get("distanceKm")
            km_part = f" · {str(km_s).replace('.', ',')} km" if km_s else ""
            text = f"{label}: {route}{km_part}" if route else label
            if s.get("isRestDay"):
                items.append(f'<li class="static-rest">{esc(label)}: Descanso</li>')
            else:
                extra = links_html(stage_page_links(s, race), labels={
                    "perfil": "Perfil", "mapa": "Mapa"})
                items.append(f'<li><a href="{BASE_URL}/jornada/{quote(s_slug)}/">{esc(text)}</a>'
                             + (f' · {extra}' if extra else '') + '</li>')
        parts.append(f'<h2>Etapas</h2><ul class="static-stage-list">{"".join(items)}</ul>')
    return ''.join(parts)

def inscritos_body(display_title, description, crumbs, date_text="", context_html=""):
    parts = [breadcrumb_html(crumbs)]
    parts.append(f'<h1>{esc(display_title)}</h1>')
    if date_text:
        parts.append(f'<p class="static-date">{esc(date_text)}</p>')
    parts.append(f'<p>{esc(description)}</p>')
    parts.append(context_html)
    return ''.join(parts)

def start_order_body(display_title, description, crumbs):
    parts = [breadcrumb_html(crumbs)]
    parts.append(f'<h1>{esc(display_title)}</h1>')
    parts.append(f'<p>{esc(description)}</p>')
    return ''.join(parts)

# ── Artículos para nombres de carreras ──
# Espejo de articuloNombre() en js/shared.js. Una sola heurística para las
# descriptions de jornada, competición, inscritos, orden de salida, perfil,
# mapa y resultados.
# Devuelve «el», «la», «los» o «las». Femenino por defecto («la París-Tours»,
# «la Milán-San Remo»: clásica). Masculinos por primera palabra o por patrón.
MASCULINOS_NOMBRE = ["tour","giro","gran","grande","campeonato","criterium",
                     "circuito","circuit","grand","trofeo","trophee",
                     "memorial","premio","prix","open","paris","eschborn","o","gp",
                     "chrono","omloop","kuurne-bruselas-kuurne"]
def articulo_nombre(name):
    nl = unicodedata.normalize("NFD", (name or "").strip().lower())
    nl = "".join(c for c in nl if not unicodedata.combining(c))
    first = nl.split()[0] if nl else ""
    # Plurales: «los Juegos del Mediterráneo», «los Cuatro Días de Dunkerque».
    if first == "juegos" or re.match(r"(dos|tres|cuatro|cinco|seis|siete) dias\b", nl):
        return "los"
    if first in MASCULINOS_NOMBRE:
        return "el"
    # «X Tour» (UAE Tour, Renewi Tour…), «X Omloop» (EPZ Omloop van Borsele),
    # «X GP» / «X Grand Prix» (Rhodes GP, Orlen Nations Grand Prix) y
    # «Grote Prijs» / «Velika Nagrada» (gran premio): masculino aunque la
    # palabra clave no vaya primera.
    if re.search(r"\b(tour|omloop)\b|\b(gp|grand prix)$|^(grote prijs|velika nagrada)\b", nl):
        return "el"
    return "la"

# Nombres que ya empiezan por artículo («La Vuelta», «La Polynormande», «Il
# Lombardia»): la descripción no antepone otro («de la La Vuelta»). Espejo en
# js/shared.js.
def lleva_articulo(name):
    first = (name or "").strip().lower().split(" ")[0]
    return first in ("la", "el", "las", "los", "il")

def con_articulo(name, label=None, art=None):
    """«el Tour de Francia» / «La Vuelta». `label` sustituye al nombre en el texto."""
    label = label or name
    if lleva_articulo(name):
        return label
    return f"{art or articulo_nombre(name)} {label}"

def _clave_nombre(text):
    """Minúsculas sin tildes, espacios ni signos: «Paris-Chauny» == «París Chauny»."""
    base = unicodedata.normalize("NFD", (text or "").lower())
    return re.sub(r"[\W_]+", "", "".join(c for c in base if not unicodedata.combining(c)))

def nombre_original_distinto(name, original):
    """Nombre original para mostrar entre paréntesis, o «» si repite el nombre propio.

    Se repite cuando, sin tildes, mayúsculas ni signos, el original es igual al
    nombre o está contenido en él («Il Lombardia (Il Lombardia)», «Chrono des
    Nations femenina (Chrono des Nations)»). Espejo en js/shared.js
    (originalNameDistinto)."""
    original = (original or "").strip()
    clave = _clave_nombre(original)
    return "" if not clave or clave in _clave_nombre(name) else original

_DE_ARTICULO = {"el": "del", "la": "de la", "los": "de los", "las": "de las"}

def de_articulo(name, art=None):
    """«del» / «de la» / «de los» / «de las» / «de» (nombre con artículo propio: «de La Vuelta»)."""
    if lleva_articulo(name):
        return "de"
    return _DE_ARTICULO.get(art or articulo_nombre(name), "de la")

# Nombre con el que se busca la carrera cuando difiere del nombre de marca.
# Clave: slug sin el sufijo de año. Espejo en js/shared.js (raceSearchName).
NOMBRE_BUSQUEDA = {
    "la-vuelta": "Vuelta a España",
    "la-vuelta-femenina": "Vuelta a España Femenina",
}

def race_search_name(race):
    base = re.sub(r"-\d{4}$", "", race.get("slug") or "")
    return NOMBRE_BUSQUEDA.get(base) or race.get("name", "")

# ── Formateo de fechas (paridad con updateSeoCompeticion en js/competicion.js) ──
MESES = ["enero","febrero","marzo","abril","mayo","junio",
         "julio","agosto","septiembre","octubre","noviembre","diciembre"]
MONTHS_EN = ["January","February","March","April","May","June",
             "July","August","September","October","November","December"]

def format_day_month(date_key, include_month):
    """'2026-08-22', True → '22 de agosto'; False → '22'."""
    try:
        y, m, d = [int(x) for x in date_key.split("-")]
        return f"{d} de {MESES[m-1]}" if include_month else str(d)
    except Exception:
        return date_key

def format_full_date(date_key):
    """'2026-08-22' → '22 de agosto de 2026'."""
    try:
        y, m, d = [int(x) for x in date_key.split("-")]
        return f"{d} de {MESES[m-1]} de {y}"
    except Exception:
        return date_key

DIAS_SEMANA = ["lunes","martes","miércoles","jueves","viernes","sábado","domingo"]

def format_weekday_full_date(date_key):
    """Fecha SEO española con día de la semana, sin depender del locale."""
    try:
        from datetime import date as _dt_date
        civil = _dt_date.fromisoformat(date_key)
        return f"{DIAS_SEMANA[civil.weekday()]}, {format_full_date(date_key)}"
    except (TypeError, ValueError):
        return date_key

def format_weekday_date(date_key):
    """'2026-06-20' → 'Sábado 20 de junio' (día capitalizado, sin año).

    Para descripciones donde la fecha ABRE frase (resultados): el día de
    la semana va en mayúscula inicial. Sin año (la carrera ya lo lleva)."""
    try:
        from datetime import date as _dt_date
        y, m, d = [int(x) for x in date_key.split("-")]
        dia = DIAS_SEMANA[_dt_date(y, m, d).weekday()]
        return f"{dia.capitalize()} {d} de {MESES[m-1]}"
    except Exception:
        return date_key

# Nombres de país en español por código ISO-3166-1 alfa-2 (minúscula).
# Cubre todas las nacionalidades en uso en el catálogo de corredores + margen.
PAIS_ES = {
    "ad":"Andorra","ae":"Emiratos Árabes Unidos","af":"Afganistán","al":"Albania",
    "am":"Armenia","ao":"Angola","ar":"Argentina","at":"Austria","au":"Australia",
    "az":"Azerbaiyán","ba":"Bosnia y Herzegovina","be":"Bélgica","bf":"Burkina Faso",
    "bg":"Bulgaria","bh":"Baréin","bj":"Benín","bm":"Bermudas","bo":"Bolivia",
    "br":"Brasil","by":"Bielorrusia","ca":"Canadá","cd":"República Democrática del Congo",
    "ch":"Suiza","cl":"Chile","cn":"China","co":"Colombia","cr":"Costa Rica",
    "cu":"Cuba","cy":"Chipre","cz":"Chequia","de":"Alemania","dk":"Dinamarca",
    "dz":"Argelia","ec":"Ecuador","ee":"Estonia","er":"Eritrea","es":"España",
    "et":"Etiopía","fi":"Finlandia","fr":"Francia","gb":"Reino Unido","ge":"Georgia",
    "gr":"Grecia","gt":"Guatemala","gu":"Guam","hk":"Hong Kong","hn":"Honduras",
    "hr":"Croacia","hu":"Hungría","id":"Indonesia","ie":"Irlanda","il":"Israel",
    "in":"India","ir":"Irán","is":"Islandia","it":"Italia","jp":"Japón",
    "ke":"Kenia","kg":"Kirguistán","kr":"Corea del Sur","kz":"Kazajistán","la":"Laos",
    "lt":"Lituania","lu":"Luxemburgo","lv":"Letonia","ma":"Marruecos","mc":"Mónaco",
    "mn":"Mongolia","mt":"Malta","mu":"Mauricio","mx":"México","my":"Malasia",
    "nl":"Países Bajos","no":"Noruega","nz":"Nueva Zelanda","pa":"Panamá",
    "ph":"Filipinas","pl":"Polonia","pt":"Portugal","py":"Paraguay","ro":"Rumanía",
    "rs":"Serbia","ru":"Rusia","rw":"Ruanda","sa":"Arabia Saudí","se":"Suecia",
    "si":"Eslovenia","sk":"Eslovaquia","sv":"El Salvador","th":"Tailandia",
    "tr":"Turquía","tw":"Taiwán","tz":"Tanzania","ua":"Ucrania","ug":"Uganda",
    "us":"Estados Unidos","uy":"Uruguay","uz":"Uzbekistán","ve":"Venezuela",
    "vn":"Vietnam","xk":"Kosovo","za":"Sudáfrica",
}

def pais_es(code):
    """ISO-2 minúscula → nombre de país en español, o '' si no se conoce."""
    return PAIS_ES.get((code or "").lower(), "")

# Nombres de país en inglés por ISO-2 (espejo EN de PAIS_ES).
COUNTRY_EN = {
    "ad":"Andorra","ae":"United Arab Emirates","af":"Afghanistan","al":"Albania",
    "am":"Armenia","ao":"Angola","ar":"Argentina","at":"Austria","au":"Australia",
    "az":"Azerbaijan","ba":"Bosnia and Herzegovina","be":"Belgium","bf":"Burkina Faso",
    "bg":"Bulgaria","bh":"Bahrain","bj":"Benin","bm":"Bermuda","bo":"Bolivia",
    "br":"Brazil","by":"Belarus","ca":"Canada","cd":"DR Congo",
    "ch":"Switzerland","cl":"Chile","cn":"China","co":"Colombia","cr":"Costa Rica",
    "cu":"Cuba","cy":"Cyprus","cz":"Czechia","de":"Germany","dk":"Denmark",
    "dz":"Algeria","ec":"Ecuador","ee":"Estonia","er":"Eritrea","es":"Spain",
    "et":"Ethiopia","fi":"Finland","fr":"France","gb":"United Kingdom","ge":"Georgia",
    "gr":"Greece","gt":"Guatemala","gu":"Guam","hk":"Hong Kong","hn":"Honduras",
    "hr":"Croatia","hu":"Hungary","id":"Indonesia","ie":"Ireland","il":"Israel",
    "in":"India","ir":"Iran","is":"Iceland","it":"Italy","jp":"Japan",
    "ke":"Kenya","kg":"Kyrgyzstan","kr":"South Korea","kz":"Kazakhstan","la":"Laos",
    "lt":"Lithuania","lu":"Luxembourg","lv":"Latvia","ma":"Morocco","mc":"Monaco",
    "mn":"Mongolia","mt":"Malta","mu":"Mauritius","mx":"Mexico","my":"Malaysia",
    "nl":"Netherlands","no":"Norway","nz":"New Zealand","pa":"Panama",
    "ph":"Philippines","pl":"Poland","pt":"Portugal","py":"Paraguay","ro":"Romania",
    "rs":"Serbia","ru":"Russia","rw":"Rwanda","sa":"Saudi Arabia","se":"Sweden",
    "si":"Slovenia","sk":"Slovakia","sv":"El Salvador","th":"Thailand",
    "tr":"Türkiye","tw":"Taiwan","tz":"Tanzania","ua":"Ukraine","ug":"Uganda",
    "us":"United States","uy":"Uruguay","uz":"Uzbekistan","ve":"Venezuela",
    "vn":"Vietnam","xk":"Kosovo","za":"South Africa",
}

def country_en(code):
    """ISO-2 minúscula → nombre de país en inglés, o '' si no se conoce."""
    return COUNTRY_EN.get((code or "").lower(), "")

WEEKDAYS_EN = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]

def format_weekday_date_en(date_key):
    """'2026-06-20' → 'Saturday 20 June' (weekday capitalised, no year).

    Para descripciones EN donde la fecha cierra frase (resultados)."""
    try:
        from datetime import date as _dt_date
        y, m, d = [int(x) for x in date_key.split("-")]
        wd = WEEKDAYS_EN[_dt_date(y, m, d).weekday()]
        return f"{wd} {d} {MONTHS_EN[m-1]}"
    except Exception:
        return date_key

def format_weekday_full_date_en(date_key):
    """'2026-07-18' → 'Saturday 18 July 2026' (weekday + año, para jornada EN)."""
    try:
        from datetime import date as _dt_date
        y, m, d = [int(x) for x in date_key.split("-")]
        wd = WEEKDAYS_EN[_dt_date(y, m, d).weekday()]
        return f"{wd} {d} {MONTHS_EN[m-1]} {y}"
    except Exception:
        return date_key

def format_full_date_en(date_key):
    """'2026-08-22' → '22 August 2026' (paridad seoLongDate EN en js/shared.js)."""
    try:
        y, m, d = [int(x) for x in date_key.split("-")]
        return f"{d} {MONTHS_EN[m-1]} {y}"
    except Exception:
        return date_key

def race_description_en(title_en, start, end, one_day, stages_count=0, total_km=0):
    """Descripción EN de una competición. Paridad: updateSeoCompeticion (EN) en js/competicion.js."""
    if one_day and (end or start):
        return (f"{title_en} takes place on {format_full_date_en(end or start)}. "
                "Route, profile, schedule and how to watch on TV and streaming.")
    if start and end and start != end:
        same_month = start[:7] == end[:7]
        start_txt = str(int(start[8:10])) if same_month else f"{int(start[8:10])} {MONTHS_EN[int(start[5:7]) - 1]}"
        if stages_count > 1 and total_km > 0:
            return (f"{title_en} runs from {start_txt} to {format_full_date_en(end)}: "
                    f"{stages_count} stages and {total_km} km. Route, profiles, schedule and TV.")
        return (f"{title_en} runs from {start_txt} to {format_full_date_en(end)}. "
                "Stages, route, schedule and how to watch on TV and streaming.")
    if start or end:
        return (f"{title_en} takes place on {format_full_date_en(start or end)}. "
                "Route, profile, schedule and how to watch on TV and streaming.")
    return f"{title_en}: stages, route, schedule and how to watch on TV and streaming."

def ordinal_etapa(n):
    if n == 0: return "prólogo"
    return f"etapa {n}"

def stage_label(n):
    if n is None: return ""
    n = int(n)
    if n == 0: return "Prólogo"
    return f"Etapa {n}"

def date_range_es(start, end):
    """'2026-08-22', '2026-09-13' → 'Del 22 de agosto al 13 de septiembre de 2026'."""
    if start and end and start != end:
        return f"Del {format_day_month(start, start[:7] != end[:7])} al {format_full_date(end)}"
    return format_full_date(start or end) if (start or end) else ""

def date_range_en(start, end):
    """'2026-08-22', '2026-09-13' → '22 August – 13 September 2026'."""
    if start and end and start != end:
        start_txt = (str(int(start[8:10])) if start[:7] == end[:7]
                     else f"{int(start[8:10])} {MONTHS_EN[int(start[5:7]) - 1]}")
        return f"{start_txt} – {format_full_date_en(end)}"
    return format_full_date_en(start or end) if (start or end) else ""

# Páginas propias de una jornada, con las condiciones de publicación del
# sitemap (gen_sitemap.road_sections): perfil con elevationProfile visible,
# mapa con routeGpxUrl y resultados en toda jornada que no sea descanso.
STAGE_LINK_LABELS = {
    "es": {"perfil": "Perfil de elevación", "mapa": "Mapa del recorrido", "resultados": "Resultados"},
    "en": {"perfil": "Elevation profile", "mapa": "Route map", "resultados": "Results"},
}

def stage_page_links(rd, race, lang="es", skip=()):
    """[(clave, url)] de perfil, mapa y resultados de una jornada."""
    if not rd or rd.get("isRestDay"):
        return []
    is_en = lang == "en"
    base = BASE_URL_EN if is_en else BASE_URL
    day_slug = (rd.get("slugEn") or rd.get("slug")) if is_en else rd.get("slug")
    links = []
    if day_slug and rd.get("elevationProfile") and not rd.get("profileNotViewable"):
        links.append(("perfil", f"{base}/{'profile' if is_en else 'perfil'}/{quote(day_slug)}/"))
    if day_slug and rd.get("routeGpxUrl"):
        links.append(("mapa", f"{base}/{'route-map' if is_en else 'mapa'}/{quote(day_slug)}/"))
    race_slug = race.get("slugEn") if is_en else race.get("slug")
    one_day = race.get("raceFormat") == "one_day"
    stage_num = None if one_day else rd.get("stageNumber")
    if race_slug and (one_day or stage_num is not None):
        suffix = stage_suffix_by_day.get(rd.get("id"), "") if stage_num is not None else ""
        seg = result_segment(stage_num, suffix, is_en=is_en)
        links.append(("resultados", f"{base}/{'results' if is_en else 'resultados'}/{quote(race_slug)}/"
                      + (f"{seg}/" if seg else "")))
    return [(key, url) for key, url in links if key not in skip]

def startlist_url(race, lang="es"):
    """URL de inscritos de una carrera con equipos cargados (criterio del sitemap)."""
    is_en = lang == "en"
    slug = race.get("slugEn") if is_en else race.get("slug")
    if not slug or not sl_team_counts.get(race.get("id")):
        return None
    return f"{BASE_URL_EN}/startlist/{quote(slug)}/" if is_en else f"{BASE_URL}/inscritos/{quote(slug)}/"

def links_html(links, lang="es", labels=None):
    """Enlaces [(clave, url)] separados por « · »; `labels` sustituye los textos."""
    names = {**STAGE_LINK_LABELS[lang], **(labels or {})}
    return " · ".join(f'<a href="{esc(url)}">{esc(names.get(key, key))}</a>' for key, url in links)

def page_links_html(rd, race, lang="es", skip=()):
    """Párrafo con las páginas propias de la jornada y los inscritos de su carrera."""
    links = stage_page_links(rd, race, lang, skip)
    sl_url = startlist_url(race, lang)
    if sl_url:
        links.append(("inscritos", sl_url))
    if not links:
        return ""
    labels = {"inscritos": "Startlist" if lang == "en" else "Dorsales e inscritos"}
    return f'<p class="static-meta static-links">{links_html(links, lang, labels)}</p>'

SITE_HEADER_HTML_EN = (
    # Idéntico al ES; js/header.js detecta el idioma por la ruta /en/.
    '<header class="site-header" id="siteHeader" data-back></header>'
    '<script type="module" src="/js/header.js"></script>'
)

def og_page_en(title, description, canonical_url,
               es_url=None,
               og_image=None,
               body_html="", json_ld_objs=None,
               container_id="jornadaContent", spa_script=JORNADA_SCRIPT,
               main_class="",
               prerender_visible=True, show_loading=True,
               date_published=None, date_modified=None,
               head_extra="", robots=ROBOTS_INDEX, page_ids=None):
    img     = og_image if og_image and og_image.startswith("http") else DEFAULT_OG_IMAGE
    img_alt = DEFAULT_OG_IMAGE_ALT
    ld_tags = ""
    for obj in (json_ld_objs or []):
        if not isinstance(obj, dict):
            continue
        t = obj.get("@type") if isinstance(obj, dict) else None
        graph = obj.get("@graph") if isinstance(obj, dict) else None
        is_videos = (
            t == "VideoObject"
            or (isinstance(graph, list) and graph
                and all(isinstance(n, dict) and n.get("@type") == "VideoObject" for n in graph))
        )
        if   t == "SportsEvent":    sid = ' id="jsonld-main"'
        elif t == "BreadcrumbList": sid = ' id="jsonld-breadcrumbs"'
        elif is_videos:             sid = ' id="jsonld-videos"'
        else:                       sid = ""
        ld_tags += f'\n<script type="application/ld+json"{sid}>{json_ld_script(obj)}</script>'

    hreflang_es = f'<link rel="alternate" hreflang="es" href="{esc(es_url)}"/>' if es_url else ''
    hreflang_def = f'<link rel="alternate" hreflang="x-default" href="{esc(es_url)}"/>' if es_url else ''

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="color-scheme" content="light dark">
<script>!function(){{var t;try{{t=localStorage.getItem("cc-theme")}}catch(e){{}}var l="light"===t||"dark"!==t&&window.matchMedia("(prefers-color-scheme: light)").matches,d=document.documentElement;d.classList.toggle("light",l);d.classList.toggle("dark",!l);d.style.backgroundColor=l?"#eef1f5":"#0b0c0f";d.style.colorScheme="light"===t?"light only":"dark"===t?"dark":"light dark"}}()</script>
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="#222429" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="robots" content="{esc(robots)}">
<meta name="apple-itunes-app" content="app-id=6761902611">{f'<meta name="date" content="{esc(date_published)}">' if date_published else ''}{f'<meta name="last-modified" content="{esc(date_modified)}">' if date_modified else ''}
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<link rel="canonical" href="{esc(canonical_url)}">
<link rel="alternate" hreflang="en" href="{esc(canonical_url)}"/>
{hreflang_es}
{hreflang_def}
<link rel="alternate" type="application/atom+xml" title="Calendario Ciclismo" href="{BASE_URL}/atom.xml">
<link rel="preconnect" href="https://bcecwlkynpgovnzhbpah.supabase.co" crossorigin>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="preconnect" href="https://assets.calendariociclismo.app">{page_id_meta(page_ids)}
<meta property="og:type" content="website">
<meta property="og:locale" content="en_GB">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(canonical_url)}">
<meta property="og:image" content="{esc(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{esc(img_alt)}">
<meta property="og:site_name" content="Calendario Ciclismo">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(description)}">
<meta name="twitter:image" content="{esc(img)}">
<meta name="twitter:image:alt" content="{esc(img_alt)}">{ld_tags}
<script src="/js/theme.js"></script>
{page_stylesheets(spa_script)}
{PRERENDER_STYLE}
<link rel="icon" type="image/x-icon" href="/favicon.ico">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
{head_extra}
</head>
<body>
{SITE_HEADER_HTML_EN}
<main id="{container_id}"{f' class="{main_class}"' if main_class else ''}>
<div class="{'static-prerender static-prerender--visible' if prerender_visible else 'static-prerender'}">
{body_html}
</div>
{PRERENDER_LOADING_HTML if show_loading else ''}
</main>
{SITE_FOOTER_HTML_EN}
<script src="/js/config.js"></script>
<script src="/js/cookie-consent.js"></script>
<script src="/js/analytics.js"></script>
<script type="module" src="{spa_script}"></script>
<script src="/js/apps-modal.js"></script>
<script src="/js/lang-switch.js"></script>
</body>
</html>"""

# El selector limita los ficheros emitidos; las consultas y los cálculos SEO
# compartidos se mantienen idénticos entre familias.
OG_FAMILY_DIRS = {
    "races": ("competicion", "en/race"),
    "stages": ("jornada", "en/stage"),
    "results": ("resultados", "en/results"),
    "extras": ("inscritos", "en/startlist", "orden-salida", "en/start-order",
               "perfil", "en/profile", "mapa", "en/route-map"),
    "cx": ("ciclocross", "en/cyclocross"),
}
parser = argparse.ArgumentParser()
parser.add_argument("--family", help="Familias separadas por comas: " + ",".join(OG_FAMILY_DIRS))
parser.add_argument("--stage-slugs", help="Jornadas nuevas (slugs ES separados por comas): su jornada, "
                    "inscritos, perfil, mapa y orden de salida, resultados y la competición de su carrera")
parser.add_argument("--race-slugs", help="Competiciones de carretera (slugs ES separados por comas)")
parser.add_argument("--cx-slugs", help="Carreras CX (slugs ES separados por comas): ficha, inscritos y "
                    "resultados, su torneo y las fichas del torneo cuya insignia de ronda cambia")
args = parser.parse_args()
OG_FAMILIES = set(args.family.split(",")) if args.family else None
if OG_FAMILIES is not None and not OG_FAMILIES.issubset(OG_FAMILY_DIRS):
    parser.error(f"--family admite: {', '.join(OG_FAMILY_DIRS)}")
SELECTED_STAGE_SLUGS = set(args.stage_slugs.split(",")) if args.stage_slugs else set()
SELECTED_RACE_SLUGS = set(args.race_slugs.split(",")) if args.race_slugs else set()
SELECTED_CX_SLUGS = set(args.cx_slugs.split(",")) if args.cx_slugs else set()
# Con alguna selección, cada familia emite solo lo que le corresponde. Los
# destinos de cada selección se resuelven antes de escribir ningún fichero.
SELECTIVE = bool(SELECTED_STAGE_SLUGS or SELECTED_RACE_SLUGS or SELECTED_CX_SLUGS)
# SELECTED_RACE_IDS: carreras de las jornadas pedidas (jornadas, inscritos,
# perfiles, mapas, órdenes de salida y resultados). RACE_PAGE_IDS: además, las
# competiciones pedidas por slug (solo la familia races).
SELECTED_RACE_IDS = set()
RACE_PAGE_IDS = set()
if SELECTIVE and not OG_FAMILIES:
    parser.error("las selecciones requieren --family")
if (SELECTED_STAGE_SLUGS and not OG_FAMILIES & {"races", "stages", "results", "extras"}) or (
        SELECTED_RACE_SLUGS and "races" not in OG_FAMILIES) or (
        SELECTED_CX_SLUGS and "cx" not in OG_FAMILIES):
    parser.error("--stage-slugs requiere races, stages, results o extras; --race-slugs, races; --cx-slugs, cx")


def generation_enabled(family):
    return OG_FAMILIES is None or family in OG_FAMILIES


def in_filter(values):
    """Filtro PostgREST `in.(...)` con valores entrecomillados y codificados."""
    return quote("in.(" + ",".join(f'"{value}"' for value in sorted(values)) + ")", safe="().,")


def emit_rows(rows, family):
    if not generation_enabled(family):
        return ()
    if not SELECTIVE:
        return rows
    # La competición se emite por jornada pedida o por slug; el resto de familias,
    # solo por jornada.
    race_ids = RACE_PAGE_IDS if family == "races" else SELECTED_RACE_IDS
    return (row for row in rows if
            (row.get("raceId") is not None and row.get("slug") in SELECTED_STAGE_SLUGS)
            or (row.get("raceId") is None and row.get("id") in race_ids))


def family_get(family, path):
    return supabase_get(path) if generation_enabled(family) else []


def road_get(path):
    return supabase_get(path) if OG_FAMILIES != {"cx"} else []


def output_open(path, *args, **kwargs):
    relative = os.fspath(path).replace("\\", "/")
    families = globals().get("OG_FAMILIES")
    if families and not any(relative.startswith(prefix + "/")
                            for family in families for prefix in OG_FAMILY_DIRS[family]):
        return open(os.devnull, *args, **kwargs)
    return open(path, *args, **kwargs)


# En modo incremental las consultas de carretera se limitan a las carreras de
# las jornadas y competiciones pedidas. Las salidas de estas familias dependen
# solo de su carrera: el grupo canónico de una jornada incluye su raceId.
RACE_FILTER = DAY_FILTER = ""
if SELECTED_STAGE_SLUGS or SELECTED_RACE_SLUGS:
    if SELECTED_STAGE_SLUGS:
        _selected_refs = supabase_get(
            "race_days?select=slug,raceId&editorialStatus=eq.published"
            f"&slug={in_filter(SELECTED_STAGE_SLUGS)}")
        SELECTED_RACE_IDS = {row.get("raceId") for row in _selected_refs
                             if row.get("slug") in SELECTED_STAGE_SLUGS and row.get("raceId")}
        _missing = SELECTED_STAGE_SLUGS - {row.get("slug") for row in _selected_refs}
        if _missing or not SELECTED_RACE_IDS:
            raise ValueError(f"Jornadas no publicadas: {sorted(_missing or SELECTED_STAGE_SLUGS)}")
    RACE_PAGE_IDS = set(SELECTED_RACE_IDS)
    if SELECTED_RACE_SLUGS:
        _race_refs = supabase_get(
            f"races?select=id,slug&slug={in_filter(SELECTED_RACE_SLUGS)}")
        _race_refs = [row for row in _race_refs if row.get("slug") in SELECTED_RACE_SLUGS and row.get("id")]
        _missing = SELECTED_RACE_SLUGS - {row["slug"] for row in _race_refs}
        if _missing:
            raise ValueError(f"Competiciones no publicadas: {sorted(_missing)}")
        RACE_PAGE_IDS |= {row["id"] for row in _race_refs}
    RACE_FILTER = f"&id={in_filter(RACE_PAGE_IDS)}"
    DAY_FILTER = f"&raceId={in_filter(RACE_PAGE_IDS)}"

# Carreras CX pedidas: se consultan y validan aquí, antes de generar nada. La
# lectura es la misma que usa la generación completa, con todo el catálogo: las
# insignias de ronda y las páginas de torneo dependen de él.
CX_RACES_QUERY = (
    "cx_races?select=id,name,nameEn,slug,slugEn,seasonKey,dateKey,endDateKey,class,"
    "countryCode,venue,venueEn,websiteUrl,logoUrl,isCancelled,createdAt,updatedAt,cx_tournaments(id,name,nameEn,slug,seasonKey,logoUrl,updatedAt),"
    "cx_race_categories(category,dateKey,startTimeUtc,isCancelled,resultsStatus,startlistImportedAt),cx_videos(id,url)"
    "&editorialStatus=eq.published&order=dateKey,id"
)
_cx_prefetched = None
if SELECTED_CX_SLUGS:
    from cx_calendar import cx_race_in_season as _cx_in_season
    _cx_prefetched = supabase_get(CX_RACES_QUERY)
    _missing = SELECTED_CX_SLUGS - {row["slug"] for row in _cx_prefetched
                                    if row.get("slug") and _cx_in_season(row)}
    if _missing:
        raise ValueError(f"Carreras CX no publicadas o fuera de temporada: {sorted(_missing)}")

# ── COMPETICIONES ──
print("Generando páginas OG para competiciones...")
# NB: la tabla races no tiene updatedAt (solo createdAt). El dateModified
# de la JSON-LD SportsEvent cae al fallback `end or start`.
races = road_get(
    "races?select=id,slug,slugEn,name,nameEn,originalName,year,startDate,endDate,"
    "logoUrl,raceFormat,countryCode,uciCategory,isCancelled,websiteUrl,"
    "startlistProvisional,gender"
    "&slug=not.is.null&order=startDate.desc,id" + RACE_FILTER
)

# Conteos de equipos y corredores por carrera (descripciones de inscritos y
# enlaces a inscritos desde competiciones y jornadas).
#
# Vía RPC startlist_counts() (migración 131), que agrega en el servidor: ~410
# filas / 26 KB en una petición. NO usar los agregados de PostgREST
# (`select=raceId,count()`): el proyecto los tiene deshabilitados —el default de
# Supabase— y devuelven PGRST123. Eso es lo que hacía este bloque hasta el
# 2026-07-18, y como el fallo se capturaba abajo como aviso, las 802 páginas de
# /inscritos/ salían con la descripción genérica sin que nadie lo notara.
#
# Se conserva el try/except: si la RPC fallara, las páginas siguen generándose
# con la descripción sin números en vez de tumbar el build entero.
sl_team_counts = {}
sl_rider_counts = {}
try:
    for row in (supabase_rpc("startlist_counts") if OG_FAMILIES != {"cx"} else []) or []:
        rid = row.get("raceId")
        if not rid:
            continue
        if row.get("teams") is not None:
            sl_team_counts[rid] = row["teams"]
        if row.get("riders") is not None:
            sl_rider_counts[rid] = row["riders"]
    print(f"  → conteos: {len(sl_team_counts)} carreras con equipos, {len(sl_rider_counts)} con corredores")
except Exception as e:
    print(f"  Aviso: no se pudieron cargar conteos de startlist: {e}", file=sys.stderr)

# Precarga jornadas para generar ItemList en páginas de competición
racedays_all = road_get(
    "race_days?select=id,slug,slugEn,raceId,stageNumber,startLocation,finishLocation,"
    "startLocationEn,finishLocationEn,dateKey,isRestDay,isCancelledDay,updatedAt,"
    "neutralStartTimeUtc,estimatedFinishTimeUtc,"
    "countryCode,elevationProfile,profileNotViewable,routeGpxUrl,distanceKm,primaryType,secondaryType,"
    "description,translations"
    "&editorialStatus=eq.published&slug=not.is.null&order=dateKey.asc,id" + DAY_FILTER
)
if SELECTED_STAGE_SLUGS:
    selected_days = [day for day in racedays_all if day.get("slug") in SELECTED_STAGE_SLUGS]
    found = {day["slug"] for day in selected_days}
    if found != SELECTED_STAGE_SLUGS or len(selected_days) != len(found):
        raise ValueError(f"Jornadas no publicadas o slugs duplicados: {sorted(SELECTED_STAGE_SLUGS - found)}")
    SELECTED_RACE_IDS = {day.get("raceId") for day in selected_days}
    if None in SELECTED_RACE_IDS or not SELECTED_RACE_IDS.issubset({race.get("id") for race in races}):
        raise ValueError("Una jornada seleccionada no tiene carrera publicada")
stages_by_race = {}
for _rd in racedays_all:
    _rid = _rd.get("raceId")
    if _rid:
        stages_by_race.setdefault(_rid, []).append(_rd)
day_by_id = {_rd["id"]: _rd for _rd in racedays_all if _rd.get("id")}
# Sufijos A/B de los dobles sectores para enlazar los resultados de cada jornada.
stage_suffix_by_day = sector_suffixes(racedays_all)


def oneday_stage(race):
    """Jornada de una carrera de un día: destino canónico de su competición."""
    return next((s for s in stages_by_race.get(race.get("id"), [])
                 if not s.get("isRestDay") and s.get("slug")), None)


def inscritos_context_html(race, lang="es"):
    """Contenido rastreable de /inscritos/ que no depende de la lista.

    La página se publica antes de que la organización dé la lista: enlaza las
    jornadas de la carrera (con perfil, mapa y resultados en una de un día) y su
    HTML estático no queda reducido al título y la descripción."""
    is_en = lang == "en"
    base = BASE_URL_EN if is_en else BASE_URL
    day_path = "stage" if is_en else "jornada"
    days = [d for d in stages_by_race.get(race.get("id"), [])
            if not d.get("isRestDay") and d.get("slug")]
    if not days:
        return ""

    def day_slug(d):
        return (d.get("slugEn") or d["slug"]) if is_en else d["slug"]

    if race.get("raceFormat") == "one_day":
        rd = days[0]
        links = [("jornada", f"{base}/{day_path}/{quote(day_slug(rd))}/")]
        links += stage_page_links(rd, race, lang)
        labels = {"jornada": "Race details" if is_en else "Jornada"}
        return f'<p class="static-meta static-links">{links_html(links, lang, labels)}</p>'

    items = []
    for d in days:
        sn = d.get("stageNumber")
        if is_en:
            label = "Prologue" if sn == 0 else (f"Stage {sn}" if sn is not None else "Stage")
            start_loc = d.get("startLocationEn") or d.get("startLocation") or ""
            finish_loc = d.get("finishLocationEn") or d.get("finishLocation") or ""
        else:
            label = stage_label(sn) if sn is not None else "Jornada"
            start_loc = d.get("startLocation") or ""
            finish_loc = d.get("finishLocation") or ""
        route = start_loc if (not finish_loc or start_loc == finish_loc) else f"{start_loc} › {finish_loc}"
        text = f"{label}: {route}" if route else label
        items.append(f'<li><a href="{base}/{day_path}/{quote(day_slug(d))}/">{esc(text)}</a></li>')
    heading = "Stages" if is_en else "Etapas"
    return f'<h2>{heading}</h2><ul class="static-stage-list">{"".join(items)}</ul>'

# ── COMPETICIONES: páginas ──
race_count = 0
for race in emit_rows(races, "races"):
    slug = race.get("slug")
    if not slug:
        continue

    name = race.get("name", "")
    orig_name = nombre_original_distinto(name, race.get("originalName"))
    name_with_orig = f"{name} ({orig_name})" if orig_name else name
    year = race.get("year", "")
    art = articulo_nombre(name)
    cancelled = bool(race.get("isCancelled"))

    display_title = f"{name} {year}" if year else name

    is_one_day_comp = race.get("raceFormat") == "one_day"
    # Etapas y kilómetros totales para la descripción (espejo en
    # updateSeoCompeticion de js/competicion.js).
    _comp_days = [d for d in stages_by_race.get(race.get("id"), []) if not d.get("isRestDay")]
    _comp_km = round(sum(float(d.get("distanceKm") or 0) for d in _comp_days))
    # «Vuelta a España 2026: etapas, recorrido y TV»: nombre de la consulta, como
    # en jornadas e inscritos. Espejo en updateSeoCompeticion.
    title = (f"{name} {year}: recorrido, horarios y TV - Calendario Ciclismo" if is_one_day_comp
             else f"{race_search_name(race)} {year}: etapas, recorrido y TV - Calendario Ciclismo")
    art_name = con_articulo(name, name_with_orig, art)
    art_name = art_name[0].upper() + art_name[1:]
    start = race.get("startDate", "")
    end = race.get("endDate", "")
    # Paridad con updateSeoCompeticion en js/competicion.js.
    # Carrera de un día → "se disputa el D de mes" (nunca "del D al D").
    if start and end and start != end:
        multi_month = start[:7] != end[:7]
        fecha_inicio = format_day_month(start, multi_month)
        fecha_fin = format_full_date(end)
        if len(_comp_days) > 1 and _comp_km > 0:
            description = f"{art_name} se disputa del {fecha_inicio} al {fecha_fin}: {len(_comp_days)} etapas y {_comp_km} km. Recorrido, perfiles, horarios y TV."
        else:
            description = f"{art_name} se disputa del {fecha_inicio} al {fecha_fin}. Etapas, recorrido, horarios y cómo ver por TV y streaming."
    elif start or end:
        description = f"{art_name} se disputa el {format_full_date(start or end)}. Recorrido, perfil, horarios y cómo ver por TV y streaming."
    else:
        description = f"{art_name} {year}: etapas, recorrido, horarios y cómo ver por TV y streaming."

    og_image = DEFAULT_OG_IMAGE
    # Carrera de un día: /competicion/ y /jornada/ comparten keyword y
    # (casi siempre) slug. Consolidamos la señal SEO hacia la JORNADA
    # (contenido real: recorrido, perfil, horarios, TV) apuntando el
    # canonical de esta página de competición a la jornada única. La
    # página sigue existiendo (no rompe enlaces históricos/indexados;
    # GitHub Pages no hace 301), pero Google indexa la jornada.
    canonical = f"{BASE_URL}/competicion/{quote(slug)}/"
    en_url = (f"{BASE_URL_EN}/race/{quote(race['slugEn'])}/"
              if race.get("slugEn") and (race.get("nameEn") or name) else None)
    _oneday_rd_slug = None
    if is_one_day_comp:
        _oneday_rd = oneday_stage(race)
        if _oneday_rd:
            _oneday_rd_slug = _oneday_rd["slug"]
            canonical = f"{BASE_URL}/jornada/{quote(_oneday_rd_slug)}/"
            en_url = (f"{BASE_URL_EN}/stage/{quote(_oneday_rd['slugEn'])}/"
                      if _oneday_rd.get("slugEn") else None)

    crumbs = [
        ("Inicio", f"{BASE_URL}/"),
        (f"Temporada {year}" if year else "Temporada",
         f"{BASE_URL}/calendario/" + (f"?year={year}" if year else "")),
        (display_title, None),
    ]

    representative_stage = next(
        (s for s in stages_by_race.get(race.get("id"), [])
         if not s.get("isRestDay") and s.get("dateKey")
         and (s.get("startLocation") or s.get("finishLocation"))),
        None,
    )
    representative_location = ((representative_stage or {}).get("startLocation")
                               or (representative_stage or {}).get("finishLocation")
                               or None)
    country_iso = (((representative_stage or {}).get("countryCode")
                   or race.get("countryCode") or "").upper() or None)
    race_website_url = race.get("websiteUrl") or None
    race_updated_at = (race.get("updatedAt") or "")[:10] or None
    date_published_comp = start or None
    date_modified_comp = race_updated_at or end or start or None

    # ItemList de etapas para competiciones por etapas
    race_stages = stages_by_race.get(race.get("id"), [])
    il_items = []
    pos = 0
    for _s in race_stages:
        if _s.get("isRestDay"): continue
        pos += 1
        sn = _s.get("stageNumber")
        sl_name = stage_label(sn) if sn is not None else f"Jornada {pos}"
        s_start = _s.get("startLocation") or ""
        s_finish = _s.get("finishLocation") or ""
        route = s_start if (not s_finish or s_start == s_finish) else f"{s_start} – {s_finish}"
        item_name = f"{sl_name}: {route}" if route else sl_name
        il_items.append((pos, item_name, f"{BASE_URL}/jornada/{quote(_s['slug'])}/"))

    competition_event = sports_event(
            name=display_title,
            start_date=start or (representative_stage or {}).get("dateKey") or None,
            end_date=end or start or (representative_stage or {}).get("dateKey") or None,
            url=canonical,
            description=description,
            image=og_image,
            location_name=representative_location,
            location_country=country_iso,
            cancelled=cancelled,
            date_published=date_published_comp,
            date_modified=date_modified_comp,
            organizer_url=race_website_url,
            organizer_name=name,
        )
    json_ld_list = [obj for obj in (competition_event, breadcrumb_list(crumbs)) if obj]
    if il_items and len(race_stages) > 1:
        json_ld_list.insert(1, item_list(f"Etapas de {display_title}", il_items))
    if isinstance(race.get("year"), int) and race["year"] >= datetime.now(timezone.utc).year:
        feed_url = f"{BASE_URL}/feed/{year}.ics"
        json_ld_list.append({
            "@context": "https://schema.org",
            "@type": "SubscribeAction",
            "object": {"@type": "Schedule", "name": f"Calendario {display_title}"},
            "target": {"@type": "EntryPoint", "urlTemplate": feed_url,
                       "actionPlatform": ["https://schema.org/DesktopWebPlatform",
                                          "https://schema.org/MobileWebPlatform"]},
        })

    body = competicion_body(display_title, description, start, end, crumbs, race,
                            stages=race_stages if len(race_stages) > 1 else None)

    dir_path = f"competicion/{slug}"
    os.makedirs(dir_path, exist_ok=True)
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        f.write(og_page(title, description, canonical, og_image,
                        body_html=body, json_ld_objs=json_ld_list,
                        container_id="competicionContent",
                        spa_script=COMPETICION_SCRIPT,
                        page_ids={"race-id": race.get("id")},
                        date_published=date_published_comp,
                        date_modified=date_modified_comp,
                        robots=race_robots(race),
                        en_url=en_url))
    race_count += 1

print(f"  → {race_count} competiciones")

# ── JORNADAS ──
print("Generando páginas OG para jornadas...")
# racedays ya precargadas arriba (racedays_all) con todos los campos necesarios
racedays = sorted(racedays_all, key=lambda x: x.get("dateKey",""), reverse=True)

# Política de slug canónico: para jornadas con señal semántica equivalente,
# elegir un slug maestro estable y consolidar canonical hacia ese maestro.
grouped = {}
for rd in racedays:
    slug = rd.get("slug")
    if not slug:
        continue
    grouped.setdefault(canonical_group_key(rd), []).append(slug)

canonical_slug_by_slug = {}
alias_groups = 0
for _k, slugs in grouped.items():
    unique = sorted(set(slugs))
    if not unique:
        continue
    # Preferencia: slug más corto, luego lexicográfico (estable en el tiempo).
    master = sorted(unique, key=lambda s: (len(s), s))[0]
    if len(unique) > 1:
        alias_groups += 1
    for s in unique:
        canonical_slug_by_slug[s] = master
day_by_slug = {rd["slug"]: rd for rd in racedays if rd.get("slug")}
if alias_groups:
    print(f"  → detectados {alias_groups} grupos de alias de slug en jornadas; se consolida canonical al maestro")
if SELECTED_STAGE_SLUGS:
    for day in selected_days:
        if len(set(grouped[canonical_group_key(day)])) > 1:
            raise ValueError("Una jornada nueva comparte canonical con otra; requiere generación completa")

# Mismas etiquetas que `types` de js/i18n.js (valores de primaryType y
# secondaryType del panel).
_STAGE_TYPE_ES = {
    "flat": "Llana", "rolling": "Sinuosa", "cotas": "Cotas",
    "medium_mountain": "Media montaña", "high_mountain": "Alta montaña",
    "cobbles": "Adoquines", "sterrato": "Sterrato", "itt": "CRI", "ttt": "CRE",
    "summit_finish": "Final en alto", "uphill_finish": "Final en repecho",
    "chrono_climb": "Cronoescalada", "monopuerto": "Monopuerto", "ribinou": "Ribinou",
}

# Respuesta directa (horarios y TV reales) y VideoObject para jornadas.
# Paridad con js/shared/video-schema.js (tools/publicacion/head.mjs y js/jornada.js).
_ES_TV_COUNTRIES = {"ALL", "ES", "EUROPA"}
_EN_VIDEO_COUNTRIES = {"ALL", "UK_IE"}
_MADRID_TZ = ZoneInfo("Europe/Madrid")
_VIDEO_KIND_RANK = {"full": 0, "summary": 1, "last_km": 2, "other": 3}
_YT_ID_RE = re.compile(
    r"(?:youtube\.com/(?:watch\?[^#\s]*v=|live/|shorts/|embed/)|youtu\.be/)([A-Za-z0-9_-]{11})"
)
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

def _format_utc_hhmm(iso_str, tz):
    if not iso_str or not isinstance(iso_str, str):
        return ""
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(tz).strftime("%H:%M")
    except Exception:
        return ""

def _spain_tv_channels(broadcasts, limit=3):
    if not broadcasts:
        return []
    visible = [
        b for b in broadcasts
        if b and b.get("channel")
        and (not b.get("country") or str(b["country"]).upper() in _ES_TV_COUNTRIES)
    ]
    visible.sort(key=lambda b: (
        int(b["sortOrder"]) if b.get("sortOrder") is not None else 9999,
        str(b.get("id") or ""),
    ))
    seen = set()
    out = []
    for b in visible:
        label = str(b["channel"]).strip()
        key = label.lower()
        if not label or key in seen:
            continue
        seen.add(key)
        out.append(label)
        if len(out) >= limit:
            break
    return out

def stage_description_tail(rd, race, broadcasts=(), lang="es"):
    is_en = lang == "en"
    fallback = ("Schedule, route, profile and how to watch on TV." if is_en
                else "Horarios, recorrido, perfil y dónde ver por TV.")
    if not rd or rd.get("isRestDay") or rd.get("isCancelledDay") or race.get("isCancelled"):
        return fallback
    if is_en:
        start = _format_utc_hhmm(rd.get("neutralStartTimeUtc"), timezone.utc)
        finish = _format_utc_hhmm(rd.get("estimatedFinishTimeUtc"), timezone.utc)
        if start and finish:
            return f"Start {start} GMT, finish ~{finish} GMT. Route, profile and TV."
        if start:
            return f"Start {start} GMT. Route, profile and TV."
        if finish:
            return f"Finish ~{finish} GMT. Route, profile and TV."
        return fallback
    start = _format_utc_hhmm(rd.get("neutralStartTimeUtc"), _MADRID_TZ)
    finish = _format_utc_hhmm(rd.get("estimatedFinishTimeUtc"), _MADRID_TZ)
    horario = ""
    if start and finish:
        horario = f"Salida {start}, meta ~{finish} (hora peninsular)."
    elif start:
        horario = f"Salida {start} (hora peninsular)."
    elif finish:
        horario = f"Meta ~{finish} (hora peninsular)."
    channels = _spain_tv_channels(broadcasts, 3)
    tv = f"TV en España: {', '.join(channels)}." if channels else ""
    if horario and tv:
        return f"{horario} {tv}"
    if horario:
        return f"{horario} Recorrido, perfil y TV."
    if tv:
        return f"{tv} Horarios, recorrido y perfil."
    return fallback

def _extract_youtube_id(url):
    if not url or not isinstance(url, str):
        return None
    m = _YT_ID_RE.search(url)
    return m.group(1) if m else None

def _video_key(url):
    if not url or not isinstance(url, str):
        return ""
    yt = _extract_youtube_id(url)
    if yt:
        return f"yt:{yt}"
    return re.sub(r"^https?://(www\.)?", "", url.strip(), flags=re.I).rstrip("/")

def _normalize_video_upload_date(upload_date, fallback_date_key=""):
    raw = upload_date.strip() if isinstance(upload_date, str) else ""
    if raw and "T" in raw and len(raw) >= 19:
        try:
            datetime.fromisoformat(raw.replace("Z", "+00:00"))
            return raw
        except Exception:
            pass
    key = raw if _ISO_DATE_RE.match(raw) else (
        fallback_date_key.strip() if isinstance(fallback_date_key, str) and _ISO_DATE_RE.match(fallback_date_key.strip()) else ""
    )
    return f"{key}T12:00:00Z" if key else None

def stage_videos_jsonld(rd, race, videos=(), lang="es"):
    if not rd or rd.get("isRestDay") or rd.get("isCancelledDay") or race.get("isCancelled") or not videos:
        return None
    is_en = lang == "en"
    allowed_countries = _EN_VIDEO_COUNTRIES if is_en else _ES_TV_COUNTRIES
    is_one_day = race.get("raceFormat") == "one_day"
    rname = (race.get("nameEn") or race.get("name") or "") if is_en else (race.get("name") or "")
    ryear = f" {race['year']}" if race.get("year") else ""
    base = f"{rname}{ryear}".strip()
    sn = rd.get("stageNumber")
    if is_one_day or sn is None:
        heading = base
    else:
        lbl = ("Prologue" if is_en else "Prólogo") if sn == 0 else (f"Stage {sn}" if is_en else f"Etapa {sn}")
        heading = f"{base} - {lbl}" if base else lbl

    visible = [
        v for v in videos
        if v and isinstance(v.get("url"), str) and re.match(r"^https?://", v["url"].strip(), re.I)
        and (not v.get("country") or str(v["country"]).upper() in allowed_countries)
    ]
    visible.sort(key=lambda v: (
        _VIDEO_KIND_RANK.get(v.get("kind"), 3),
        int(v["sortOrder"]) if v.get("sortOrder") is not None else 0,
        str(v.get("id") or ""),
    ))

    seen = set()
    nodes = []
    for v in visible:
        url = v["url"].strip()
        key = _video_key(url)
        if not key or key in seen:
            continue
        seen.add(key)
        kind = v.get("kind")
        if kind == "full":
            kind_lbl = ("Full race" if is_one_day else "Full stage") if is_en else ("Carrera completa" if is_one_day else "Etapa completa")
        elif kind == "summary":
            kind_lbl = "Highlights" if is_en else "Resumen"
        elif kind == "last_km":
            kind_lbl = "Final kilometres" if is_en else "Último kilómetro"
        else:
            kind_lbl = "Video" if is_en else "Vídeo"
        raw_title = ((v.get("titleEn") or v.get("title")) if is_en else v.get("title")) or kind_lbl
        full_name = f"{heading}: {raw_title}" if heading else raw_title
        channel = (v.get("channel") or "").strip()
        desc = f"{full_name} ({channel})." if channel else full_name
        yt = _extract_youtube_id(url)
        thumb = f"https://i.ytimg.com/vi/{yt}/hqdefault.jpg" if yt else DEFAULT_OG_IMAGE
        node = {
            "@type": "VideoObject",
            "name": full_name,
            "description": desc,
            "thumbnailUrl": thumb,
            "contentUrl": url,
        }
        if yt and v.get("embeddable") is not False:
            node["embedUrl"] = f"https://www.youtube.com/embed/{yt}"
        iso_upload = _normalize_video_upload_date(v.get("updatedAt"), rd.get("dateKey") or "")
        if iso_upload:
            node["uploadDate"] = iso_upload
        if channel:
            node["publisher"] = {"@type": "Organization", "name": channel}
        nodes.append(node)

    if not nodes:
        return None
    if len(nodes) == 1:
        return {"@context": "https://schema.org", **nodes[0]}
    return {"@context": "https://schema.org", "@graph": nodes}

# Precarga de emisiones y vídeos de jornadas (para descripciones con TV y JSON-LD VideoObject).
broadcasts_by_day = {}
videos_by_day = {}
if generation_enabled("stages") and day_by_id:
    _day_media_filter = f"&raceDayId={in_filter(day_by_id.keys())}" if SELECTIVE else ""
    try:
        for _b in family_get("stages", "broadcasts?select=id,raceDayId,channel,country,sortOrder" + _day_media_filter) or []:
            _did = _b.get("raceDayId")
            if _did:
                broadcasts_by_day.setdefault(_did, []).append(_b)
    except Exception as _e:
        print(f"  AVISO broadcasts: {_e}", file=sys.stderr)
    try:
        for _v in family_get(
            "stages",
            "race_day_videos?select=id,raceDayId,kind,title,titleEn,channel,url,embeddable,country,sortOrder,updatedAt"
            + _day_media_filter,
        ) or []:
            _did = _v.get("raceDayId")
            if _did:
                videos_by_day.setdefault(_did, []).append(_v)
    except Exception as _e:
        print(f"  AVISO race_day_videos: {_e}", file=sys.stderr)

# Mapa raceId -> race para enriquecer jornadas
race_map = {r["id"]: r for r in races}

# ── JORNADAS: páginas ──
day_count = 0
for rd in emit_rows(racedays, "stages"):
    slug = rd.get("slug")
    if not slug:
        continue

    race = race_map.get(rd.get("raceId"), {})
    race_name = race.get("name", "")
    orig_name = nombre_original_distinto(race_name, race.get("originalName"))
    race_name_with_orig = f"{race_name} ({orig_name})" if orig_name else race_name
    race_year = race.get("year", "")
    race_slug = race.get("slug", "")
    is_one_day = race.get("raceFormat") == "one_day"
    stage_num = rd.get("stageNumber")
    start_loc = rd.get("startLocation", "") or ""
    finish_loc = rd.get("finishLocation", "") or ""
    same_or_one = not finish_loc or start_loc == finish_loc
    km = rd.get("distanceKm")
    date_key = rd.get("dateKey", "")
    is_rest = bool(rd.get("isRestDay"))
    is_cancelled_day = bool(rd.get("isCancelledDay"))

    fecha_larga = ""
    if date_key:
        try:
            parts = date_key.split("-")
            from datetime import date as dt_date
            d = dt_date(int(parts[0]), int(parts[1]), int(parts[2]))
            dias = ["lunes","martes","miércoles","jueves","viernes","sábado","domingo"]
            meses = ["enero","febrero","marzo","abril","mayo","junio",
                     "julio","agosto","septiembre","octubre","noviembre","diciembre"]
            fecha_larga = f"{dias[d.weekday()]} {d.day} de {meses[d.month-1]} de {d.year}"
        except Exception:
            fecha_larga = date_key

    sl = stage_label(stage_num) if stage_num is not None else ""

    stage_type = (rd.get("primaryType") or rd.get("secondaryType") or "").strip()
    stage_type_label = _STAGE_TYPE_ES.get(stage_type, "")
    km_txt = str(km).replace('.', ',') + " km" if km else ""
    route = start_loc if same_or_one else f"{start_loc} › {finish_loc}"

    # Título: clásicas con «recorrido, horarios y TV»; etapas con ruta y km (o horarios y TV si faltan)
    if is_one_day:
        title = f"{race_name}{(' ' + str(race_year)) if race_year else ''}: recorrido, horarios y TV - Calendario Ciclismo"
        display_title = f"{race_name}{(' ' + str(race_year)) if race_year else ''}"
    elif is_rest:
        title = f"{race_name} {race_year}, {sl or 'Descanso'}: jornada de descanso - Calendario Ciclismo"
        display_title = f"{race_name} {race_year} - {sl or 'Descanso'}"
    else:
        # «Etapa 20 del Tour de Francia 2026: A › B, 172,1 km»: orden y año de la consulta.
        _t_name = race_search_name(race)
        _t_head = f"{sl} {de_articulo(_t_name)} {_t_name} {race_year}".strip() if sl else f"{_t_name} {race_year}".strip()
        _t_tail = ", ".join(p for p in (route, km_txt) if p)
        title = f"{_t_head}: {_t_tail or 'recorrido, horarios y TV'} - Calendario Ciclismo"
        display_title = f"{race_name} {race_year} - {sl}" if sl else f"{race_name} {race_year}"
        if route:
            display_title = f"{display_title} - {route}" if sl else display_title

    # Descripción concisa (~110–145 car.) para que horarios y TV no se corten en Google.
    # Paridad con camposEs (tools/publicacion/head.mjs) y updateSeoJornada (js/jornada.js).
    fecha_corta = format_day_month(date_key, True) if date_key else ""
    fecha_par = f" ({fecha_corta})" if fecha_corta else ""
    art = articulo_nombre(race_name)
    race_con_art = con_articulo(race_name, race_name_with_orig, art)
    race_de_art = de_articulo(race_name, art)
    detalle = ", ".join(p for p in (route, km_txt) if p)
    cola_desc = stage_description_tail(rd, race, broadcasts_by_day.get(rd.get("id"), ()), lang="es")

    if is_rest:
        description = (f"Jornada de descanso {race_de_art} {race_name_with_orig} {race_year}"
                       f"{f' ({fecha_larga})' if fecha_larga else ''}.")
    elif is_one_day:
        art_cap = race_con_art[0].upper() + race_con_art[1:]
        head_desc = f"{art_cap}{(' ' + str(race_year)) if race_year else ''}{fecha_par}"
        description = f"{head_desc}: {detalle}. {cola_desc}" if detalle else f"{head_desc}. {cola_desc}"
    else:
        sl_desc = sl or "Jornada"
        head_desc = f"{sl_desc} {race_de_art} {race_name_with_orig}{(' ' + str(race_year)) if race_year else ''}{fecha_par}"
        description = f"{head_desc}: {detalle}. {cola_desc}" if detalle else f"{head_desc}. {cola_desc}"

    og_title = f"{race_name} {race_year}" if is_one_day else title.replace(" - Calendario Ciclismo", "")
    og_image = DEFAULT_OG_IMAGE
    canonical_slug = canonical_slug_by_slug.get(slug, slug)
    canonical = f"{BASE_URL}/jornada/{quote(canonical_slug)}/"
    canonical_rd = day_by_slug.get(canonical_slug, rd)
    en_url = (f"{BASE_URL_EN}/stage/{quote(canonical_rd['slugEn'])}/"
              if canonical_rd.get("slugEn") and (race.get("nameEn") or race.get("name")) else None)

    # Breadcrumbs
    crumbs = [("Inicio", f"{BASE_URL}/")]
    if race_year:
        crumbs.append((f"Temporada {race_year}", f"{BASE_URL}/calendario/?year={race_year}"))
    if race_slug and not is_one_day:
        comp_name = f"{race_name} {race_year}" if race_year else race_name
        crumbs.append((comp_name, f"{BASE_URL}/competicion/{quote(race_slug)}/"))
    # Entrada final (sin URL) — descripción corta
    if is_one_day:
        crumbs.append((display_title, None))
    else:
        final_name = sl if sl else (start_loc or display_title)
        if not same_or_one and finish_loc:
            final_name = f"{sl}: {start_loc} › {finish_loc}" if sl else f"{start_loc} › {finish_loc}"
        elif start_loc and sl:
            final_name = f"{sl}: {start_loc}"
        crumbs.append((final_name, None))

    # JSON-LD
    rd_updated_at = (rd.get("updatedAt") or "")[:10] or None
    rd_country = (rd.get("countryCode") or race.get("countryCode") or "").upper() or None
    json_ld_list = []
    if not is_rest:
        location_name = None
        if same_or_one and start_loc:
            location_name = start_loc
        elif start_loc and finish_loc:
            location_name = f"{start_loc} → {finish_loc}"
        elif start_loc:
            location_name = start_loc
        stage_start, stage_end = stage_event_bounds(rd, date_key)
        stage_event = sports_event(
            name=og_title,
            start_date=stage_start,
            end_date=stage_end,
            url=canonical,
            description=description,
            image=og_image,
            location_name=location_name,
            location_country=rd_country,
            cancelled=is_cancelled_day or bool(race.get("isCancelled")),
            date_published=date_key or None,
            date_modified=rd_updated_at or date_key or None,
            organizer_url=race.get("websiteUrl") or None,
            organizer_name=race_name,
            same_as=race.get("websiteUrl") or None,
        )
        if stage_event:
            json_ld_list.append(stage_event)
        about = []
        if stage_type_label:
            about.append({"@type": "Thing", "name": f"Tipo de etapa: {stage_type_label}"})
        if route:
            about.append({"@type": "Thing", "name": f"Recorrido: {route}"})
        if km_txt:
            about.append({"@type": "Thing", "name": f"Distancia: {km_txt}"})
        if is_rest:
            about.append({"@type": "Thing", "name": "Jornada de descanso"})
        if about and stage_event:
            stage_event["about"] = about
    json_ld_list.append(breadcrumb_list(crumbs))
    stage_videos_es = stage_videos_jsonld(rd, race, videos_by_day.get(rd.get("id"), ()), lang="es")
    if stage_videos_es:
        json_ld_list.append(stage_videos_es)
    body = jornada_body(display_title, fecha_larga, description, km,
                        start_loc, finish_loc, same_or_one, crumbs,
                        links_paragraph=page_links_html(rd, race))

    dir_path = f"jornada/{slug}"
    os.makedirs(dir_path, exist_ok=True)
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        f.write(og_page(title, description, canonical, og_image,
                        body_html=body, json_ld_objs=json_ld_list,
                        container_id="jornadaContent",
                        spa_script=JORNADA_SCRIPT,
                        page_ids={"race-day-id": rd.get("id"), "race-id": rd.get("raceId")},
                        date_published=date_key or None,
                        date_modified=rd_updated_at or date_key or None,
                        robots=race_robots(race),
                        en_url=en_url))
    day_count += 1

print(f"  → {day_count} jornadas")

# ── INSCRITOS ──
# Genera páginas OG para inscritos reutilizando el slug de la carrera.
# Se generan para TODAS las carreras con slug (igual que competiciones).
# inscritos.js ya muestra un mensaje adecuado si aún no hay datos.
print("Generando páginas OG para inscritos...")

inscritos_count = 0
for race in emit_rows(races, "extras"):
    slug = race.get("slug")
    if not slug:
        continue

    name = race.get("name", "")
    orig_name = nombre_original_distinto(name, race.get("originalName"))
    name_with_orig = f"{name} ({orig_name})" if orig_name else name
    year = race.get("year", "")
    art = articulo_nombre(name)

    is_female = race.get("gender") == "female"
    provisional = bool(race.get("startlistProvisional"))
    inscritos_label = "Lista provisional" if provisional else "Dorsales"
    provisional_note = " (provisional, sujeta a cambios)" if provisional else ""

    race_id = race.get("id")
    n_teams = sl_team_counts.get(race_id, 0)
    n_riders = sl_rider_counts.get(race_id, 0)
    rider_phrase = "corredoras inscritas" if is_female else "corredores inscritos"
    insc_con_art = con_articulo(name, name_with_orig, art)
    if n_teams > 0 and n_riders > 0:
        description = f"Lista de {n_teams} equipos y {n_riders} {rider_phrase} en {insc_con_art} {year}{provisional_note}. Dorsales y participantes."
    else:
        description = f"Lista de equipos y {rider_phrase} en {insc_con_art} {year}{provisional_note}. Dorsales y participantes."

    # «Vuelta a España 2026: dorsales y corredores inscritos»: nombre y palabras de la consulta.
    insc_search_name = race_search_name(race)
    insc_title_tail = "lista provisional de inscritos" if provisional else f"dorsales y {rider_phrase}"
    title = f"{insc_search_name} {year}: {insc_title_tail} - Calendario Ciclismo"
    display_title = f"{inscritos_label} - {name} {year}"

    og_image = DEFAULT_OG_IMAGE
    canonical = f"{BASE_URL}/inscritos/{quote(slug)}/"
    en_url = (f"{BASE_URL_EN}/startlist/{quote(race['slugEn'])}/"
              if race.get("slugEn") and (race.get("nameEn") or race.get("name")) else None)

    # Sin jornadas publicadas la carrera no tiene página: sin miga de la
    # competición. Espejo de camposInscritosEs (tools/publicacion/head.mjs).
    crumbs = [
        ("Inicio", f"{BASE_URL}/"),
        (f"Temporada {year}" if year else "Temporada",
         f"{BASE_URL}/calendario/" + (f"?year={year}" if year else "")),
        *([(f"{name} {year}" if year else name,
            f"{BASE_URL}/competicion/{quote(slug)}/")] if stages_by_race.get(race_id) else []),
        (inscritos_label, None),
    ]
    json_ld_list = [breadcrumb_list(crumbs)]
    body = inscritos_body(display_title, description, crumbs,
                          date_text=date_range_es(race.get("startDate"), race.get("endDate")),
                          context_html=inscritos_context_html(race))

    dir_path = f"inscritos/{slug}"
    os.makedirs(dir_path, exist_ok=True)
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        f.write(og_page(title, description, canonical, og_image,
                        body_html=body, json_ld_objs=json_ld_list,
                        container_id="inscritosContent",
                        spa_script="/js/inscritos.js",
                        page_ids={"race-id": race.get("id")},
                        robots=race_robots(race) if n_teams > 0 else ROBOTS_NOINDEX,
                        en_url=en_url))
    inscritos_count += 1

print(f"  → {inscritos_count} inscritos")

# ── ORDEN DE SALIDA ──
print("Generando páginas OG para órdenes de salida...")
os.makedirs("orden-salida", exist_ok=True)
so_rds_raw = family_get("extras",
    "race_days?select=id,slug,slugEn,raceId,stageNumber,primaryType,dateKey,"
    "startLocation,finishLocation,startLocationEn,finishLocationEn,"
    "distanceKm,startOrderImportedAt,updatedAt"
    "&editorialStatus=eq.published&slug=not.is.null"
    "&startOrderImportedAt=not.is.null&order=id" + DAY_FILTER
)
print(f"  → {len(so_rds_raw)} jornadas con orden de salida")
so_count = 0
for rd in emit_rows(so_rds_raw, "extras"):
    slug = rd.get("slug")
    if not slug:
        continue
    race = race_map.get(rd.get("raceId"), {})
    race_name = race.get("name", "")
    year = race.get("year", "")
    stage_num = rd.get("stageNumber")
    if stage_num == 0:
        so_stage_label = "Prólogo"
    elif stage_num is not None:
        so_stage_label = f"Etapa {stage_num}"
    else:
        so_stage_label = ""
    type_map = {"itt": "CRI", "ttt": "CRE"}
    is_ttt = rd.get("primaryType", "") == "ttt"
    type_label = type_map.get(rd.get("primaryType", ""), "Contrarreloj")
    hero_title = f"{race_name} {year}".strip()
    display_title = f"Orden de Salida - {hero_title}"
    if so_stage_label:
        display_title = f"Orden de Salida - {so_stage_label} {type_label} - {hero_title}"
    so_unit = "cada equipo" if is_ttt else "cada corredor"
    # «Horarios y orden de salida de la CRI (1ª etapa) del Tour de Francia
    #  2026: Barcelona > Tarragona (18 km).»
    type_name_map = {"CRI": "CRI", "CRE": "CRE"}
    so_type_name = type_name_map.get(type_label, type_label)  # mantiene mayúsculas
    so_de_art = de_articulo(race_name)
    if stage_num == 0:
        so_stage_par = " (prólogo)"
    elif stage_num is not None:
        so_stage_par = f" ({stage_num}ª etapa)"
    else:
        so_stage_par = ""
    so_start = rd.get("startLocation") or ""
    so_finish = rd.get("finishLocation") or ""
    so_same = (not so_finish) or so_start == so_finish
    so_route = so_start if so_same else f"{so_start} > {so_finish}"
    so_km_val = rd.get("distanceKm")
    so_km = f"{f'{so_km_val:g}'.replace('.', ',')} km" if so_km_val else ""
    if so_route and so_km:
        so_detail = f": {so_route} ({so_km})"
    elif so_route:
        so_detail = f": {so_route}"
    elif so_km:
        so_detail = f" ({so_km})"
    else:
        so_detail = ""
    description = (f"Horarios y orden de salida de la {so_type_name}{so_stage_par} "
                   f"{so_de_art} {hero_title}{so_detail}.")
    so_stage_lower = "prólogo" if stage_num == 0 else (f"etapa {stage_num}" if stage_num is not None else "")
    title = (f"Orden de salida {hero_title} {so_stage_lower} ({type_label}) - Calendario Ciclismo"
             if so_stage_lower else f"Orden de salida {hero_title} - Calendario Ciclismo")
    og_image = DEFAULT_OG_IMAGE
    canonical = f"{BASE_URL}/orden-salida/{quote(slug)}/"
    race_slug = race.get("slug", "")
    crumbs = [
        ("Inicio", f"{BASE_URL}/"),
        (f"Temporada {year}" if year else "Temporada",
         f"{BASE_URL}/calendario/" + (f"?year={year}" if year else "")),
    ]
    if race_slug:
        crumbs.append((f"{race_name} {year}" if year else race_name,
                       f"{BASE_URL}/competicion/{quote(race_slug)}/"))
    if so_stage_label:
        crumbs.append((so_stage_label, f"{BASE_URL}/jornada/{quote(slug)}/"))
    crumbs.append(("Orden de Salida", None))
    json_ld_list = [breadcrumb_list(crumbs)]
    body = start_order_body(display_title, description, crumbs)
    rd_updated_at = rd.get("startOrderImportedAt") or rd.get("updatedAt")
    dir_path = f"orden-salida/{slug}"
    os.makedirs(dir_path, exist_ok=True)
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        source = og_page(title, description, canonical, og_image,
                        body_html=body, json_ld_objs=json_ld_list,
                        container_id="startOrderContent",
                        spa_script="/js/orden-salida.js",
                        page_ids={"race-day-id": rd.get("id"), "race-id": rd.get("raceId")},
                        date_modified=rd_updated_at,
                        robots=race_robots(race),
                        en_url=(f"{BASE_URL_EN}/start-order/{quote(rd['slugEn'])}/"
                                if rd.get("slugEn") else None))
        f.write(source)
    so_count += 1
print(f"  → {so_count} órdenes de salida")

# ── ORDEN DE SALIDA (EN) ──
os.makedirs("en/start-order", exist_ok=True)
so_en_count = 0
for rd in emit_rows(so_rds_raw, "extras"):
    slug_en = rd.get("slugEn")
    if not slug_en:
        continue
    slug_es = rd.get("slug", "")
    race = race_map.get(rd.get("raceId"), {})
    name_en = race.get("nameEn") or race.get("name", "")
    if not name_en:
        continue
    year = race.get("year", "")
    stage_num = rd.get("stageNumber")
    if stage_num == 0:
        stage_label_en = "Prologue"
    elif stage_num is not None:
        stage_label_en = f"Stage {stage_num}"
    else:
        stage_label_en = ""
    type_map_en = {"itt": "ITT", "ttt": "TTT"}
    is_ttt_en = rd.get("primaryType", "") == "ttt"
    type_label_en = type_map_en.get(rd.get("primaryType", ""), "Time trial")
    hero_title_en = f"{name_en} {year}".strip()
    if stage_label_en:
        display_title_en = f"Start order - {stage_label_en} {type_label_en} - {hero_title_en}"
    else:
        display_title_en = f"Start order - {hero_title_en}"
    # «Schedule and start order for the ITT (stage 1) of the Tour de France
    #  2026: Barcelona > Tarragona (18 km).» — ITT/TTT en mayúscula.
    if stage_num == 0:
        so_stage_par_en = " (prologue)"
    elif stage_num is not None:
        so_stage_par_en = f" (stage {stage_num})"
    else:
        so_stage_par_en = ""
    so_start_en = rd.get("startLocationEn") or rd.get("startLocation") or ""
    so_finish_en = rd.get("finishLocationEn") or rd.get("finishLocation") or ""
    so_same_en = (not so_finish_en) or so_start_en == so_finish_en
    so_route_en = so_start_en if so_same_en else f"{so_start_en} > {so_finish_en}"
    so_km_val_en = rd.get("distanceKm")
    so_km_en = f"{f'{so_km_val_en:g}'} km" if so_km_val_en else ""
    if so_route_en and so_km_en:
        so_detail_en = f": {so_route_en} ({so_km_en})"
    elif so_route_en:
        so_detail_en = f": {so_route_en}"
    elif so_km_en:
        so_detail_en = f" ({so_km_en})"
    else:
        so_detail_en = ""
    desc_en = (f"Schedule and start order for the {type_label_en}{so_stage_par_en} "
               f"of the {hero_title_en}{so_detail_en}.")
    so_stage_lower_en = "prologue" if stage_num == 0 else (f"stage {stage_num}" if stage_num is not None else "")
    title_en = (f"{hero_title_en} {so_stage_lower_en} ({type_label_en}) start order - Calendario Ciclismo"
                if so_stage_lower_en else f"{hero_title_en} start order - Calendario Ciclismo")
    og_img_en = DEFAULT_OG_IMAGE
    canonical_en = f"{BASE_URL_EN}/start-order/{quote(slug_en)}/"
    canonical_es = f"{BASE_URL}/orden-salida/{quote(slug_es)}/" if slug_es else None
    slug_en_race = race.get("slugEn") or race.get("slug", "")
    crumbs_en = [("Home", f"{BASE_URL_EN}/")]
    if year:
        crumbs_en.append((f"{year} season", f"{BASE_URL_EN}/season/"))
    if slug_en_race:
        crumbs_en.append((f"{name_en} {year}".strip() if year else name_en,
                          f"{BASE_URL_EN}/race/{quote(slug_en_race)}/"))
    if stage_label_en:
        crumbs_en.append((stage_label_en, f"{BASE_URL_EN}/stage/{quote(slug_en)}/"))
    crumbs_en.append(("Start order", None))
    body_en = breadcrumb_html(crumbs_en) + f'<h1>{esc(display_title_en)}</h1><p>{esc(desc_en)}</p>'
    rd_updated_at = rd.get("startOrderImportedAt") or rd.get("updatedAt")
    dir_path = f"en/start-order/{slug_en}"
    os.makedirs(dir_path, exist_ok=True)
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        f.write(og_page_en(
            title_en,
            desc_en,
            canonical_en,
            es_url=canonical_es,
            og_image=og_img_en,
            body_html=body_en,
            json_ld_objs=[breadcrumb_list(crumbs_en)],
            container_id="startOrderContent",
            spa_script="/js/orden-salida.js",
            page_ids={"race-day-id": rd.get("id"), "race-id": rd.get("raceId")},
            date_modified=rd_updated_at,
            robots=race_robots(race),
        ))
    so_en_count += 1
print(f"  → {so_en_count} start orders EN")

# ── RESULTADOS (UCI in-house) ──
# Una página por (carrera × etapa) con clasificaciones propias
# (race_uci_stages.keepForWeb). El enrutado de js/resultados.js usa el
# slug de la CARRERA + segmento de etapa: /resultados/<slug>/etapa-N/.
# Crear los directorios base aunque no haya filas (git add no debe fallar).
print("Generando páginas OG para resultados...")
if generation_enabled("results"):
    os.makedirs("resultados", exist_ok=True)
    os.makedirs("en/results", exist_ok=True)
res_stages_raw = family_get("results",
    "race_uci_stages?select=raceId,raceDayId,stageNumber&keepForWeb=eq.true&order=id"
    + (f"&raceId={in_filter(SELECTED_RACE_IDS)}" if SELECTIVE else "")
)
res_suffix_by_day = sector_suffixes(racedays_all) if generation_enabled("results") else {}
# Agrupar entradas sectorizadas por carrera ((None, '') = final / un día).
res_real_by_race = {}
for st in (res_stages_raw or []):
    _rid = st.get("raceId")
    if not _rid:
        continue
    _rf = race_map.get(_rid, {}).get("raceFormat")
    _entry = result_entry_key(_rf, st.get("stageNumber"), st.get("raceDayId"), res_suffix_by_day)
    res_real_by_race.setdefault(_rid, set()).add(_entry)
for _rid, _entries in list(res_real_by_race.items()):
    res_real_by_race[_rid] = without_ambiguous_plain_entries(_entries)

# Adelantar la creación: TODA jornada publicada (no descanso) recibe ya su
# página de resultados, tenga o no clasificación real todavía (decisión
# producto 2026-07-06). Se genera con contenido "aún sin
# disputar" y, en cuanto `race_uci_stages.keepForWeb` aporte datos reales,
# la MISMA URL pasa a servir la clasificación (sin re-crear/mover nada).
res_days_by_race = {}
for _rd in emit_rows(racedays_all, "results"):
    _rid = _rd.get("raceId")
    # El descanso no tiene página de resultados. La CANCELADA sí: desde
    # 2026-07-16 su página existe y muestra el aviso de cancelación + las
    # generales arrastradas de la etapa anterior (js/resultados.js), así
    # que es contenido real, no un placeholder de algo que nunca llegará.
    if not _rid or _rd.get("isRestDay"):
        continue
    _rf = race_map.get(_rid, {}).get("raceFormat")
    _sn = None if _rf == "one_day" else _rd.get("stageNumber")
    if _rf != "one_day" and _sn is None:
        continue
    _entry = result_entry_key(_rf, _sn, _rd.get("id"), res_suffix_by_day)
    res_days_by_race.setdefault(_rid, set()).add(_entry)
res_by_race = {
    rid: res_real_by_race.get(rid, set()) | res_days_by_race.get(rid, set())
    for rid in set(res_real_by_race) | set(res_days_by_race)
}
print(f"  → {len(res_by_race)} carreras con página de resultados "
      f"({len(res_real_by_race)} con clasificación real)")

# Índice (raceId, (stageNumber, suffix)) → race_day para enriquecer la descripción
# de resultados con ruta, km y fecha de la jornada. `racedays_all` ya está
# en memoria. Para carreras de un día, la jornada única se indexa también
# bajo raceId (la clasificación llega con stageNumber=None).
rd_by_result_entry = {}
rd_oneday_by_race = {}
for _rd in emit_rows(racedays_all, "results"):
    _rid = _rd.get("raceId")
    if not _rid:
        continue
    _rf = race_map.get(_rid, {}).get("raceFormat")
    _entry = result_entry_key(_rf, _rd.get("stageNumber"), _rd.get("id"), res_suffix_by_day)
    rd_by_result_entry[(_rid, _entry)] = _rd
    if _rf == "one_day" and not _rd.get("isRestDay"):
        rd_oneday_by_race[_rid] = _rd

def _res_seg_es(n, suffix=""):
    return result_segment(n, suffix, is_en=False)
def _res_seg_en(n, suffix=""):
    return result_segment(n, suffix, is_en=True)
def _res_stage_label_es(n, suffix=""):
    return result_stage_label(n, suffix, is_en=False)
def _res_stage_label_en(n, suffix=""):
    return result_stage_label(n, suffix, is_en=True)

# Ruta «A > B» + «N km» de un race_day (o '' si no hay datos).
def _res_route_km(_rd):
    if not _rd:
        return "", ""
    s = _rd.get("startLocation") or ""
    f_ = _rd.get("finishLocation") or ""
    route = s if (not f_ or s == f_) else f"{s} > {f_}"
    kv = _rd.get("distanceKm")
    km = f"{f'{kv:g}'.replace('.', ',')} km" if kv else ""
    return route, km

res_count = 0
res_en_count = 0
# Con jornadas pedidas, cada carrera emite solo las páginas de esas jornadas
# (res_days_by_race solo recoge las pedidas) y las de resultado de carrera
# completa (sin etapa), que no pertenecen a ninguna jornada concreta.
if SELECTIVE:
    _res_selected = {}
    for _rid, _entries in res_by_race.items():
        if _rid in SELECTED_RACE_IDS:
            _res_selected[_rid] = ({entry for entry in _entries if entry in res_days_by_race.get(_rid, ())}
                                   | {entry for entry in _entries if entry[0] is None})
    _res_rows = _res_selected.items() if generation_enabled("results") else ()
else:
    _res_rows = emit_rows(res_by_race.items(), "results")
for race_id, stage_set in _res_rows:
    race = race_map.get(race_id, {})
    slug_es = race.get("slug")
    slug_en = race.get("slugEn")
    year = race.get("year", "")
    name_es = race.get("name", "")
    name_en = race.get("nameEn") or name_es
    race_slug_es = slug_es or ""
    race_slug_en = race.get("slugEn") or slug_es or ""
    hero_es = f"{name_es} {year}".strip()
    hero_en = f"{name_en} {year}".strip()
    is_one_day_res = race.get("raceFormat") == "one_day"
    res_de_art = de_articulo(name_es)
    og_image = DEFAULT_OG_IMAGE
    for stage_entry in sorted(stage_set, key=result_entry_sort_key):
        stage_num, stage_suffix = stage_entry
        # race_day correspondiente: por entrada sectorizada; para un día,
        # la clasificación llega con stageNumber=None → jornada única.
        res_rd = rd_by_result_entry.get((race_id, stage_entry))
        if res_rd is None and is_one_day_res:
            res_rd = rd_oneday_by_race.get(race_id)
        res_route, res_km = _res_route_km(res_rd)
        res_route_km = ", ".join(p for p in (res_route, res_km) if p)
        res_date = format_weekday_date(res_rd.get("dateKey")) if res_rd and res_rd.get("dateKey") else ""
        res_clasifs = "resultados de etapa, general, puntos, montaña y jóvenes"
        # Etapa CANCELADA: no habrá clasificación oficial nunca. Su página
        # existe (aviso + generales arrastradas de la etapa anterior).
        res_cancelled = bool(res_rd and res_rd.get("isCancelledDay"))
        res_has_data = (stage_entry in res_real_by_race.get(race_id, set())
                        or (res_cancelled and not is_one_day_res and bool(res_real_by_race.get(race_id))))
        res_robots = race_robots(race) if res_has_data else ROBOTS_NOINDEX
        # Prólogo/etapa Nª (con y sin artículo) — una sola vez para las
        # combinaciones ES/EN que lo usan más abajo.
        et_ord_bare = "prólogo" if stage_num == 0 else ((f"etapa {stage_num}{stage_suffix}" if stage_suffix else f"{stage_num}ª etapa") if stage_num is not None else None)
        et_ord_art = "el prólogo" if stage_num == 0 else ((f"la etapa {stage_num}{stage_suffix}" if stage_suffix else f"la {stage_num}ª etapa") if stage_num is not None else None)
        et_art = "del" if stage_num == 0 else "de la"
        et_ord_en = ("the prologue" if stage_num == 0 else f"stage {stage_num}{stage_suffix}") if stage_num is not None else None
        # ── ES ──
        if slug_es:
            seg = _res_seg_es(stage_num, stage_suffix)
            res_stage_label = _res_stage_label_es(stage_num, stage_suffix)
            # h1 e imagen: sin cambios. Título y descripción: las consultas que
            # llegan a estas páginas dicen «clasificación» (727 impresiones
            # frente a 247 de «resultado», Search Console 2026-10-09) y el
            # recorte ronda los 60 caracteres: las dos palabras abren el título
            # y no lleva sufijo de marca.
            # Misma cadena con y sin datos: la página adelantada no avisa de que
            # falta la clasificación. Espejo en js/resultados.js.
            display_title = f"Resultados - {hero_es} - {res_stage_label}"
            hero_search_es = f"{race_search_name(race)} {year}".strip()
            if is_one_day_res:
                title = f"Clasificación y resultados {hero_search_es}"
            elif stage_num is None:
                title = f"Clasificación final y resultados {hero_search_es}"
            else:
                title = f"Clasificación y resultados {'prólogo' if stage_num == 0 else f'etapa {stage_num}{stage_suffix}'} {hero_search_es}"
            if res_cancelled:
                # Cancelada: no habrá clasificación. Se dice lo que pasó.
                _et = et_ord_art if stage_num is not None else "la carrera"
                description = f"{_et.capitalize()} {res_de_art} {hero_es} se canceló" if stage_num is not None \
                    else f"{hero_es}: carrera cancelada"
                description += f" ({res_route_km})" if res_route_km else ""
                description += "."
                if res_date:
                    description += f" {res_date}."
                description += " No hubo clasificación; la general se mantiene como en la etapa anterior."
            elif is_one_day_res:
                # «Clasificación del Tour de Flandes 2026 (Brujas > Oudenaarde,
                #  253 km): resultados completos y ganador. Domingo 5 de abril.»
                description = f"Clasificación {res_de_art} {hero_es}"
                description += f" ({res_route_km})" if res_route_km else ""
                # Pruebas femeninas: «ganadora».
                _winner = "ganadora" if race.get("gender") == "female" else "ganador"
                description += f": resultados completos y {_winner}."
                if res_date:
                    description += f" {res_date}."
            elif stage_num is not None:
                # «Clasificación de la 4ª etapa de la Vuelta a Suiza 2026 (Bad
                #  Ragaz > Villars, 153 km): resultados de etapa, general, puntos,
                #  montaña y jóvenes. Sábado 20 de junio.»
                description = f"Clasificación {et_art} {et_ord_bare} {res_de_art} {hero_es}"
                if res_route_km:
                    description += f" ({res_route_km})"
                description += f": {res_clasifs}."
                if res_date:
                    description += f" {res_date}."
            else:
                # Clasificación final de una vuelta por etapas.
                description = (f"Clasificación final {res_de_art} {hero_es}: "
                               "general, puntos, montaña, jóvenes y equipos.")
            canonical = f"{BASE_URL}/resultados/{quote(slug_es)}/" + (f"{seg}/" if seg else "")
            crumbs = [
                ("Inicio", f"{BASE_URL}/"),
                (f"Temporada {year}" if year else "Temporada",
                 f"{BASE_URL}/calendario/" + (f"?year={year}" if year else "")),
            ]
            if race_slug_es:
                crumbs.append((hero_es if year else name_es,
                               f"{BASE_URL}/competicion/{quote(race_slug_es)}/"))
            crumbs.append(("Resultados", None))
            body = start_order_body(display_title, description, crumbs)
            en_url = None
            if slug_en:
                en_seg = _res_seg_en(stage_num, stage_suffix)
                en_url = f"{BASE_URL_EN}/results/{quote(slug_en)}/" + (f"{en_seg}/" if en_seg else "")
            dir_path = f"resultados/{slug_es}" + (f"/{seg}" if seg else "")
            os.makedirs(dir_path, exist_ok=True)
            with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
                source = og_page(title, description, canonical, og_image,
                                body_html=body,
                                json_ld_objs=[breadcrumb_list(crumbs)],
                                container_id="resultsContent",
                                spa_script="/js/resultados.js",
                                page_ids={"race-id": race_id},
                                robots=res_robots,
                                en_url=en_url)
                f.write(source)
            res_count += 1
        # ── EN ──
        if slug_en:
            seg_en = _res_seg_en(stage_num, stage_suffix)
            stage_label_en = _res_stage_label_en(stage_num, stage_suffix)
            display_title_en = f"Results - {hero_en} - {stage_label_en}"
            # Título y descripción: espejo de la versión ES, sin aviso de datos
            # pendientes ni sufijo de marca. Espejo en js/resultados.js.
            if is_one_day_res:
                title_en = f"{hero_en} results and classification"
            elif stage_num is None:
                title_en = f"{hero_en} final classification and results"
            else:
                title_en = f"{hero_en} {'prologue' if stage_num == 0 else f'stage {stage_num}{stage_suffix}'} results and classification"
            # Ruta/km/fecha EN del mismo race_day (res_rd).
            if res_rd:
                _se = res_rd.get("startLocationEn") or res_rd.get("startLocation") or ""
                _fe = res_rd.get("finishLocationEn") or res_rd.get("finishLocation") or ""
                _re = _se if (not _fe or _se == _fe) else f"{_se} > {_fe}"
                _kve = res_rd.get("distanceKm")
                _kme = f"{f'{_kve:g}'} km" if _kve else ""
                res_route_km_en = ", ".join(p for p in (_re, _kme) if p)
                res_date_en = format_weekday_date_en(res_rd.get("dateKey")) if res_rd.get("dateKey") else ""
            else:
                res_route_km_en = ""
                res_date_en = ""
            res_clasifs_en = "stage results, GC, points, KOM and youth"
            if res_cancelled:
                # Cancelada: no habrá clasificación (ver rama ES).
                desc_en = (f"{et_ord_en.capitalize()} of the {hero_en} was cancelled"
                           if stage_num is not None else f"The {hero_en} was cancelled")
                desc_en += f" ({res_route_km_en})" if res_route_km_en else ""
                desc_en += "."
                if res_date_en:
                    desc_en += f" {res_date_en}."
                desc_en += " There was no classification; the GC stands as after the previous stage."
            elif is_one_day_res:
                # «Classification and results of the Tour of Flanders 2026
                #  (Bruges > Oudenaarde, 253 km): full results and winner.
                #  Sunday 5 April.»
                desc_en = f"Classification and results of the {hero_en}"
                desc_en += f" ({res_route_km_en})" if res_route_km_en else ""
                desc_en += ": full results and winner."
                if res_date_en:
                    desc_en += f" {res_date_en}."
            elif stage_num is not None:
                desc_en = f"Classification and results for {et_ord_en} of the {hero_en}"
                if res_route_km_en:
                    desc_en += f" ({res_route_km_en})"
                desc_en += f": {res_clasifs_en}."
                if res_date_en:
                    desc_en += f" {res_date_en}."
            else:
                desc_en = (f"Final classification of the {hero_en}: "
                           "GC, points, KOM, youth and teams.")
            canonical_en = f"{BASE_URL_EN}/results/{quote(slug_en)}/" + (f"{seg_en}/" if seg_en else "")
            canonical_es = (f"{BASE_URL}/resultados/{quote(slug_es)}/" + (f"{_res_seg_es(stage_num, stage_suffix)}/" if _res_seg_es(stage_num, stage_suffix) else "")) if slug_es else None
            crumbs_en = [("Home", f"{BASE_URL_EN}/")]
            if year:
                crumbs_en.append((f"{year} season", f"{BASE_URL_EN}/season/"))
            if race_slug_en:
                crumbs_en.append((hero_en if year else name_en,
                                  f"{BASE_URL_EN}/race/{quote(race_slug_en)}/"))
            crumbs_en.append(("Results", None))
            body_en = breadcrumb_html(crumbs_en) + f'<h1>{esc(display_title_en)}</h1><p>{esc(desc_en)}</p>'
            dir_path = f"en/results/{slug_en}" + (f"/{seg_en}" if seg_en else "")
            os.makedirs(dir_path, exist_ok=True)
            with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
                f.write(og_page_en(
                    title_en, desc_en, canonical_en,
                    es_url=canonical_es,
                    og_image=DEFAULT_OG_IMAGE,
                    body_html=body_en,
                    json_ld_objs=[breadcrumb_list(crumbs_en)],
                    container_id="resultsContent",
                    spa_script="/js/resultados.js",
                    page_ids={"race-id": race_id},
                    robots=res_robots))
            res_en_count += 1
print(f"  → {res_count} resultados ES · {res_en_count} resultados EN")

# ── PERFILES DE ELEVACIÓN ──
print("Generando páginas OG para perfiles de elevación...")
# Crear el directorio aunque no haya filas: el `git add perfil/` posterior
# falla con bash -eo pipefail si la ruta no existe, abortando todo el commit.
os.makedirs("perfil", exist_ok=True)
perfil_rds_raw = family_get("extras",
    "race_days?select=id,slug,slugEn,raceId,stageNumber,dateKey,isRestDay,"
    "startLocation,finishLocation,startLocationEn,finishLocationEn,"
    "distanceKm,profileSummits,profileWaypoints,profileNotViewable,updatedAt"
    "&editorialStatus=eq.published&slug=not.is.null"
    "&elevationProfile=not.is.null&order=id" + DAY_FILTER
)
# Perfil visible: con elevationProfile y sin profileNotViewable, como el
# sitemap y los canónicos de assets. Lista común a las páginas ES y EN.
perfil_rds = [rd for rd in perfil_rds_raw if not rd.get("profileNotViewable")]
perfil_count = 0
for rd in emit_rows(perfil_rds, "extras"):
    slug = rd.get("slug")
    if not slug:
        continue
    n_summits      = len(rd.get("profileSummits")  or [])
    n_waypoints    = len(rd.get("profileWaypoints") or [])
    n_waypoints_sp = len([w for w in (rd.get("profileWaypoints") or [])
                          if w.get("type") in ("intermediate_sprint","bonus_sprint")])
    # Generamos siempre que haya elevationProfile aunque no existan
    # anotaciones — un prólogo o CRI sin puertos sigue ofreciendo
    # curva, recorrido y horarios.

    race = race_map.get(rd.get("raceId"), {})
    race_name = race.get("name", "")
    race_year = race.get("year", "")
    race_slug = race.get("slug", "")
    is_one_day = race.get("raceFormat") == "one_day"
    stage_num = rd.get("stageNumber")
    start_loc = rd.get("startLocation", "") or ""
    finish_loc = rd.get("finishLocation", "") or ""
    same_or_one = not finish_loc or start_loc == finish_loc
    date_key = rd.get("dateKey", "")
    is_rest = bool(rd.get("isRestDay"))

    sl = stage_label(stage_num) if stage_num is not None else ""
    if is_one_day:
        display_title = f"{race_name}{(' ' + str(race_year)) if race_year else ''}"
    elif sl:
        display_title = f"{race_name} {race_year} - {sl}"
    else:
        display_title = f"{race_name} {race_year}" if race_year else race_name

    perfil_race_title = f"{race_name} {race_year}".strip() if race_year else race_name
    perfil_stage_lower = ("" if (is_one_day or is_rest or stage_num is None)
                          else ("prólogo" if stage_num == 0 else f"etapa {stage_num}"))
    title = (f"Perfil {perfil_race_title} {perfil_stage_lower} - Calendario Ciclismo"
             if perfil_stage_lower else f"Perfil {perfil_race_title} - Calendario Ciclismo")
    annot_str = f"{n_summits} puertos" if n_summits else ""
    if n_waypoints_sp:
        annot_str = (annot_str + f", {n_waypoints_sp} sprints") if annot_str else f"{n_waypoints_sp} sprints"

    # «Perfil y recorrido de [la Nª etapa del] X 2026: NNN km con salida
    # en A y meta en B. D de mes de YYYY.» — espejo en js/perfil-pub.js.
    race_title = f"{race_name} {race_year}".strip() if race_year else race_name
    km_val = rd.get("distanceKm")
    km_txt = f"{f'{km_val:g}'.replace('.', ',')} km" if km_val else ""
    if start_loc:
        loc_txt = (f"con inicio y final en {start_loc}" if same_or_one
                   else f"con salida en {start_loc} y meta en {finish_loc}")
    else:
        loc_txt = ""
    sn_desc = None if (is_one_day or is_rest or stage_num is None) else stage_num
    de_art = de_articulo(race_name)
    if sn_desc is None:
        desc_head = f"Perfil y recorrido de {race_title}"
    elif sn_desc == 0:
        desc_head = f"Perfil y recorrido del prólogo {de_art} {race_title}"
    else:
        desc_head = f"Perfil y recorrido de la {sn_desc}ª etapa {de_art} {race_title}"
    desc_tail = " ".join(p for p in (km_txt, loc_txt) if p)
    description = f"{desc_head}: {desc_tail}." if desc_tail else f"{desc_head}."
    if date_key:
        description += f" {format_full_date(date_key)}."

    og_image = DEFAULT_OG_IMAGE
    canonical = f"{BASE_URL}/perfil/{quote(slug)}/"

    crumbs = [("Inicio", f"{BASE_URL}/")]
    if race_year:
        crumbs.append((f"Temporada {race_year}", f"{BASE_URL}/calendario/?year={race_year}"))
    if race_slug and not is_one_day:
        comp_name = f"{race_name} {race_year}" if race_year else race_name
        crumbs.append((comp_name, f"{BASE_URL}/competicion/{quote(race_slug)}/"))
    jornada_name = display_title if is_one_day else (sl or display_title)
    crumbs.append((jornada_name, f"{BASE_URL}/jornada/{quote(slug)}/"))
    crumbs.append(("Perfil de elevación", None))

    rd_updated_at = (rd.get("updatedAt") or "")[:10] or None

    route_str = start_loc if same_or_one and start_loc else (f"{start_loc} › {finish_loc}" if finish_loc else "")
    km = rd.get("distanceKm")
    parts = []
    if route_str: parts.append(f'<p class="static-meta"><strong>Recorrido:</strong> {esc(route_str)}</p>')
    if km:        parts.append(f'<p class="static-meta"><strong>Distancia:</strong> {esc(str(km).replace(".", ","))} km</p>')
    if annot_str: parts.append(f'<p class="static-meta">{esc(annot_str)}</p>')
    parts.append(page_links_html(day_by_id.get(rd.get("id"), rd), race, skip=("perfil",)))
    body = breadcrumb_html(crumbs) + f'<h1>{esc(title.replace(" - Calendario Ciclismo", ""))}</h1>' + ''.join(parts)

    json_ld_list = [breadcrumb_list(crumbs)]
    slug_en = rd.get("slugEn") or slug
    en_url = (f"{BASE_URL_EN}/profile/{quote(slug_en)}/"
              if slug_en and (race.get("nameEn") or race.get("name")) else None)
    dir_path = f"perfil/{slug}"
    os.makedirs(dir_path, exist_ok=True)
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        source = og_page(title, description, canonical, og_image,
                        body_html=body, json_ld_objs=json_ld_list,
                        container_id="perfilEtapaContent",
                        spa_script="/js/perfil-pub.js",
                        page_ids={"race-day-id": rd.get("id"), "race-id": rd.get("raceId")},
                        main_class="pfe-wrap",
                        date_published=date_key or None,
                        date_modified=rd_updated_at or date_key or None,
                        robots=race_robots(race),
                        en_url=en_url)
        f.write(source)
    perfil_count += 1

print(f"  → {perfil_count} perfiles")

# ── PÁGINAS DE MAPA DEL RECORRIDO (Leaflet) ────────────────
# Opt-in por jornada: solo las que tienen routeGpxUrl. Gemelas del
# perfil pero con mapa interactivo (spa_script mapa-pub.js).
print("Generando páginas OG para mapas del recorrido...")
os.makedirs("mapa", exist_ok=True)
os.makedirs("en/route-map", exist_ok=True)
mapa_rds = family_get("extras",
    "race_days?select=id,slug,slugEn,raceId,stageNumber,dateKey,isRestDay,"
    "startLocation,finishLocation,startLocationEn,finishLocationEn,"
    "distanceKm,profileSummits,profileWaypoints,updatedAt"
    "&editorialStatus=eq.published&slug=not.is.null"
    "&routeGpxUrl=not.is.null&order=id" + DAY_FILTER
)
mapa_count = 0
mapa_en_count = 0
for rd in emit_rows(mapa_rds, "extras"):
    slug = rd.get("slug")
    if not slug:
        continue
    race = race_map.get(rd.get("raceId"), {})
    race_name = race.get("name", "")
    race_year = race.get("year", "")
    race_slug = race.get("slug", "")
    is_one_day = race.get("raceFormat") == "one_day"
    stage_num = rd.get("stageNumber")
    start_loc = rd.get("startLocation", "") or ""
    finish_loc = rd.get("finishLocation", "") or ""
    same_or_one = not finish_loc or start_loc == finish_loc
    date_key = rd.get("dateKey", "")
    is_rest = bool(rd.get("isRestDay"))

    sl = stage_label(stage_num) if stage_num is not None else ""
    if is_one_day:
        display_title = f"{race_name}{(' ' + str(race_year)) if race_year else ''}"
    elif sl:
        display_title = f"{race_name} {race_year} - {sl}"
    else:
        display_title = f"{race_name} {race_year}" if race_year else race_name

    mapa_race_title = f"{race_name} {race_year}".strip() if race_year else race_name
    mapa_stage_lower = ("" if (is_one_day or is_rest or stage_num is None)
                        else ("prólogo" if stage_num == 0 else f"etapa {stage_num}"))
    title = (f"Mapa del recorrido {mapa_race_title} {mapa_stage_lower} - Calendario Ciclismo"
             if mapa_stage_lower else f"Mapa del recorrido {mapa_race_title} - Calendario Ciclismo")

    # «Mapa del recorrido de [la Nª etapa del] X 2026: NNN km con salida
    # en A y meta en B. D de mes de YYYY.» — espejo en js/mapa-pub.js.
    race_title = f"{race_name} {race_year}".strip() if race_year else race_name
    km_val = rd.get("distanceKm")
    km_txt = f"{f'{km_val:g}'.replace('.', ',')} km" if km_val else ""
    if start_loc:
        loc_txt = (f"con inicio y final en {start_loc}" if same_or_one
                   else f"con salida en {start_loc} y meta en {finish_loc}")
    else:
        loc_txt = ""
    sn_desc = None if (is_one_day or is_rest or stage_num is None) else stage_num
    de_art = de_articulo(race_name)
    if sn_desc is None:
        desc_head = f"Mapa del recorrido de {race_title}"
    elif sn_desc == 0:
        desc_head = f"Mapa del recorrido del prólogo {de_art} {race_title}"
    else:
        desc_head = f"Mapa del recorrido de la {sn_desc}ª etapa {de_art} {race_title}"
    desc_tail = " ".join(p for p in (km_txt, loc_txt) if p)
    description = f"{desc_head}: {desc_tail}." if desc_tail else f"{desc_head}."
    if date_key:
        description += f" {format_full_date(date_key)}."

    og_image = DEFAULT_OG_IMAGE
    canonical = f"{BASE_URL}/mapa/{quote(slug)}/"

    crumbs = [("Inicio", f"{BASE_URL}/")]
    if race_year:
        crumbs.append((f"Temporada {race_year}", f"{BASE_URL}/calendario/?year={race_year}"))
    if race_slug and not is_one_day:
        comp_name = f"{race_name} {race_year}" if race_year else race_name
        crumbs.append((comp_name, f"{BASE_URL}/competicion/{quote(race_slug)}/"))
    jornada_name = display_title if is_one_day else (sl or display_title)
    crumbs.append((jornada_name, f"{BASE_URL}/jornada/{quote(slug)}/"))
    crumbs.append(("Mapa del recorrido", None))

    rd_updated_at = (rd.get("updatedAt") or "")[:10] or None
    route_str = start_loc if same_or_one and start_loc else (f"{start_loc} › {finish_loc}" if finish_loc else "")
    parts = []
    if route_str: parts.append(f'<p class="static-meta"><strong>Recorrido:</strong> {esc(route_str)}</p>')
    if km_txt:    parts.append(f'<p class="static-meta"><strong>Distancia:</strong> {esc(km_txt)}</p>')
    parts.append(page_links_html(day_by_id.get(rd.get("id"), rd), race, skip=("mapa",)))
    body = breadcrumb_html(crumbs) + f'<h1>{esc(title.replace(" - Calendario Ciclismo", ""))}</h1>' + ''.join(parts)

    slug_en = rd.get("slugEn") or slug
    en_url = (f"{BASE_URL_EN}/route-map/{quote(slug_en)}/"
              if slug_en and (race.get("nameEn") or race_name) else None)
    dir_path = f"mapa/{slug}"
    os.makedirs(dir_path, exist_ok=True)
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        source = og_page(title, description, canonical, og_image,
                        body_html=body, json_ld_objs=[breadcrumb_list(crumbs)],
                        container_id="mapaEtapaContent",
                        spa_script="/js/mapa-pub.js",
                        page_ids={"race-day-id": rd.get("id"), "race-id": rd.get("raceId")},
                        main_class="pfe-wrap",
                        head_extra=LEAFLET_HEAD,
                        date_published=date_key or None,
                        date_modified=rd_updated_at or date_key or None,
                        robots=race_robots(race),
                        en_url=en_url)
        f.write(source)
    mapa_count += 1

    # EN
    slug_en = rd.get("slugEn") or slug
    name_en = race.get("nameEn") or race_name
    if slug_en and name_en:
        year = race_year
        sn = stage_num
        stage_label_en = "Prologue" if sn == 0 else (f"Stage {sn}" if sn is not None else "")
        title_en_base = f"{name_en} {year}".strip() if year else name_en
        display_title_en = (f"{title_en_base} - {stage_label_en}"
                            if stage_label_en and not is_one_day else title_en_base)
        start_loc_en  = rd.get("startLocationEn") or start_loc
        finish_loc_en = rd.get("finishLocationEn") or finish_loc
        circuit_en = not finish_loc_en or start_loc_en == finish_loc_en
        km_txt_en = f"{km_val:g} km" if km_val else ""
        if start_loc_en:
            loc_txt_en = (f"starting and finishing in {start_loc_en}" if circuit_en
                          else f"from {start_loc_en} to {finish_loc_en}")
        else:
            loc_txt_en = ""
        if sn_desc is None:
            desc_head_en = f"Route map of {title_en_base}"
        elif sn_desc == 0:
            desc_head_en = f"Route map of the prologue of {title_en_base}"
        else:
            desc_head_en = f"Route map of stage {sn_desc} of {title_en_base}"
        desc_tail_en = " ".join(p for p in (km_txt_en, loc_txt_en) if p)
        desc_en = f"{desc_head_en}: {desc_tail_en}." if desc_tail_en else f"{desc_head_en}."
        if date_key:
            desc_en += f" {format_full_date_en(date_key)}."
        canonical_en = f"{BASE_URL_EN}/route-map/{quote(slug_en)}/"
        canonical_es = f"{BASE_URL}/mapa/{quote(slug)}/"
        mapa_stage_lower_en = ("" if (is_one_day or is_rest or sn is None)
                               else ("prologue" if sn == 0 else f"stage {sn}"))
        title_en = (f"{title_en_base} {mapa_stage_lower_en} route map - Calendario Ciclismo"
                    if mapa_stage_lower_en else f"{title_en_base} route map - Calendario Ciclismo")
        crumbs_en = [("Home", f"{BASE_URL_EN}/")]
        if year:
            crumbs_en.append((f"{year} season", f"{BASE_URL_EN}/calendar/?year={year}"))
        race_slug_en = race.get("slugEn") or race_slug
        if race_slug_en and not is_one_day:
            crumbs_en.append((title_en_base, f"{BASE_URL_EN}/race/{quote(race_slug_en)}/"))
        crumbs_en.append((display_title_en if is_one_day else (stage_label_en or display_title_en),
                          f"{BASE_URL_EN}/stage/{quote(slug_en)}/"))
        crumbs_en.append(("Route map", None))
        route_str_en = (start_loc_en if circuit_en and start_loc_en
                        else (f"{start_loc_en} › {finish_loc_en}" if finish_loc_en else ""))
        parts_en = []
        if route_str_en: parts_en.append(f'<p class="static-meta"><strong>Route:</strong> {esc(route_str_en)}</p>')
        if km_txt_en:    parts_en.append(f'<p class="static-meta"><strong>Distance:</strong> {esc(km_txt_en)}</p>')
        parts_en.append(page_links_html(day_by_id.get(rd.get("id"), rd), race, "en", skip=("mapa",)))
        body_en = (breadcrumb_html(crumbs_en)
                   + f'<h1>{esc(title_en.replace(" - Calendario Ciclismo", ""))}</h1>' + ''.join(parts_en))
        dir_path_en = f"en/route-map/{slug_en}"
        os.makedirs(dir_path_en, exist_ok=True)
        with output_open(f"{dir_path_en}/index.html", "w", encoding="utf-8") as f:
            f.write(og_page_en(
                title_en,
                desc_en, canonical_en,
                es_url=canonical_es,
                og_image=DEFAULT_OG_IMAGE,
                body_html=body_en,
                json_ld_objs=[breadcrumb_list(crumbs_en)],
                container_id="mapaEtapaContent",
                spa_script="/js/mapa-pub.js",
                page_ids={"race-day-id": rd.get("id"), "race-id": rd.get("raceId")},
                main_class="pfe-wrap",
                head_extra=LEAFLET_HEAD,
                date_published=date_key or None,
                date_modified=rd_updated_at or date_key or None,
                robots=race_robots(race)))
        mapa_en_count += 1

print(f"  → {mapa_count} mapas ES, {mapa_en_count} mapas EN")

# ── PÁGINAS EN ─────────────────────────────────────────────
print("Generando páginas EN...")
os.makedirs("en/race", exist_ok=True)
os.makedirs("en/stage", exist_ok=True)
os.makedirs("en/startlist", exist_ok=True)
os.makedirs("en/profile", exist_ok=True)

en_count = 0

# EN — competiciones
for race in emit_rows(races, "races"):
    slug_en = race.get("slugEn")
    name_en = race.get("nameEn") or race.get("name") or ""
    if not slug_en or not name_en:
        continue
    slug_es  = race.get("slug", "")
    year     = race.get("year") or ""
    canonical_en = f"{BASE_URL_EN}/race/{quote(slug_en)}/"
    canonical_es = f"{BASE_URL}/competicion/{quote(slug_es)}/" if slug_es else None
    # Un día: misma consolidación que la competición ES, hacia la jornada.
    _oneday_rd_en = oneday_stage(race) if race.get("raceFormat") == "one_day" else None
    if _oneday_rd_en and _oneday_rd_en.get("slugEn"):
        canonical_en = f"{BASE_URL_EN}/stage/{quote(_oneday_rd_en['slugEn'])}/"
        canonical_es = f"{BASE_URL}/jornada/{quote(_oneday_rd_en['slug'])}/"
    start = race.get("startDate") or ""
    end   = race.get("endDate") or ""
    is_one_day_en = race.get("raceFormat") == "one_day"
    title_en = f"{name_en} {year}".strip() if year else name_en
    page_title_en = (f"{title_en}: route, schedule and TV - Calendario Ciclismo" if is_one_day_en
                     else f"{title_en}: stages, route and TV - Calendario Ciclismo")
    cancelled_en = bool(race.get("isCancelled"))
    race_stages_en = stages_by_race.get(race.get("id"), [])
    _comp_days_en = [d for d in race_stages_en if not d.get("isRestDay")]
    _comp_km_en = round(sum(float(d.get("distanceKm") or 0) for d in _comp_days_en))
    desc_en = race_description_en(title_en, start, end, is_one_day_en,
                                  stages_count=len(_comp_days_en), total_km=_comp_km_en)
    og_img_en = DEFAULT_OG_IMAGE
    country_en = (race.get("countryCode") or "").upper() or None
    race_updated_en = (race.get("updatedAt") or "")[:10] or None

    crumbs_en = [
        ("Home", f"{BASE_URL_EN}/"),
        (f"{year} season" if year else "Season", f"{BASE_URL_EN}/season/"),
        (title_en, None),
    ]
    representative_stage_en = next(
        (s for s in race_stages_en
         if not s.get("isRestDay") and s.get("dateKey")
         and (s.get("startLocationEn") or s.get("startLocation")
              or s.get("finishLocationEn") or s.get("finishLocation"))),
        None,
    )
    representative_location_en = (
        (representative_stage_en or {}).get("startLocationEn")
        or (representative_stage_en or {}).get("startLocation")
        or (representative_stage_en or {}).get("finishLocationEn")
        or (representative_stage_en or {}).get("finishLocation")
        or None
    )
    representative_country_en = (
        ((representative_stage_en or {}).get("countryCode")
         or race.get("countryCode") or "").upper() or None
    )
    il_items_en = []
    pos_en = 0
    for _s in race_stages_en:
        if _s.get("isRestDay"): continue
        pos_en += 1
        sn_s = _s.get("stageNumber")
        slen = "Prologue" if sn_s == 0 else (f"Stage {sn_s}" if sn_s is not None else f"Stage {pos_en}")
        s_start_en = _s.get("startLocationEn") or _s.get("startLocation") or ""
        s_finish_en = _s.get("finishLocationEn") or _s.get("finishLocation") or ""
        route_s = s_start_en if (not s_finish_en or s_start_en == s_finish_en) else f"{s_start_en} – {s_finish_en}"
        item_name_en = f"{slen}: {route_s}" if route_s else slen
        s_slug_en = _s.get("slugEn") or _s.get("slug", "")
        if s_slug_en:
            il_items_en.append((pos_en, item_name_en, f"{BASE_URL_EN}/stage/{quote(s_slug_en)}/"))

    competition_event_en = sports_event(
            name=title_en,
            start_date=start or (representative_stage_en or {}).get("dateKey") or None,
            end_date=end or start or (representative_stage_en or {}).get("dateKey") or None,
            url=canonical_en,
            description=desc_en,
            image=og_img_en,
            location_name=representative_location_en,
            location_country=representative_country_en or country_en,
            cancelled=cancelled_en,
            date_published=start or None,
            date_modified=race_updated_en or end or start or None,
            organizer_url=race.get("websiteUrl") or None,
            organizer_name=name_en,
            sport="Road cycling",
        )
    json_ld_en = [obj for obj in (competition_event_en, breadcrumb_list(crumbs_en)) if obj]
    if il_items_en and len(race_stages_en) > 1:
        json_ld_en.insert(1, item_list(f"Stages of {title_en}", il_items_en))

    # Body HTML EN
    body_parts_en = [breadcrumb_html(crumbs_en)]
    body_parts_en.append(f'<h1>{esc(title_en)}</h1>')
    if start or end:
        body_parts_en.append(f'<p class="static-date">{esc(date_range_en(start, end))}</p>')
    body_parts_en.append(f'<p>{esc(desc_en)}</p>')
    sl_url_en = startlist_url(race, "en")
    if sl_url_en:
        body_parts_en.append(f'<p class="static-meta static-links"><a href="{esc(sl_url_en)}">Startlist</a></p>')
    if race_stages_en and len(race_stages_en) > 1:
        stage_items_en = []
        for _s in race_stages_en:
            sn_s = _s.get("stageNumber")
            slen = "Prologue" if sn_s == 0 else (f"Stage {sn_s}" if sn_s is not None else "Stage")
            s_start_en = _s.get("startLocationEn") or _s.get("startLocation") or ""
            s_finish_en = _s.get("finishLocationEn") or _s.get("finishLocation") or ""
            route_s = s_start_en if (not s_finish_en or s_start_en == s_finish_en) else f"{s_start_en} › {s_finish_en}"
            km_s = _s.get("distanceKm")
            km_part_s = f" · {km_s} km" if km_s else ""
            text_s = f"{slen}: {route_s}{km_part_s}" if route_s else slen
            s_slug_en = _s.get("slugEn") or _s.get("slug", "")
            if _s.get("isRestDay"):
                stage_items_en.append(f'<li class="static-rest">{esc(slen)}: Rest day</li>')
            elif s_slug_en:
                extra_en = links_html(stage_page_links(_s, race, "en"), "en", labels={
                    "perfil": "Profile", "mapa": "Map"})
                stage_items_en.append(f'<li><a href="{BASE_URL_EN}/stage/{quote(s_slug_en)}/">{esc(text_s)}</a>'
                                      + (f' · {extra_en}' if extra_en else '') + '</li>')
            else:
                stage_items_en.append(f'<li>{esc(text_s)}</li>')
        body_parts_en.append(f'<h2>Stages</h2><ul class="static-stage-list">{"".join(stage_items_en)}</ul>')
    body_en = ''.join(body_parts_en)

    dir_path = f"en/race/{slug_en}"
    os.makedirs(dir_path, exist_ok=True)
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        f.write(og_page_en(
            page_title_en,
            desc_en,
            canonical_en,
            es_url=canonical_es,
            og_image=og_img_en,
            body_html=body_en,
            json_ld_objs=json_ld_en,
            spa_script=COMPETICION_SCRIPT,
            page_ids={"race-id": race.get("id")},
            container_id="competicionContent",
            date_published=start or None,
            date_modified=race_updated_en or end or start or None,
            robots=race_robots(race),
        ))
    en_count += 1

# EN — jornadas
for rd in emit_rows(racedays, "stages"):
    slug_en = rd.get("slugEn")
    if not slug_en:
        continue
    race   = race_map.get(rd.get("raceId") or "", {})
    name_en = race.get("nameEn") or race.get("name") or ""
    if not name_en:
        continue
    slug_es = rd.get("slug", "")
    slug_en_race = race.get("slugEn") or race.get("slug") or ""
    is_one_day_en = race.get("raceFormat") == "one_day"
    is_rest_en    = bool(rd.get("isRestDay"))
    is_cancelled_en = bool(rd.get("isCancelledDay")) or bool(race.get("isCancelled"))
    year_en = race.get("year") or ""
    canonical_en = f"{BASE_URL_EN}/stage/{quote(slug_en)}/"
    canonical_es = None
    if slug_es:
        # Alias de slug: misma consolidación que la jornada ES, hacia la maestra.
        master_rd = day_by_slug.get(canonical_slug_by_slug.get(slug_es, slug_es), rd)
        canonical_es = f"{BASE_URL}/jornada/{quote(master_rd['slug'])}/"
        if master_rd.get("slugEn"):
            canonical_en = f"{BASE_URL_EN}/stage/{quote(master_rd['slugEn'])}/"
    tr_en   = (rd.get("translations") or {}).get("en", {})
    desc_en_val = tr_en.get("description", {}).get("value") if isinstance(tr_en.get("description"), dict) else None
    sn = rd.get("stageNumber")
    stage_label_en = "Prologue" if sn == 0 else (f"Stage {sn}" if sn else "")
    date_key_en = rd.get("dateKey", "")
    start_en = rd.get("startLocationEn") or rd.get("startLocation") or ""
    finish_en = rd.get("finishLocationEn") or rd.get("finishLocation") or ""
    same_en = not finish_en or start_en == finish_en
    km_en = rd.get("distanceKm")
    km_txt_en = str(km_en) + " km" if km_en else ""
    route_en = start_en if same_en else f"{start_en} › {finish_en}"

    # Build title (paridad con camposEn en tools/publicacion/head.mjs y js/jornada.js)
    base_title_en = f"{name_en} {year_en}".strip() if year_en else name_en
    detail_en = ", ".join(p for p in (route_en, km_txt_en) if p)
    if is_rest_en:
        title_en = f"{base_title_en}, {stage_label_en or 'Rest day'}: Rest day - Calendario Ciclismo"
    elif is_one_day_en:
        title_en = f"{base_title_en}: route, schedule and TV - Calendario Ciclismo"
    else:
        head_en = f"{base_title_en} {stage_label_en}".strip() if stage_label_en else base_title_en
        title_en = f"{head_en}: {detail_en or 'route, schedule and TV'} - Calendario Ciclismo"

    # Build description (~110–145 car., paridad con ES)
    short_date_en = ""
    if date_key_en:
        try:
            _p_en = date_key_en.split("-")
            short_date_en = f"{int(_p_en[2])} {MONTHS_EN[int(_p_en[1]) - 1]}"
        except Exception:
            short_date_en = ""
    date_par_en = f" ({short_date_en})" if short_date_en else ""
    tail_desc_en = stage_description_tail(rd, race, (), lang="en")
    if is_rest_en:
        _wd_en = format_weekday_full_date_en(date_key_en) if date_key_en else ""
        desc_en = f"Rest day of {base_title_en}{f' ({_wd_en})' if _wd_en else ''}."
    elif is_one_day_en:
        head_desc_en = f"{base_title_en}{date_par_en}"
        desc_en = desc_en_val or (f"{head_desc_en}: {detail_en}. {tail_desc_en}" if detail_en else f"{head_desc_en}. {tail_desc_en}")
    else:
        head_desc_en = f"{stage_label_en or 'Stage'} of {base_title_en}{date_par_en}"
        desc_en = desc_en_val or (f"{head_desc_en}: {detail_en}. {tail_desc_en}" if detail_en else f"{head_desc_en}. {tail_desc_en}")

    og_img_en = DEFAULT_OG_IMAGE

    # Breadcrumbs EN
    crumbs_en = [("Home", f"{BASE_URL_EN}/")]
    if year_en:
        crumbs_en.append((f"{year_en} season", f"{BASE_URL_EN}/season/"))
    if slug_en_race and not is_one_day_en:
        comp_name_en = f"{name_en} {year_en}".strip() if year_en else name_en
        crumbs_en.append((comp_name_en, f"{BASE_URL_EN}/race/{quote(slug_en_race)}/"))
    if is_one_day_en:
        crumbs_en.append((base_title_en, None))
    else:
        crumbs_en.append((stage_label_en or title_en, None))

    # JSON-LD EN
    json_ld_list_en = []
    if not is_rest_en:
        location_name_en = None
        if same_en and start_en:
            location_name_en = start_en
        elif start_en and finish_en:
            location_name_en = f"{start_en} → {finish_en}"
        elif start_en:
            location_name_en = start_en
        rd_country_en = (rd.get("countryCode") or race.get("countryCode") or "").upper() or None
        og_title_en = base_title_en if is_one_day_en else title_en.replace(" - Calendario Ciclismo", "")
        stage_start_en, stage_end_en = stage_event_bounds(rd, date_key_en)
        stage_event_en = sports_event(
            name=og_title_en,
            start_date=stage_start_en,
            end_date=stage_end_en,
            url=canonical_en,
            description=desc_en,
            image=og_img_en,
            location_name=location_name_en,
            location_country=rd_country_en,
            cancelled=is_cancelled_en,
            organizer_url=race.get("websiteUrl") or None,
            organizer_name=name_en,
            sport="Road cycling",
        )
        if stage_event_en:
            json_ld_list_en.append(stage_event_en)
    json_ld_list_en.append(breadcrumb_list(crumbs_en))
    stage_videos_en = stage_videos_jsonld(rd, race, videos_by_day.get(rd.get("id"), ()), lang="en")
    if stage_videos_en:
        json_ld_list_en.append(stage_videos_en)

    # Body HTML EN (pre-render with H1 and breadcrumbs)
    parts_en = []
    if route_en: parts_en.append(f'<p class="static-meta"><strong>Route:</strong> {esc(route_en)}</p>')
    if km_txt_en: parts_en.append(f'<p class="static-meta"><strong>Distance:</strong> {esc(km_txt_en)}</p>')
    if date_key_en: parts_en.append(f'<p class="static-meta"><strong>Date:</strong> {esc(format_full_date_en(date_key_en))}</p>')
    parts_en.append(page_links_html(rd, race, "en"))
    h1_en = f"{name_en} {year_en}".strip() if year_en else name_en
    body_en = breadcrumb_html(crumbs_en) + f'<h1>{esc(h1_en)}</h1>' + ''.join(parts_en)

    rd_updated_en = (rd.get("updatedAt") or "")[:10] or None
    dir_path = f"en/stage/{slug_en}"
    os.makedirs(dir_path, exist_ok=True)
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        f.write(og_page_en(
            title_en,
            desc_en,
            canonical_en,
            es_url=canonical_es,
            og_image=og_img_en,
            body_html=body_en,
            json_ld_objs=json_ld_list_en,
            spa_script=JORNADA_SCRIPT,
            page_ids={"race-day-id": rd.get("id"), "race-id": rd.get("raceId")},
            container_id="jornadaContent",
            date_published=date_key_en or None,
            date_modified=rd_updated_en or date_key_en or None,
            robots=race_robots(race),
        ))
    en_count += 1

# EN — inscritos
for race in emit_rows(races, "extras"):
    slug_en = race.get("slugEn")
    name_en = race.get("nameEn") or race.get("name") or ""
    if not slug_en or not name_en:
        continue
    slug_es = race.get("slug", "")
    year = race.get("year") or ""
    race_id_en = race.get("id")
    hero_en = f"{name_en} {year}".strip() if year else name_en
    provisional_en = bool(race.get("startlistProvisional"))
    sl_label_en = "Provisional startlist" if provisional_en else "Startlist"
    provisional_note_en = " (provisional, subject to change)" if provisional_en else ""
    n_teams_en = sl_team_counts.get(race_id_en, 0)
    n_riders_en = sl_rider_counts.get(race_id_en, 0)
    canonical_en = f"{BASE_URL_EN}/startlist/{quote(slug_en)}/"
    canonical_es = f"{BASE_URL}/inscritos/{quote(slug_es)}/" if slug_es else None
    title_tail_en = "provisional startlist" if provisional_en else "startlist and race numbers"
    title_en = f"{hero_en}: {title_tail_en} - Calendario Ciclismo"
    display_title_sl_en = f"{sl_label_en} - {hero_en}"
    if n_teams_en > 0 and n_riders_en > 0:
        desc_en = f"Startlist of {n_teams_en} teams and {n_riders_en} riders for {hero_en}{provisional_note_en}. Race numbers and participants."
    elif n_teams_en > 0:
        desc_en = f"Startlist of {n_teams_en} teams for {hero_en}{provisional_note_en}. Race numbers and participants."
    else:
        desc_en = f"Startlist of teams and riders for {hero_en}{provisional_note_en}. Race numbers and participants."
    og_img_sl = DEFAULT_OG_IMAGE
    # Sin jornadas publicadas, sin miga de la carrera (camposInscritosEn).
    crumbs_sl = [
        ("Home", f"{BASE_URL_EN}/"),
        (f"{year} season" if year else "Season", f"{BASE_URL_EN}/season/"),
        *([(hero_en, f"{BASE_URL_EN}/race/{quote(slug_en)}/")]
          if stages_by_race.get(race_id_en) else []),
        (sl_label_en, None),
    ]
    date_sl = date_range_en(race.get("startDate"), race.get("endDate"))
    body_sl = (breadcrumb_html(crumbs_sl) + f'<h1>{esc(display_title_sl_en)}</h1>'
               + (f'<p class="static-date">{esc(date_sl)}</p>' if date_sl else "")
               + f'<p>{esc(desc_en)}</p>' + inscritos_context_html(race, "en"))
    dir_path = f"en/startlist/{slug_en}"
    os.makedirs(dir_path, exist_ok=True)
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        f.write(og_page_en(
            title_en,
            desc_en,
            canonical_en,
            es_url=canonical_es,
            og_image=og_img_sl,
            body_html=body_sl,
            json_ld_objs=[breadcrumb_list(crumbs_sl)],
            spa_script="/js/inscritos.js",
            page_ids={"race-id": race_id_en},
            container_id="startlistContent",
            robots=race_robots(race) if n_teams_en > 0 else ROBOTS_NOINDEX,
        ))
    en_count += 1

# EN — perfiles de elevación
en_perfil_count = 0
for rd in emit_rows(perfil_rds, "extras"):
    slug_es  = rd.get("slug")
    slug_en  = rd.get("slugEn") or slug_es
    if not slug_en:
        continue
    race = race_map.get(rd.get("raceId"), {})
    name_en = race.get("nameEn") or race.get("name") or ""
    if not name_en:
        continue
    year     = race.get("year") or ""
    slug_en_race = race.get("slugEn") or race.get("slug") or ""
    is_one_day = race.get("raceFormat") == "one_day"
    sn = rd.get("stageNumber")
    stage_label_en = "Prologue" if sn == 0 else (f"Stage {sn}" if sn is not None else "")
    title_en = f"{name_en} {year}".strip() if year else name_en
    if stage_label_en and not is_one_day:
        display_title_en = f"{title_en} - {stage_label_en}"
    else:
        display_title_en = title_en

    # «Profile and route of [stage N of] X 2026: NNN km from A to B.
    # D Month YYYY.» — espejo en js/perfil-pub.js.
    start_loc_en  = rd.get("startLocationEn") or rd.get("startLocation") or ""
    finish_loc_en = rd.get("finishLocationEn") or rd.get("finishLocation") or ""
    circuit_en = not finish_loc_en or start_loc_en == finish_loc_en
    km_val = rd.get("distanceKm")
    km_txt_en = f"{km_val:g} km" if km_val else ""
    if start_loc_en:
        loc_txt_en = (f"starting and finishing in {start_loc_en}" if circuit_en
                      else f"from {start_loc_en} to {finish_loc_en}")
    else:
        loc_txt_en = ""
    sn_desc = None if (is_one_day or rd.get("isRestDay") or sn is None) else sn
    if sn_desc is None:
        desc_head_en = f"Profile and route of {title_en}"
    elif sn_desc == 0:
        desc_head_en = f"Profile and route of the prologue of {title_en}"
    else:
        desc_head_en = f"Profile and route of stage {sn_desc} of {title_en}"
    desc_tail_en = " ".join(p for p in (km_txt_en, loc_txt_en) if p)
    desc_en = f"{desc_head_en}: {desc_tail_en}." if desc_tail_en else f"{desc_head_en}."
    date_key_en = rd.get("dateKey") or ""
    if date_key_en:
        desc_en += f" {format_full_date_en(date_key_en)}."

    canonical_en = f"{BASE_URL_EN}/profile/{quote(slug_en)}/"
    canonical_es = f"{BASE_URL}/perfil/{quote(slug_es)}/" if slug_es else None

    # Cuerpo pre-renderizado: espejo del mapa EN.
    crumbs_en = [("Home", f"{BASE_URL_EN}/")]
    if year:
        crumbs_en.append((f"{year} season", f"{BASE_URL_EN}/calendar/?year={year}"))
    if slug_en_race and not is_one_day:
        crumbs_en.append((title_en, f"{BASE_URL_EN}/race/{quote(slug_en_race)}/"))
    crumbs_en.append((display_title_en if is_one_day else (stage_label_en or display_title_en),
                      f"{BASE_URL_EN}/stage/{quote(slug_en)}/"))
    crumbs_en.append(("Elevation profile", None))
    route_str_en = (start_loc_en if circuit_en and start_loc_en
                    else (f"{start_loc_en} › {finish_loc_en}" if finish_loc_en else ""))
    parts_en = []
    if route_str_en: parts_en.append(f'<p class="static-meta"><strong>Route:</strong> {esc(route_str_en)}</p>')
    if km_txt_en:    parts_en.append(f'<p class="static-meta"><strong>Distance:</strong> {esc(km_txt_en)}</p>')
    parts_en.append(page_links_html(day_by_id.get(rd.get("id"), rd), race, "en", skip=("perfil",)))
    body_en = (breadcrumb_html(crumbs_en)
               + f'<h1>{esc(f"Profile - {display_title_en}")}</h1>' + ''.join(parts_en))

    dir_path = f"en/profile/{slug_en}"
    os.makedirs(dir_path, exist_ok=True)
    perfil_stage_lower_en = ("" if (is_one_day or rd.get("isRestDay") or sn is None)
                             else ("prologue" if sn == 0 else f"stage {sn}"))
    perfil_title_en = (f"{title_en} {perfil_stage_lower_en} profile - Calendario Ciclismo"
                       if perfil_stage_lower_en else f"{title_en} elevation profile - Calendario Ciclismo")
    with output_open(f"{dir_path}/index.html", "w", encoding="utf-8") as f:
        f.write(og_page_en(
            perfil_title_en,
            desc_en,
            canonical_en,
            es_url=canonical_es,
            og_image=DEFAULT_OG_IMAGE,
            body_html=body_en,
            json_ld_objs=[breadcrumb_list(crumbs_en)],
            container_id="perfilEtapaContent",
            spa_script="/js/perfil-pub.js",
            page_ids={"race-day-id": rd.get("id"), "race-id": rd.get("raceId")},
            main_class="pfe-wrap",
            robots=race_robots(race),
        ))
    en_perfil_count += 1

en_count += en_perfil_count + so_en_count
print(f"  → {en_count} páginas EN ({en_perfil_count} profiles, {so_en_count} start orders)")
print(f"Total: {race_count + day_count + inscritos_count + so_count + perfil_count + so_en_count} páginas OG generadas")

# CC-CX: páginas independientes, incluidas aunque la pestaña del menú esté oculta.
print("Generando páginas de ciclocross...")
cx_races = (_cx_prefetched if _cx_prefetched is not None
            else family_get("cx", CX_RACES_QUERY))
def cx_round_map(races):
    """Mapa raceId -> (n, total) por torneo con el orden del contrato de generales CX.

    Orden: coalesce(categoria.dateKey, race.dateKey), startTimeUtc NULLS LAST y
    race.id. Una carrera con varias categorías cuenta como una sola ronda. Una
    carrera cancelada en su totalidad sale de la numeración.
    """
    from cx_calendar import cx_date_in_season
    groups = {}
    for race in races:
        tournament = race.get("cx_tournaments") or {}
        if tournament.get("id") and not race.get("isCancelled"):
            groups.setdefault(tournament["id"], []).append(race)
    rounds = {}
    for group in groups.values():
        def round_key(race):
            season = race.get("seasonKey")
            entries = [((c.get("dateKey") or race["dateKey"]), c.get("startTimeUtc") or "")
                       for c in race.get("cx_race_categories") or []]
            entries = [entry for entry in entries if cx_date_in_season(entry[0], season)]
            if not entries:
                entries.append((race["dateKey"], ""))
            date, start = min(entries, key=lambda entry: (entry[0], entry[1] == "", entry[1]))
            return (date, start == "", start, race["id"])
        group.sort(key=round_key)
        total = len(group)
        for index, race in enumerate(group):
            rounds[race["id"]] = (index + 1, total)
    return rounds


def cx_round_badge(round_number, lang="es"):
    if not round_number or round_number[1] <= 1:
        return ""
    n, total = round_number
    aria = f"Round {n} of {total}" if lang == "en" else f"Prueba {n} de {total}"
    return (f'<span class="cx-round-badge"><span aria-hidden="true">{n}/{total}</span>'
            f'<span class="sr-only">{esc(aria)}</span></span>')


def _cx_fold(value):
    import unicodedata
    return "".join(
        ch for ch in unicodedata.normalize("NFD", str(value or ""))
        if unicodedata.category(ch) != "Mn"
    ).lower().strip()


def _cx_has_cx(value):
    import re
    return bool(re.search(r"(?:ciclocross|ciclocrós|cyclo-?cross|\bcx\b)", str(value or ""), re.I))


def _cx_city_of(venue):
    import re
    return re.sub(r"\s*\([^)]*\)\s*$", "", str(venue or "")).split(",")[0].strip()


def _cx_short_tournament(tournament, lang="es"):
    raw = ((tournament.get("nameEn") if lang == "en" else None) or tournament.get("name") or "").strip()
    if not raw:
        return ""
    low = _cx_fold(raw)
    if lang == "en":
        if low == "uci cyclocross world cup":
            return "Cyclocross World Cup"
        if low == "telenet superprestige":
            return "Superprestige"
        if low == "x2o badkamers trofee":
            return "X2O Trofee"
        if low == "coupe de france de cyclo-cross":
            return "Coupe de France Cyclocross"
        return raw
    if low == "copa del mundo uci":
        return "Copa del Mundo"
    if low == "telenet superprestige":
        return "Superprestige"
    if low == "x2o badkamers trofee":
        return "X2O"
    return raw


def cx_tournament_seo_name(tournament, lang="es"):
    """Paridad con cxTournamentSeoName de js/cx/tournament-seo.js."""
    season = tournament.get("seasonKey") or ""
    if lang == "en":
        raw = (tournament.get("nameEn") or tournament.get("name") or "").strip()
        base = raw if _cx_has_cx(raw) else f"{raw} Cyclocross"
        return f"{base} {season}" if season and season not in base else base
    raw = (tournament.get("name") or "").strip()
    clean = "Copa del Mundo" if raw.lower() == "copa del mundo uci" else raw
    base = clean if _cx_has_cx(clean) else f"{clean} de ciclocross"
    return f"{base} {season}" if season and season not in raw else base


def cx_tournament_title(tournament, lang="es"):
    """Paridad con cxTournamentTitle de js/cx/tournament-seo.js."""
    seo_name = cx_tournament_seo_name(tournament, lang)
    if lang == "en":
        return f"{seo_name}: calendar and standings - Calendario Ciclismo"
    return f"{seo_name}: calendario y clasificación - Calendario Ciclismo"


def cx_tournament_description(tournament, races, lang="es"):
    """Paridad con js/cx/tournament-seo.js."""
    from cx_calendar import cx_date_in_season
    seo_name = cx_tournament_seo_name(tournament, lang)
    season = tournament["seasonKey"]
    own = {race["id"]: race for race in races
           if (race.get("tournamentId") or (race.get("cx_tournaments") or {}).get("id")) == tournament["id"]
           and not race.get("isCancelled")
           and cx_date_in_season(race.get("dateKey"), season)}
    dates = sorted(value for race in own.values()
                   for value in [race.get("dateKey"), race.get("endDateKey")]
                   + [category.get("dateKey") for category in race.get("cx_race_categories") or []]
                   if cx_date_in_season(value, season))
    count = len(own)
    if lang == "en":
        def date_label_en(value):
            return f"{int(value[8:10])} {MONTHS_EN[int(value[5:7]) - 1]}"
        range_en = f" from {date_label_en(dates[0])} to {date_label_en(dates[-1])}" if dates else ""
        return (f"{seo_name} ({count} {'round' if count == 1 else 'rounds'}{range_en}): "
                "calendar, schedule, overall standings, results and how to watch on TV.")
    def date_label(value):
        return f"{int(value[8:10])} de {MESES[int(value[5:7]) - 1]}"
    date_range = f" del {date_label(dates[0])} al {date_label(dates[-1])}" if dates else ""
    return (f"{seo_name} ({count} {'prueba' if count == 1 else 'pruebas'}{date_range}): "
            "calendario, horarios, clasificación general, resultados y TV.")


def cx_spanish_audience_body(es_url):
    """Página EN de una carrera o un torneo solo nacional: aviso sin contenido."""
    from cx_calendar import CX_SPANISH_AUDIENCE_TITLE, CX_SPANISH_AUDIENCE_TEXT, CX_SPANISH_AUDIENCE_LINK
    return (f'<header class="cx-race-header"><h1>{esc(CX_SPANISH_AUDIENCE_TITLE)}</h1>'
            f'<p>{esc(CX_SPANISH_AUDIENCE_TEXT)}</p>'
            f'<p><a href="{esc(es_url)}">{esc(CX_SPANISH_AUDIENCE_LINK)}</a></p></header>')


def generate_cx_tournament_pages(races, only_ids=None):
    from cx_calendar import cx_date_in_season, cx_race_has_english, cx_tournament_has_english
    rounds = cx_round_map(races)
    tournaments = {race["cx_tournaments"]["id"]:race["cx_tournaments"] for race in races if race.get("cx_tournaments")}
    if only_ids is not None:
        tournaments = {key: value for key, value in tournaments.items() if key in only_ids}
    for tournament in tournaments.values():
        slug, season = tournament["slug"], tournament["seasonKey"]
        es_url = f"{BASE_URL}/ciclocross/torneos/{quote(slug)}/"
        en_url = f"{BASE_URL_EN}/cyclocross/series/{quote(slug)}/"
        has_english = cx_tournament_has_english(tournament["id"], races)
        for lang, canonical in [("es",es_url),("en",en_url)]:
            name = (tournament.get("nameEn") if lang == "en" else None) or tournament["name"]
            agenda = f"{BASE_URL_EN}/cyclocross/" if lang == "en" else f"{BASE_URL}/ciclocross/"
            crumbs = [("Calendario Ciclismo",BASE_URL_EN if lang == "en" else BASE_URL),("Cyclocross" if lang == "en" else "Ciclocross",agenda),(name,None)]
            body = (f'<header data-cx-tournament-id="{esc(tournament["id"])}" data-cx-tournament-name="{esc(name)}" data-cx-season="{esc(season)}" data-cx-logo="{esc(tournament.get("logoUrl"))}">'
                    + breadcrumb_html(crumbs) + f'<h1>{esc(name)}</h1></header>')
            days = {}
            for race in races:
                if (race.get("cx_tournaments") or {}).get("id") != tournament["id"] or race.get("isCancelled"):
                    continue
                if lang == "en" and not cx_race_has_english(race):
                    continue
                dates = {category.get("dateKey") or race["dateKey"]
                         for category in race.get("cx_race_categories") or []
                         if cx_date_in_season(category.get("dateKey") or race["dateKey"], season)}
                for date in dates or {race["dateKey"]}:
                    days.setdefault(date, []).append(race)
            body += '<div class="cx-tournament-list">'
            for date, entries in sorted(days.items()):
                date_label = (format_weekday_date_en if lang == "en" else format_weekday_date)(date)
                body += (f'<section class="cx-agenda-day" data-date="{esc(date)}"><h3 class="cx-day-label">{esc(date_label)}</h3><ul>'
                         + ''.join(f'<li><a href="{esc(agenda + quote((race.get("slugEn") if lang == "en" else None) or race["slug"]) + "/")}">{esc((race.get("nameEn") if lang == "en" else None) or race["name"])}</a> {cx_round_badge(rounds.get(race["id"]),lang)}</li>' for race in entries)
                         + '</ul></section>')
            body += '</div>'
            kwargs = dict(title=cx_tournament_title(tournament, lang),
                description=cx_tournament_description(tournament,races,lang),
                canonical_url=canonical,og_image=DEFAULT_OG_IMAGE,body_html=body,
                json_ld_objs=[breadcrumb_list(crumbs)],container_id="cxAgendaContent",
                spa_script="/js/ciclocross.js",head_extra='<link rel="stylesheet" href="/css/ciclocross.css">')
            if lang == "en" and not has_english:
                # Torneo solo nacional: aviso sin contenido y fuera del índice.
                kwargs.update(body_html=body.split('<div class="cx-tournament-list">')[0] + cx_spanish_audience_body(es_url),
                              json_ld_objs=[], robots="noindex, follow")
            if lang == "en":
                source = og_page_en(es_url=es_url,**kwargs)
            elif has_english:
                source = og_page(en_url=en_url,**kwargs)
            else:
                source = og_page(**kwargs)
            path = f"en/cyclocross/series/{slug}" if lang == "en" else f"ciclocross/torneos/{slug}"
            os.makedirs(path,exist_ok=True)
            with output_open(f"{path}/index.html","w",encoding="utf-8") as file:
                file.write(source)
    return len(tournaments)

def _cx_short_dates(start, end=None, lang="es"):
    months = MONTHS_EN if lang == "en" else MESES
    def parse(key):
        parts = str(key or "").split("-")
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            return int(parts[0]), int(parts[1]), int(parts[2])
        return None
    a = parse(start)
    b = parse(end) if end and end != start else None
    if not a:
        return str(start or "")
    if not b:
        return f"{a[2]} {months[a[1] - 1]} {a[0]}" if lang == "en" else f"{a[2]} de {months[a[1] - 1]} de {a[0]}"
    if a[0] == b[0] and a[1] == b[1]:
        return f"{a[2]}–{b[2]} {months[a[1] - 1]} {a[0]}" if lang == "en" else f"{a[2]}–{b[2]} de {months[a[1] - 1]} de {a[0]}"
    if a[0] == b[0]:
        return (f"{a[2]} {months[a[1] - 1]} – {b[2]} {months[b[1] - 1]} {a[0]}" if lang == "en"
                else f"{a[2]} de {months[a[1] - 1]} – {b[2]} de {months[b[1] - 1]} de {a[0]}")
    return (f"{a[2]} {months[a[1] - 1]} {a[0]} – {b[2]} {months[b[1] - 1]} {b[0]}" if lang == "en"
            else f"{a[2]} de {months[a[1] - 1]} de {a[0]} – {b[2]} de {months[b[1] - 1]} de {b[0]}")


def cx_race_seo_name(race, lang="es"):
    """Paridad con cxRaceSeoName de js/cx/race-seo.js."""
    import re
    name = ((race.get("nameEn") if lang == "en" else None) or race.get("name") or "").strip()
    venue = ((race.get("venueEn") if lang == "en" else None) or race.get("venue") or "").strip()
    city = _cx_city_of(venue)
    year = str(race.get("dateKey") or "")[:4]
    year_suffix = f" {year}" if year and year not in name else ""
    tournament = race.get("cx_tournaments") or None
    race_class = race.get("class") or ""
    name_fold, city_fold = _cx_fold(name), _cx_fold(city)

    if race_class == "CDM":
        prefix = "Cyclocross World Cup" if lang == "en" else "Copa del Mundo ciclocross"
        if city and (name_fold == city_fold or city_fold in name_fold):
            return f"{prefix} {city}{year_suffix}"
        if city:
            return f"{prefix} {city}{year_suffix} ({name})"
        return f"{prefix} {name}{year_suffix}"

    if race_class in ("CM", "CC", "CN"):
        base = name
        if not _cx_has_cx(base):
            if lang == "en":
                if re.search(r"\bNational Championships\b", base, re.I):
                    base = re.sub(r"\bNational Championships\b", "Cyclocross National Championships", base, count=1, flags=re.I)
                else:
                    base = f"{base} Cyclocross"
            else:
                base = f"{base} de ciclocross"
        place = f" ({city})" if city and city_fold not in name_fold else ""
        return f"{base}{year_suffix}{place}"

    if tournament:
        t_short = _cx_short_tournament(tournament, lang)
        cx_tag = "" if (_cx_has_cx(name) or _cx_has_cx(t_short)) else (" cyclocross" if lang == "en" else " ciclocross")
        if city and name_fold == city_fold:
            return f"{t_short}{cx_tag} {name}{year_suffix}"
        return f"{name}{year_suffix} ({t_short}{cx_tag})"

    cx_tag = "" if _cx_has_cx(name) else (" cyclocross" if lang == "en" else " ciclocross")
    return f"{name}{cx_tag}{year_suffix}"


def _cx_append_country(subject, country):
    if not country or _cx_fold(country) in _cx_fold(subject):
        return subject
    if subject.endswith(")"):
        return f"{subject[:-1]}, {country})"
    return f"{subject} ({country})"


_CX_REGIONS_ES = {
    "ES-CT": "Cataluña", "ES-GA": "Galicia", "ES-PV": "País Vasco",
    "ES-AN": "Andalucía", "ES-AR": "Aragón", "ES-AS": "Asturias",
    "ES-CB": "Cantabria", "ES-CE": "Ceuta", "ES-CL": "Castilla y León",
    "ES-CM": "Castilla-La Mancha", "ES-CN": "Canarias", "ES-EX": "Extremadura",
    "ES-IB": "Islas Baleares", "ES-MC": "Murcia", "ES-MD": "Madrid",
    "ES-ML": "Melilla", "ES-NC": "Navarra", "ES-RI": "La Rioja",
    "ES-VC": "Comunidad Valenciana",
}


def cx_race_seo(race, page="race", lang="es"):
    """Paridad con js/cx/race-seo.js."""
    seo_name = cx_race_seo_name(race, lang)
    date_short = _cx_short_dates(race.get("dateKey"), race.get("endDateKey"), lang)
    venue = ((race.get("venueEn") if lang == "en" else None) or race.get("venue") or "").strip()
    city = _cx_city_of(venue)
    code = (race.get("countryCode") or "").upper()
    country = (COUNTRY_EN.get(code.lower(), "") if lang == "en" else (_CX_REGIONS_ES.get(code) or pais_es(code))) or code

    desc_subject = seo_name
    if city and _cx_fold(city) not in _cx_fold(seo_name):
        prep = "in" if lang == "en" else "en"
        ctry = f" ({country})" if country and _cx_fold(country) not in _cx_fold(seo_name) else ""
        desc_subject = f"{seo_name} {prep} {city}{ctry}"
    else:
        desc_subject = _cx_append_country(seo_name, country)

    if lang == "en":
        if page == "startlist":
            return (
                f"Startlist: {seo_name} - Calendario Ciclismo",
                f"Startlist and race numbers for {desc_subject}, {date_short}: riders by category, teams and start order.",
            )
        if page == "results":
            return (
                f"Results and standings: {seo_name} - Calendario Ciclismo",
                f"Full results and standings for {desc_subject}, {date_short}: winners, times and classifications by category.",
            )
        tail = "schedule, TV and results" if len(seo_name) <= 44 else "schedule and TV"
        return (
            f"{seo_name}: {tail} - Calendario Ciclismo",
            f"{desc_subject}, {date_short}: category schedules, how to watch on TV and streaming, startlist and results.",
        )

    if page == "startlist":
        return (
            f"Dorsales e inscritos {seo_name} - Calendario Ciclismo",
            f"Dorsales y lista de inscritos de {desc_subject}, {date_short}: corredores por categoría, equipos y orden de salida.",
        )
    if page == "results":
        return (
            f"Resultados y clasificaciones {seo_name} - Calendario Ciclismo",
            f"Resultados y clasificaciones de {desc_subject}, {date_short}: ganadores, tiempos y clasificación por categoría.",
        )
    tail = "horarios, TV y resultados" if len(seo_name) <= 44 else "horarios y TV"
    return (
        f"{seo_name}: {tail} - Calendario Ciclismo",
        f"{desc_subject}, {date_short}: horarios por categoría, dónde ver en TV y streaming, dorsales y resultados.",
    )

def generate_cx_pages(cx_races):
    import re
    from cx_calendar import cx_race_in_season, cx_date_in_season, cx_race_has_english
    cx_races = [race for race in cx_races if cx_race_in_season(race)]
    rounds = cx_round_map(cx_races)
    cx_extra = '<link rel="stylesheet" href="/css/ciclocross.css">'
    emit_ids = tournament_ids = None
    if SELECTIVE:
        # Las pedidas, su torneo y las demás pruebas del torneo cuya insignia
        # de ronda (n/total) cambia al incluir las pedidas.
        requested = [race for race in cx_races if race.get("slug") in SELECTED_CX_SLUGS]
        requested_ids = {race["id"] for race in requested}
        rounds_without = cx_round_map([race for race in cx_races if race["id"] not in requested_ids])
        tournament_ids = {race["cx_tournaments"]["id"] for race in requested if race.get("cx_tournaments")}
        emit_ids = requested_ids | {
            race["id"] for race in cx_races
            if (race.get("cx_tournaments") or {}).get("id") in tournament_ids
            and rounds.get(race["id"]) != rounds_without.get(race["id"])}
    for race in cx_races:
        slug_es = race.get("slug")
        if not slug_es or (emit_ids is not None and race["id"] not in emit_ids):
            continue
        slug_en = race.get("slugEn") or slug_es
        canonical_es = f"{BASE_URL}/ciclocross/{quote(slug_es)}/"
        canonical_en = f"{BASE_URL_EN}/cyclocross/{quote(slug_en)}/"
        has_english = cx_race_has_english(race)
        for lang, slug, canonical in [("es",slug_es,canonical_es),("en",slug_en,canonical_en)]:
            name = (race.get("nameEn") if lang == "en" else None) or race["name"]
            season = race["seasonKey"]
            seo_name = cx_race_seo_name(race, lang=lang)
            title, description = cx_race_seo(race, lang=lang)
            venue = (race.get("venueEn") if lang == "en" else None) or race.get("venue")
            dates = [race["dateKey"]]
            if race.get("endDateKey") and race["endDateKey"] != race["dateKey"]:
                dates.append(race["endDateKey"])
            event = sports_event(seo_name,race["dateKey"],race.get("endDateKey") or race["dateKey"],canonical,description,
                                 image=DEFAULT_OG_IMAGE,location_name=venue,
                                 location_country=race.get("countryCode"),cancelled=race.get("isCancelled",False),
                                 organizer_url=race.get("websiteUrl"),organizer_name=name,same_as=race.get("websiteUrl"),
                                 date_published=(race.get("createdAt") or "")[:10] or None,
                                 date_modified=(race.get("updatedAt") or "")[:10] or None)
            if event:
                event["sport"] = "Cyclo-cross"
                if lang == "en":
                    category_name = "National category" if race.get("class") == "NAC" else f"UCI category {race['class']}"
                else:
                    category_name = "Categoría nacional" if race.get("class") == "NAC" else f"Categoría UCI {race['class']}"
                event["about"] = [{"@type":"Thing","name":category_name}]
                tournament = race.get("cx_tournaments") or {}
                if tournament:
                    tournament_url = (f"{BASE_URL_EN}/cyclocross/series/" if lang == "en" else f"{BASE_URL}/ciclocross/torneos/") + quote(tournament['slug']) + "/"
                    event["about"].append({"@type":"Thing","name":f"{(tournament.get('nameEn') if lang == 'en' else None) or tournament['name']} {season}",
                        "url":tournament_url})
            agenda_url = f"{BASE_URL_EN}/cyclocross/" if lang == "en" else f"{BASE_URL}/ciclocross/"
            crumbs = [("Calendario Ciclismo",BASE_URL_EN if lang == "en" else BASE_URL),
                      ("Cyclocross" if lang == "en" else "Ciclocross",agenda_url)]
            tournament = race.get("cx_tournaments") or {}
            if tournament:
                series_url = (f"{BASE_URL_EN}/cyclocross/series/" if lang == "en" else f"{BASE_URL}/ciclocross/torneos/") + quote(tournament['slug']) + "/"
                crumbs.append((tournament.get("nameEn" if lang == "en" else "name") or tournament['name'],series_url))
            crumbs.append((name,None))
            categories = [c for c in race.get("cx_race_categories") or []
                          if cx_date_in_season(c.get("dateKey") or race["dateKey"],season)]
            tournament = race.get("cx_tournaments") or {}
            round_number = rounds.get(race["id"])
            round_text = f"{round_number[0]}/{round_number[1]}" if round_number and round_number[1] > 1 else ""
            header_detail = " · ".join(str(value) for value in [
                race.get("class"),
                tournament.get("nameEn" if lang == "en" else "name") or tournament.get("name"),
                round_text,
                venue,
            ] if value)
            header_date_text = " – ".join((format_weekday_full_date_en if lang == "en" else format_weekday_full_date)(value) for value in dates)
            if lang != "en":
                header_date_text = header_date_text[:1].upper() + header_date_text[1:]
            body = (f'<header class="cx-race-header" data-cx-race-id="{esc(race["id"])}" data-cx-page="race">'
                    + breadcrumb_html(crumbs) + f'<h1>{esc(name)}</h1>'
                    + f'<p>{esc(header_detail)}</p><p>{esc(header_date_text)}</p>'
                    + '<ul>' + ''.join(f'<li><a href="#{esc(c["category"])}">{esc(c["category"])}</a> · '
                                        f'{esc(c.get("dateKey") or race["dateKey"])}</li>' for c in categories)
                    + '</ul></header>')
            if race.get("websiteUrl"):
                body += ('<section class="jornada-section cx-race-docs"><div class="asset-links">'
                         + f'<a class="asset-btn" href="{esc(race["websiteUrl"])}" target="_blank" rel="noopener">'
                         + ('Official website' if lang == 'en' else 'Web oficial') + '</a></div></section>')
            sections = [("programme","Programme" if lang == "en" else "Programa","?view=programme"),
                        ("startlist","Startlist" if lang == "en" else "Dorsales","startlist/" if lang == "en" else "inscritos/"),
                        ("results","Results" if lang == "en" else "Resultados","results/" if lang == "en" else "resultados/"),
                        ("tv","TV y streaming","?view=tv")]
            if any(re.match(r'^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$', row.get('url') or '')
                   for row in race.get('cx_videos') or []):
                sections.append(("videos","Videos" if lang == "en" else "Vídeos","?view=videos"))
            body += ('<nav class="cx-section-nav" aria-label="' + esc(name) + '">'
                     + ''.join(f'<a data-cx-section-link="{key}" href="{esc(canonical + suffix)}">{esc(label)}</a> '
                               for key,label,suffix in sections) + '</nav>'
                     + f'<p>{esc(description)}</p>')
            kwargs = dict(title=title,description=description,canonical_url=canonical,
                          og_image=DEFAULT_OG_IMAGE,body_html=body,
                          json_ld_objs=[event,breadcrumb_list(crumbs)],container_id="cxRaceContent",
                          spa_script="/js/cx-race.js",head_extra=cx_extra,
                          date_published=(race.get("createdAt") or "")[:10] or None,
                          date_modified=(race.get("updatedAt") or "")[:10] or None)
            if lang == "en" and not has_english:
                # Carrera nacional: la página EN solo muestra el aviso y no se indexa.
                kwargs.update(title=f"{name} - Calendario Ciclismo", body_html=cx_spanish_audience_body(canonical_es),
                              json_ld_objs=[], robots="noindex, follow")
            if lang == "en":
                source = og_page_en(es_url=canonical_es,**kwargs)
            elif has_english:
                source = og_page(en_url=canonical_en,**kwargs)
            else:
                source = og_page(**kwargs)
            path = f"en/cyclocross/{slug}" if lang == "en" else f"ciclocross/{slug}"
            os.makedirs(path,exist_ok=True)
            with output_open(f"{path}/index.html","w",encoding="utf-8") as f:
                f.write(source)
            has_startlist = any(not c.get("isCancelled") and c.get("startlistImportedAt") for c in categories)
            has_results = any(not c.get("isCancelled") and c.get("resultsStatus") in ("provisional", "official") for c in categories)
            for page, suffix_es, suffix_en, label_es, label_en in [
                ("startlist","inscritos","startlist","Dorsales","Startlist"),
                ("results","resultados","results","Resultados","Results"),
            ]:
                suffix = suffix_en if lang == "en" else suffix_es
                label = label_en if lang == "en" else label_es
                page_es, page_en = canonical_es + suffix_es + "/", canonical_en + suffix_en + "/"
                page_url = page_en if lang == "en" else page_es
                page_crumbs = crumbs[:-1] + [(name,canonical),(label,None)]
                page_body = body.replace('data-cx-page="race"',f'data-cx-page="{page}"')
                page_title, page_desc = cx_race_seo(race, page, lang)
                page_has_data = has_startlist if page == "startlist" else has_results
                page_robots = ROBOTS_INDEX if page_has_data else "noindex, follow"
                page_kwargs = {**kwargs,"title":page_title,"description":page_desc,"canonical_url":page_url,
                               "body_html":page_body,"json_ld_objs":[breadcrumb_list(page_crumbs)],
                               "robots":page_robots}
                if lang == "en" and not has_english:
                    page_kwargs.update(title=kwargs["title"], description=kwargs["description"],
                                       body_html=cx_spanish_audience_body(page_es), json_ld_objs=[],
                                       robots="noindex, follow")
                if lang == "en":
                    page_source = og_page_en(es_url=page_es,**page_kwargs)
                elif has_english:
                    page_source = og_page(en_url=page_en,**page_kwargs)
                else:
                    page_source = og_page(**page_kwargs)
                os.makedirs(f"{path}/{suffix}",exist_ok=True)
                with output_open(f"{path}/{suffix}/index.html","w",encoding="utf-8") as f:
                    f.write(page_source)
    generate_cx_tournament_pages(cx_races, tournament_ids)
    return len(cx_races) if emit_ids is None else len(emit_ids)

if generation_enabled("cx"):
    print(f"  → {generate_cx_pages(cx_races)} carreras CX, ES + EN")
