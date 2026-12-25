#!/usr/bin/env python3
"""Bloques regenerables de Pages. La caché nunca contiene fuentes ni config.js."""
import argparse
import hashlib
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tarfile
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from xml.etree import ElementTree

import site_data
from check_seo_output import check_paths, check_site

ROOT = Path(__file__).resolve().parents[2]
CACHE_ROOT = ROOT / ".pages-generated"
STATE_PATH = ROOT / ".pages-build-state.json"
# 3: el tar guarda el HTML OG sin versión de assets; version_assets.py la aplica
# al componer _site.
CONTRACT_VERSION = 3
BLOCKS = {
    "og-races": ("archived_seasons.py", "site_data.py"),
    "og-stages": ("archived_seasons.py", "site_data.py"),
    "og-results": ("archived_seasons.py", "results_routes.py", "site_data.py"),
    "og-extras": ("archived_seasons.py", "site_data.py"),
    "og-cx": ("archived_seasons.py", "cx_calendar.py", "site_data.py"),
    "sitemap": ("gen_sitemap.py", "archived_seasons.py", "cx_calendar.py", "results_routes.py",
                "gen_asset_canonicals.py", "site_data.py"),
    "feeds": ("gen_feeds.py", "site_data.py"),
}
# Generadores que completan un bloque tras su generador principal (BLOCKS[b][0]).
# Se regeneran enteros también en la ampliación incremental.
EXTRA_GENERATORS = {"sitemap": ("gen_asset_canonicals.py",)}
ASSET_CANONICALS = "asset-canonicals.json"
OG_FAMILIES = {
    "og-races": ("competicion", "en/race"),
    "og-stages": ("jornada", "en/stage"),
    "og-results": ("resultados", "en/results"),
    "og-extras": ("inscritos", "en/startlist", "orden-salida", "en/start-order",
                  "perfil", "en/profile", "mapa", "en/route-map"),
    "og-cx": ("ciclocross", "en/cyclocross"),
}
OG_DIRS = tuple(directory for directories in OG_FAMILIES.values() for directory in directories)
SOURCE_INDEXES = ("resultados/index.html", "en/results/index.html",
                  "ciclocross/index.html", "en/cyclocross/index.html")
# Bloques que un dispatch incremental amplía o regenera, por tipo de entrada:
# jornadas (stage_slugs), competiciones (race_slugs) y carreras CX (cx_slugs).
# Orden de los pasos del workflow: la primera familia ampliable genera también
# las siguientes.
STAGE_OG_BLOCKS = ("og-races", "og-stages", "og-results", "og-extras")
SELECTIVE_OG_BLOCKS = (*STAGE_OG_BLOCKS, "og-cx")
STAGE_BLOCKS = (*STAGE_OG_BLOCKS, "sitemap", "feeds")
REQUEST_BLOCKS = {"stage": STAGE_BLOCKS, "race": ("og-races", "sitemap"), "cx": ("og-cx", "sitemap")}
STAGE_DELTA_ROOT = CACHE_ROOT / "_stage-delta"
# Títulos de ejecución (run-name de build-site.yml): solo con jornadas, solo con
# carreras CX, o con competiciones o varias entradas a la vez; en este último
# caso lleva detrás las entradas usadas («page-incremental stage race cx»).
STAGE_RUN_NAME = "stage-incremental"
CX_RUN_NAME = "cx-incremental"
PAGE_RUN_NAME = "page-incremental"
SLUG_INPUTS = (("stage_slugs", "STAGE_SLUGS"), ("race_slugs", "RACE_SLUGS"), ("cx_slugs", "CX_SLUGS"))
MAX_SLUGS = 30
# Dispatch de refresco (input `refresh` de build-site.yml): se planifica como un
# push y no cuenta como solicitud completa ni incremental.
REFRESH_RUN_NAME = "prerender-refresh"
TURN_POLL_SECONDS = 20
TURN_LIMIT_SECONDS = 90 * 60


def utc_now():
    return datetime.now(timezone.utc)


def digest(path):
    result = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            result.update(chunk)
    return result.hexdigest()


def output(name, value):
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as stream:
            key = name.replace("-", "_")
            stream.write(f"{key}={str(value).lower() if isinstance(value, bool) else value}\n")


def og_family_source(source, family):
    """Incluye helpers/consultas comunes y solo los tramos que emiten la familia."""
    def part(start, end=None):
        left = source.index(start)
        return source[left:source.index(end, left)] if end else source[left:]

    shared = source[:source.index("# ── COMPETICIONES: páginas ──")]
    shared += part("# ── JORNADAS ──", "# ── JORNADAS: páginas ──")
    sections = {
        "og-races": (("# ── COMPETICIONES: páginas ──", "# ── JORNADAS ──"),
                     ("# EN — competiciones", "# EN — jornadas")),
        "og-stages": (("# ── JORNADAS: páginas ──", "# ── INSCRITOS ──"),
                      ("# EN — jornadas", "# EN — inscritos")),
        "og-results": (("# ── RESULTADOS (UCI in-house) ──", "# ── PERFILES DE ELEVACIÓN ──"),),
        "og-extras": (("# ── INSCRITOS ──", "# ── RESULTADOS (UCI in-house) ──"),
                      ("# ── PERFILES DE ELEVACIÓN ──", "# ── PÁGINAS EN ──"),
                      ("# EN — inscritos", "# CC-CX: páginas independientes")),
        "og-cx": (("# CC-CX: páginas independientes", None),),
    }
    return shared + "".join(part(start, end) for start, end in sections[family])


def cache_prefix(block, now=None, root=ROOT):
    now = now or utc_now()
    inputs = {
        "contract": CONTRACT_VERSION,
        "python": list(sys.version_info[:2]),
        "sources": {name: digest(root / "tools/site" / name) for name in BLOCKS[block]},
    }
    if block in OG_FAMILIES:
        source = (root / "tools/site/gen_og_pages.py").read_text(encoding="utf-8")
        inputs["sources"]["gen_og_pages.py"] = hashlib.sha256(
            og_family_source(source, block).encode()).hexdigest()
    if block in OG_FAMILIES or block == "sitemap":
        inputs["en_base_url"] = os.environ.get("EN_BASE_URL", "https://calendariociclismo.app/en")
    fingerprint = hashlib.sha256(json.dumps(inputs, sort_keys=True).encode()).hexdigest()
    return f"pages-generated-v{CONTRACT_VERSION}-{block}-{now:%Y-%m-%d}-{fingerprint}-"


def github_json(path, token):
    request = Request(
        f"https://api.github.com/repos/{path}",
        headers={"Accept": "application/vnd.github+json",
                 "Authorization": f"Bearer {token}",
                 "X-GitHub-Api-Version": "2022-11-28"},
    )
    with urlopen(request, timeout=15) as response:
        return json.loads(response.read())


def parse_time(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def title_blocks(title):
    """Bloques que amplía un incremental según su título, o None si no es un incremental.

    Un título «page-incremental» sin entradas (ejecuciones anteriores a ellas)
    se asume que las usó todas."""
    name, *inputs = title.split()
    if name == CX_RUN_NAME:
        return set(REQUEST_BLOCKS["cx"])
    if name == STAGE_RUN_NAME:
        return set(REQUEST_BLOCKS["stage"])
    if name == PAGE_RUN_NAME:
        return set().union(*(REQUEST_BLOCKS[key] for key in (set(inputs) & set(REQUEST_BLOCKS) or REQUEST_BLOCKS)))
    return None


def latest_requests(repository, token, run_number=None):
    """Devuelve la última solicitud completa y, por bloque, el último incremental anterior que lo amplía.

    Tupla (completa, {bloque: creación}). Incluye solicitudes canceladas: la
    cancelación no satisface el refresco, y un incremental cancelado o fallido
    obliga a regenerar sus bloques. Los dispatch de refresco no son solicitudes:
    no invalidan bloques."""
    latest_full, by_block = None, {}
    for event in ("schedule", "workflow_dispatch"):
        query = urlencode({"branch": "main", "event": event, "per_page": 100})
        runs = github_json(f"{repository}/actions/workflows/build-site.yml/runs?{query}", token)["workflow_runs"]
        for run in runs:
            if run["event"] != event or run["head_branch"] != "main":
                raise ValueError("Solicitud de refresco incompatible")
            title = run.get("display_title", "")
            if title == REFRESH_RUN_NAME:
                continue
            requested = parse_time(run["created_at"])
            blocks = title_blocks(title) if title else None
            if blocks is None:
                latest_full = max(latest_full, requested) if latest_full else requested
            elif run_number is not None and run["run_number"] < run_number:
                for block in blocks:
                    by_block[block] = max(by_block[block], requested) if block in by_block else requested
    return (latest_full.isoformat() if latest_full else None,
            {block: requested.isoformat() for block, requested in by_block.items()})


def earlier_active_runs(runs, own):
    """Ejecuciones de la misma rama iniciadas antes que ésta y aún sin terminar."""
    def order(run):
        return parse_time(run.get("run_started_at") or run["created_at"]), run["id"]

    return [run for run in runs
            if run["id"] != own["id"] and run["status"] != "completed"
            and run["head_branch"] == own["head_branch"] and order(run) < order(own)]


def wait_for_turn(sleep=time.sleep, clock=time.monotonic):
    """Cola FIFO entre ejecuciones: la concurrencia de Actions solo guarda una pendiente."""
    repository = os.environ["GITHUB_REPOSITORY"]
    token = os.environ["GITHUB_TOKEN"]
    own = None
    started = clock()
    failures = 0
    while True:
        try:
            own = own or github_json(f"{repository}/actions/runs/{os.environ['GITHUB_RUN_ID']}", token)
            query = urlencode({"branch": own["head_branch"], "per_page": 100})
            runs = github_json(f"{repository}/actions/workflows/build-site.yml/runs?{query}",
                               token)["workflow_runs"]
            failures = 0
        except Exception as error:
            failures += 1
            if failures >= 5:
                raise
            print(f"Cola Pages no comprobable ({type(error).__name__}); reintento")
            sleep(TURN_POLL_SECONDS)
            continue
        blocking = earlier_active_runs(runs, own)
        if not blocking:
            print(f"Turno Pages: sin ejecuciones anteriores activas tras {clock() - started:.0f} s")
            return
        if clock() - started > TURN_LIMIT_SECONDS:
            raise TimeoutError(f"Ejecuciones anteriores sin terminar: {[run['id'] for run in blocking]}")
        print(f"Turno Pages: esperando a {', '.join(str(run['id']) for run in blocking)}")
        sleep(TURN_POLL_SECONDS)


def parse_slugs(variable):
    """Slugs de una entrada del dispatch: únicos, en minúsculas y sin separadores raros."""
    raw = os.environ.get(variable, "").strip()
    slugs = [slug.strip() for slug in raw.split(",")] if raw else []
    if raw and (len(set(slugs)) != len(slugs)
                or any(not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug) for slug in slugs)):
        raise ValueError(f"{variable} admite hasta {MAX_SLUGS} slugs únicos en minúsculas "
                         "([a-z0-9][a-z0-9-]*) separados por comas")
    return slugs


def selected_blocks(state):
    """Bloques que amplía la petición de esta ejecución (vacío fuera de un incremental)."""
    blocks = set()
    if state.get("stage_slugs"):
        blocks |= set(REQUEST_BLOCKS["stage"])
    if state.get("race_slugs"):
        blocks |= set(REQUEST_BLOCKS["race"])
    if state.get("cx_slugs"):
        blocks |= set(REQUEST_BLOCKS["cx"])
    return blocks


def prepare():
    now = utc_now()
    slugs = {key: parse_slugs(variable) for key, variable in SLUG_INPUTS}
    incremental = any(slugs.values())
    if sum(len(values) for values in slugs.values()) > MAX_SLUGS:
        raise ValueError(f"STAGE_SLUGS, RACE_SLUGS y CX_SLUGS admiten hasta {MAX_SLUGS} slugs en total")
    refresh = os.environ.get("PAGES_REFRESH") == "true"
    if incremental and refresh:
        raise ValueError("El refresco no se combina con slugs (STAGE_SLUGS, RACE_SLUGS, CX_SLUGS)")
    if (incremental or refresh) and os.environ.get("GITHUB_EVENT_NAME") != "workflow_dispatch":
        raise ValueError("La generación incremental y el refresco requieren workflow_dispatch")
    # El refresco reutiliza los bloques como un push: solo cambian los prerender.
    selective = refresh or os.environ.get("GITHUB_EVENT_NAME") == "push"
    force = not incremental and (not selective or os.environ.get("GITHUB_REF") != "refs/heads/main")
    requested = None
    previous = {}
    regenerate = []
    if not force:
        try:
            run_number = int(os.environ.get("GITHUB_RUN_NUMBER") or 0) or None
            requested, previous = latest_requests(
                os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_TOKEN"], run_number)
        except Exception as error:
            # No se registra el request ni sus headers.
            if incremental:
                print(f"Refresco GitHub no comprobable ({type(error).__name__}); se regeneran los bloques de la petición")
                regenerate = sorted(selected_blocks(slugs))
            else:
                print(f"Refresco GitHub no comprobable ({type(error).__name__}); generación completa")
                force = True
        if incremental:
            requested = None
    state = {"force": force, "requested": requested, "block_requested": previous,
             "day": now.strftime("%Y-%m-%d"), **slugs, "regenerate": regenerate, "blocks": {}}
    for block in BLOCKS:
        prefix = cache_prefix(block, now)
        state["blocks"][block] = {"prefix": prefix}
        output(f"{block}_prefix", prefix)
    STATE_PATH.write_text(json.dumps(state), encoding="utf-8")
    output("force", force)
    labels = (("stage_slugs", "jornadas"), ("race_slugs", "competiciones"), ("cx_slugs", "CX"))
    mode = (" · ".join(f"{label} {','.join(slugs[key])}" for key, label in labels if slugs[key]) if incremental
            else "completo" if force else "refresco" if refresh else "selectivo")
    print(f"Plan Pages: {mode}, día UTC {state['day']}, solicitud completa {requested}, "
          f"incrementales anteriores {sorted(previous.items())}")


def file_names(directory):
    """Rutas relativas (posix, ordenadas) de los ficheros de `directory`.

    Recorre el árbol con scandir, sin un Path por entrada, y rechaza enlaces
    simbólicos."""
    if directory.is_symlink():
        raise ValueError("Destino de inventario no permitido")
    names, pending = [], [("", os.fspath(directory))]
    while pending:
        prefix, path = pending.pop()
        with os.scandir(path) as entries:
            for entry in entries:
                if entry.is_symlink():
                    raise ValueError("Un bloque generado contiene un enlace simbólico")
                if entry.is_dir():
                    pending.append((prefix + entry.name + "/", entry.path))
                elif entry.is_file():
                    names.append(prefix + entry.name)
    return sorted(names)


def inventory(directory):
    return {name: [(directory / name).stat().st_size, digest(directory / name)]
            for name in file_names(directory)}


def allowed_file(block, name):
    if name in SOURCE_INDEXES or name.startswith("/") or ".." in Path(name).parts:
        return False
    if block == "sitemap":
        return (name in ("sitemap.xml", "atom.xml", ASSET_CANONICALS)
                or re.fullmatch(r"sitemap-[1-9][0-9]*\.xml", name) is not None)
    if block == "feeds":
        return name.endswith(".ics") and name.startswith(("feed/", "en/feed/"))
    return block in OG_FAMILIES and name.endswith("/index.html") and any(
        name.startswith(directory + "/") for directory in OG_FAMILIES[block])


def complete_files(block, files, day):
    if block == "sitemap":
        parts = sorted((name for name in files if name.startswith("sitemap-") and name.endswith(".xml")),
                       key=lambda name: int(name[8:-4]) if re.fullmatch(r"sitemap-[1-9][0-9]*\.xml", name) else 0)
        return (set(files) == {"sitemap.xml", "atom.xml", ASSET_CANONICALS, *parts}
                and parts == [f"sitemap-{index}.xml" for index in range(1, len(parts) + 1)]
                and bool(parts))
    if block == "feeds":
        year = int(day[:4])
        required = {f"{base}/{year}{key}.ics" for base in ("feed", "en/feed")
                    for key in ("", "-pro", "-wt", "-wwt", "-masc", "-fem")}
        return required.issubset(files)
    if block in ("og-races", "og-stages"):
        return all(sum(name.startswith(directory + "/") for name in files) >= 100
                   for directory in OG_FAMILIES[block])
    if block == "og-cx":
        return all(any(name.startswith(directory + "/") for name in files)
                   for directory in OG_FAMILIES[block])
    if block == "og-results":
        return all(any(name.startswith(directory + "/") for name in files)
                   for directory in OG_FAMILIES[block])
    return all(any(name.startswith(directory + "/") for name in files)
               for directory in ("inscritos", "en/startlist", "perfil", "en/profile"))


def reusable(block, archive, metadata, state):
    try:
        if state["force"] or metadata["prefix"] != state["blocks"][block]["prefix"]:
            return False
        started = datetime.fromisoformat(metadata["started"])
        if started.strftime("%Y-%m-%d") != state["day"] or started > utc_now():
            return False
        if state["requested"] and started < datetime.fromisoformat(state["requested"]):
            return False
        # Un bloque anterior al último incremental no contiene sus páginas si
        # aquel no llegó a guardar su caché (cancelado, fallido o sin guardado).
        # Solo cuenta para los bloques que ese tipo de incremental amplía.
        extended = datetime.fromisoformat(metadata.get("extended") or metadata["started"])
        requested = (state.get("block_requested") or {}).get(block)
        if requested and max(started, extended) < datetime.fromisoformat(requested):
            return False
        if block in state.get("regenerate", ()):
            return False
        files = metadata["files"]
        if not files or not metadata.get("verified") or not all(allowed_file(block, name) for name in files):
            return False
        if not complete_files(block, files, state["day"]):
            return False
        return archive.is_file() and digest(archive) == metadata["archive_sha256"]
    except (KeyError, ValueError, OSError, TypeError, AttributeError):
        return False


def read_state():
    return json.loads(STATE_PATH.read_text(encoding="utf-8"))


def read_manifest(block):
    try:
        return json.loads((CACHE_ROOT / block / "manifest.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def verify_sitemap(payload, files):
    ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
    index = ElementTree.parse(payload / "sitemap.xml").getroot()
    if index.tag != ns + "sitemapindex":
        raise ValueError("Índice de sitemaps inválido")
    parts = sorted((name for name in files if name.startswith("sitemap-") and name.endswith(".xml")),
                   key=lambda name: int(name[8:-4]))
    urls = [node.findtext(ns + "loc") for node in index.findall(ns + "sitemap")]
    if urls != [f"https://calendariociclismo.app/{name}" for name in parts]:
        raise ValueError("Partes del sitemap no coinciden con el índice")
    total = 0
    locations = set()
    alternates = set()
    for name in parts:
        path = payload / name
        if path.stat().st_size > 50_000_000:
            raise ValueError(f"Sitemap demasiado grande: {name}")
        root = ElementTree.parse(path).getroot()
        if root.tag != ns + "urlset" or not 1 <= len(root) <= 50000:
            raise ValueError(f"Sitemap inválido: {name}")
        for entry in root:
            loc = entry.findtext(ns + "loc")
            if not loc or loc in locations:
                raise ValueError(f"URL duplicada o vacía en sitemap: {loc}")
            locations.add(loc)
            alternates.update(link.get("href") for link in entry.findall("{http://www.w3.org/1999/xhtml}link"))
        total += len(root)
    if total < 100:
        raise ValueError("Sitemap incompleto")
    missing = alternates - locations
    if missing:
        raise ValueError(f"Alternativas sin entrada propia en sitemap: {sorted(missing)[:5]}")
    return total


def verify_asset_canonicals(payload):
    """Mapa ruta de PDF → URL canónica absoluta del sitio, no vacío."""
    mapping = json.loads((payload / ASSET_CANONICALS).read_text(encoding="utf-8"))
    if not isinstance(mapping, dict) or len(mapping) < 100:
        raise ValueError("Mapa de canónicos de assets incompleto")
    for path, canonical in mapping.items():
        if (not path.startswith("/") or not path.lower().endswith(".pdf")
                or not isinstance(canonical, str)
                or not canonical.startswith("https://calendariociclismo.app/")):
            raise ValueError(f"Entrada inválida en {ASSET_CANONICALS}: {path}")
    return len(mapping)


class HashedWriter:
    """Escritura secuencial que calcula el SHA-256 de lo escrito."""

    def __init__(self, stream):
        self.stream, self.hash, self.offset = stream, hashlib.sha256(), 0

    def write(self, data):
        self.hash.update(data)
        self.offset += len(data)
        return self.stream.write(data)

    def tell(self):
        return self.offset


def add_member(stream, payload, name):
    """Añade un fichero regular al tar con una sola lectura; devuelve [tamaño, SHA-256].

    Marca de tiempo entera: una fraccionaria añadiría una cabecera pax a cada
    miembro."""
    with open(os.path.join(payload, name), "rb") as handle:
        status = os.fstat(handle.fileno())
        content = handle.read()
    info = tarfile.TarInfo(name)
    info.size, info.mode, info.mtime = len(content), stat.S_IMODE(status.st_mode), int(status.st_mtime)
    stream.addfile(info, io.BytesIO(content))
    return [len(content), hashlib.sha256(content).hexdigest()]


def archive_output(payload, names, archive):
    """Escribe el tar de `names` y devuelve su inventario y el SHA-256 del tar.

    El hash del tar se calcula al escribirlo, sin volver a leerlo."""
    with open(archive, "wb") as raw:
        writer = HashedWriter(raw)
        with tarfile.open(fileobj=writer, mode="w") as stream:
            files = {name: add_member(stream, payload, name) for name in names}
    return files, writer.hash.hexdigest()


def extract_archive(archive, files, destination=None):
    # El archivo solo contiene ficheros regulares del inventario verificado.
    with tarfile.open(archive, "r") as stream:
        members = stream.getmembers()
    if (len(members) != len(files) or
            any(not member.isfile() or member.name not in files or
                member.size != files[member.name][0] for member in members) or
            {member.name for member in members} != set(files)):
        raise ValueError("Archivo de caché ajeno al inventario")
    subprocess.run(["tar", "-xf", str(archive), "-C", str(destination or ROOT / "_site"),
                    "--no-same-owner", "--no-same-permissions"], check=True)


def move_generated_payload(payload):
    """Mueve directorios generados al sitio sin volver a copiar sus bytes."""
    def merge(source, destination):
        if destination.exists():
            if not source.is_dir() or not destination.is_dir():
                raise ValueError(f"Colisión con fuente del sitio: {destination}")
            for child in source.iterdir():
                merge(child, destination / child.name)
            source.rmdir()
        else:
            destination.parent.mkdir(parents=True, exist_ok=True)
            source.replace(destination)

    for child in payload.iterdir():
        merge(child, ROOT / "_site" / child.name)
    payload.rmdir()


def archive_append(payload, names, archive):
    with tarfile.open(archive, "a") as stream:
        for name in names:
            add_member(stream, payload, name)
    return digest(archive)


def ensure_shared_data():
    """Lee el volcado compartido (site_data.py) antes del primer generador completo.

    Solo con `PAGES_DATA` (build-site.yml) y la clave anónima; en local y en las
    pruebas no hace nada. Los generadores lo usan si existe; los incrementales
    no lo crean. Un fallo de lectura no detiene el build: cada generador lee la
    API como antes y no se reintenta en los bloques siguientes."""
    value, key = os.environ.get("PAGES_DATA"), os.environ.get("SUPABASE_ANON_KEY")
    if not value or not key:
        return
    directory = Path(value) if Path(value).is_absolute() else ROOT / value
    # Los generadores se ejecutan en otro directorio: ruta absoluta.
    os.environ["PAGES_DATA"] = str(directory)
    if site_data.available(directory) or (directory / "failed").exists():
        return
    try:
        site_data.fetch(directory, key)
    except Exception as error:
        shutil.rmtree(directory, ignore_errors=True)
        directory.mkdir(parents=True, exist_ok=True)
        (directory / "failed").write_text(type(error).__name__, encoding="utf-8")
        print(f"::warning::Datos compartidos no disponibles ({type(error).__name__}: {error}); "
              "cada generador lee la API")


def generate_all_og(state):
    """Cuando faltan todas las familias, consulta la BD una vez y reparte outputs."""
    staging = CACHE_ROOT / "_og-full"
    if staging.exists():
        shutil.rmtree(staging)
    staging.mkdir(parents=True)
    started = utc_now().isoformat()
    ensure_shared_data()
    subprocess.run([sys.executable, str(ROOT / "tools/site/gen_og_pages.py")],
                   cwd=staging, check=True)
    for block, directories in OG_FAMILIES.items():
        directory = CACHE_ROOT / block
        if directory.exists():
            shutil.rmtree(directory)
        payload = directory / "output"
        payload.mkdir(parents=True)
        for relative in directories:
            source = staging / relative
            if source.exists():
                destination = payload / relative
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(source), str(destination))
        names = file_names(payload)
        if not names or not all(allowed_file(block, name) for name in names) or not complete_files(block, names, state["day"]):
            raise ValueError(f"Familia OG incompleta: {block}")
        files, archive_sha256 = archive_output(payload, names, directory / "output.tar")
        metadata = {"prefix": state["blocks"][block]["prefix"], "started": started,
                    "files": files, "verified": False, "archive_sha256": archive_sha256}
        (directory / "manifest.json").write_text(json.dumps(metadata, sort_keys=True), encoding="utf-8")
        state["blocks"][block]["prefilled"] = True
    unexpected = file_names(staging)
    shutil.rmtree(staging)
    if unexpected:
        raise ValueError(f"Outputs OG sin familia: {list(unexpected)[:5]}")
    STATE_PATH.write_text(json.dumps(state), encoding="utf-8")


def selection_arguments(state, blocks):
    """Argumentos de selección de gen_og_pages.py que corresponden a las familias de `blocks`."""
    families = {block[3:] for block in blocks}
    arguments = []
    if state.get("stage_slugs") and families & {"races", "stages", "results", "extras"}:
        arguments += ["--stage-slugs", ",".join(state["stage_slugs"])]
    if state.get("race_slugs") and "races" in families:
        arguments += ["--race-slugs", ",".join(state["race_slugs"])]
    if state.get("cx_slugs") and "cx" in families:
        arguments += ["--cx-slugs", ",".join(state["cx_slugs"])]
    return arguments


def generate_stage_deltas(state, blocks):
    """Genera las páginas pedidas (jornadas, competiciones, carreras CX) de varias familias en una ejecución.

    El generador valida los slugs antes de escribir nada y limita sus lecturas a
    las carreras pedidas; de CX lee el catálogo de la temporada, que fija las
    insignias de ronda y las páginas de torneo."""
    staging = CACHE_ROOT / "_stage-staging"
    for path in (staging, *(STAGE_DELTA_ROOT / block for block in blocks)):
        if path.is_symlink():
            raise ValueError("Destino incremental no permitido")
        if path.exists():
            shutil.rmtree(path)
    staging.mkdir(parents=True)
    started = time.monotonic()
    try:
        subprocess.run([sys.executable, str(ROOT / "tools/site/gen_og_pages.py"),
                        "--family", ",".join(block[3:] for block in blocks),
                        *selection_arguments(state, blocks)],
                       cwd=staging, check=True)
        for block in blocks:
            delta = STAGE_DELTA_ROOT / block
            delta.mkdir(parents=True)
            for relative in OG_FAMILIES[block]:
                source = staging / relative
                if source.exists():
                    destination = delta / relative
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    shutil.move(str(source), str(destination))
            state["blocks"][block]["stage_delta"] = True
        unexpected = file_names(staging)
        if unexpected:
            raise ValueError(f"Salida incremental sin familia: {unexpected[:5]}")
    finally:
        shutil.rmtree(staging)
    STATE_PATH.write_text(json.dumps(state), encoding="utf-8")
    print(f"  Generación incremental {', '.join(blocks)}: {time.monotonic() - started:.2f} s")


def requested_pages(block, state):
    """Páginas ES que debe contener el bloque tras atender la petición de esta ejecución."""
    if block == "og-stages":
        return [f"jornada/{slug}/index.html" for slug in state.get("stage_slugs") or ()]
    if block == "og-races":
        return [f"competicion/{slug}/index.html" for slug in state.get("race_slugs") or ()]
    if block == "og-cx":
        return [f"ciclocross/{slug}/{page}index.html" for slug in state.get("cx_slugs") or ()
                for page in ("", "inscritos/", "resultados/")]
    return []


def check_requested_pages(block, files, state):
    """Falla, antes de publicar, si falta alguna página pedida (también tras una regeneración completa)."""
    missing = [name for name in requested_pages(block, state) if name not in files]
    if missing:
        raise ValueError(f"Páginas pedidas sin generar en {block} (slug inexistente, "
                         f"sin publicar o fuera de temporada): {missing}")


def extend_og_family(block, archive, metadata, state):
    """Añade las páginas pedidas a una familia verificada sin renderizar las antiguas."""
    directory = CACHE_ROOT / block
    payload = directory / "output"
    delta = STAGE_DELTA_ROOT / block
    # Un slug ya presente (reintento) se regenera y sustituye su página.
    if payload.exists():
        raise ValueError("Destino incremental ocupado")
    if not state["blocks"][block].get("stage_delta") or not delta.is_dir():
        generate_stage_deltas(state, [block])
    try:
        names = file_names(delta)
        # Una jornada de descanso no tiene página de resultados: sin páginas que
        # añadir, el bloque solo registra la petición.
        if not all(allowed_file(block, name) for name in names) or not (names or block == "og-results"):
            raise ValueError(f"Salida incremental vacía o no permitida: {block}")
        check_requested_pages(block, names, state)
        additions = inventory(delta)
        payload.mkdir(parents=True)
        extract_archive(archive, metadata["files"], payload)
        for name in additions:
            destination = payload / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            (delta / name).replace(destination)
    finally:
        shutil.rmtree(delta)
    replaced = set(additions) & set(metadata["files"])
    files = {**metadata["files"], **additions}
    if not complete_files(block, files, state["day"]):
        raise ValueError(f"Familia incremental incompleta: {block}")
    # Sin sustituciones basta con añadir miembros al tar.
    if not additions:
        archive_sha256 = metadata["archive_sha256"]
    elif replaced:
        files, archive_sha256 = archive_output(payload, sorted(files), archive)
    else:
        archive_sha256 = archive_append(payload, sorted(additions), archive)
    # "started" conserva la generación base para las solicitudes completas;
    # "extended" acredita las jornadas añadidas. El SEO previo sigue válido
    # para las páginas no tocadas; verify solo revisa las añadidas.
    updated = {"prefix": state["blocks"][block]["prefix"], "started": metadata["started"],
               "extended": utc_now().isoformat(), "files": files, "verified": False,
               "archive_sha256": archive_sha256,
               "stage_added": sorted(additions), "stage_new": sorted(set(additions) - replaced)}
    if metadata.get("seo"):
        updated["seo"] = metadata["seo"]
    (directory / "manifest.json").write_text(json.dumps(updated, sort_keys=True), encoding="utf-8")
    print(f"  {block}: {len(additions)} páginas nuevas o actualizadas")
    return updated


def extend_generated_block(block, archive, metadata, state):
    """Actualiza sitemap/Atom o feeds cacheados solo con las carreras pedidas.

    El sitemap incorpora jornadas, competiciones y carreras CX; los feeds iCal,
    solo las carreras de las jornadas. El sitemap no se regenera entero: sustituye
    las URL de las carreras pedidas y todas las de CX, que salen de una sola lectura."""
    directory = CACHE_ROOT / block
    payload = directory / "output"
    if payload.exists():
        raise ValueError("Destino incremental ocupado")
    payload.mkdir(parents=True)
    extract_archive(archive, metadata["files"], payload)
    arguments = [] if not state.get("stage_slugs") else ["--stage-slugs", ",".join(state["stage_slugs"])]
    if block == "sitemap":
        if state.get("race_slugs"):
            arguments += ["--race-slugs", ",".join(state["race_slugs"])]
        if state.get("cx_slugs"):
            arguments += ["--cx-slugs", ",".join(state["cx_slugs"])]
    subprocess.run([sys.executable, str(ROOT / "tools/site" / BLOCKS[block][0]), *arguments],
                   cwd=payload, check=True)
    for extra in EXTRA_GENERATORS.get(block, ()):
        subprocess.run([sys.executable, str(ROOT / "tools/site" / extra)], cwd=payload, check=True)
    names = file_names(payload)
    if (not names or not all(allowed_file(block, name) for name in names)
            or not complete_files(block, names, state["day"])):
        raise ValueError(f"Salida incremental vacía o no permitida: {block}")
    files, archive_sha256 = archive_output(payload, names, archive)
    updated = {"prefix": state["blocks"][block]["prefix"], "started": metadata["started"],
               "extended": utc_now().isoformat(), "files": files, "verified": False,
               "archive_sha256": archive_sha256}
    (directory / "manifest.json").write_text(json.dumps(updated, sort_keys=True), encoding="utf-8")
    return updated


def run_block(block):
    started = time.monotonic()
    state = read_state()
    directory = CACHE_ROOT / block
    payload = directory / "output"
    archive = directory / "output.tar"
    manifest = directory / "manifest.json"
    metadata = read_manifest(block)
    reused = reusable(block, archive, metadata, state)
    stage_update = block in selected_blocks(state)
    if stage_update:
        # Los prerender y el sitemap leen del volcado compartido, con reintentos y
        # en paralelo; sin él, cada paso consulta la API por separado (más lento y
        # sin reintentos ante un 5xx). Un fallo de lectura no detiene el build.
        ensure_shared_data()
    if block == "og-races" and not reused and not state["blocks"][block].get("prefilled"):
        missing_all = all(not reusable(other, CACHE_ROOT / other / "output.tar",
                                       read_manifest(other), state)
                          for other in OG_FAMILIES)
        if missing_all:
            generate_all_og(state)
            metadata = json.loads(manifest.read_text(encoding="utf-8"))
    if stage_update and reused and block in OG_FAMILIES:
        if not state["blocks"][block].get("stage_delta"):
            # La primera familia ampliable genera también las siguientes que
            # la petición amplía y cuya caché sigue vigente.
            affected = selected_blocks(state)
            pending = [other for other in SELECTIVE_OG_BLOCKS[SELECTIVE_OG_BLOCKS.index(block):]
                       if other == block or (other in affected and reusable(
                           other, CACHE_ROOT / other / "output.tar", read_manifest(other), state))]
            generate_stage_deltas(state, pending)
        metadata = extend_og_family(block, archive, metadata, state)
    elif stage_update and reused:
        metadata = extend_generated_block(block, archive, metadata, state)
    elif not reused and not state["blocks"][block].get("prefilled"):
        # Ruta interna explícita, nunca el checkout ni fuentes manuales.
        if directory.is_symlink():
            raise ValueError("Destino de bloque no permitido")
        if directory.exists():
            shutil.rmtree(directory)
        payload.mkdir(parents=True)
        generation_started = utc_now().isoformat()
        ensure_shared_data()
        generator = "gen_og_pages.py" if block in OG_FAMILIES else BLOCKS[block][0]
        command = [sys.executable, str(ROOT / "tools/site" / generator)]
        if block in OG_FAMILIES:
            command += ["--family", block[3:]]
        subprocess.run(command, cwd=payload, check=True)
        for extra in EXTRA_GENERATORS.get(block, ()):
            subprocess.run([sys.executable, str(ROOT / "tools/site" / extra)], cwd=payload, check=True)
        names = file_names(payload)
        if (not names or not all(allowed_file(block, name) for name in names)
                or not complete_files(block, names, state["day"])):
            raise ValueError(f"Salida vacía o no permitida: {block}")
        files, archive_sha256 = archive_output(payload, names, archive)
        metadata = {"prefix": state["blocks"][block]["prefix"], "started": generation_started,
                    "files": files, "verified": False, "archive_sha256": archive_sha256}
        manifest.write_text(json.dumps(metadata, sort_keys=True), encoding="utf-8")
    if stage_update:
        # También tras una regeneración completa: un slug inexistente no se publica.
        check_requested_pages(block, metadata["files"], state)
    state["blocks"][block]["regenerated"] = not reused or stage_update
    STATE_PATH.write_text(json.dumps(state), encoding="utf-8")
    # En frío se renombran los directorios ya generados; en caliente se extrae
    # el tar restaurado. El tar guarda el HTML tal como lo escribe el generador:
    # version_assets.py añade la versión de JS/CSS al final de la composición.
    extract_started = time.monotonic()
    if payload.is_dir():
        move_generated_payload(payload)
        operation = "Movido"
    else:
        extract_archive(archive, metadata["files"])
        operation = "Extraído"
    print(f"  {operation} {block}: {time.monotonic() - extract_started:.2f} s")
    status = "ampliado" if stage_update and reused else "reutilizado" if reused else "regenerado"
    print(f"Bloque {block}: {status}, {len(metadata['files'])} ficheros, {time.monotonic() - started:.2f} s")


def validate_catalog_seo(block, metadata, validator):
    """Valida SportsEvent de una familia y registra el resultado en el manifiesto."""
    site = ROOT / "_site"
    previous = metadata.get("seo") or {}
    if "stage_added" in metadata and previous.get("validator") == validator:
        # Ampliación incremental: la base ya se validó con este validador;
        # solo se revisan las páginas añadidas o sustituidas.
        new = set(metadata["stage_new"])
        _, new_events, errors = check_paths(site, [site / name for name in sorted(new)])
        _, _, replaced_errors = check_paths(
            site, [site / name for name in metadata["stage_added"] if name not in new])
        errors += replaced_errors
        html_count, event_count = len(metadata["files"]), previous["events"] + new_events
    else:
        html_count, event_count, errors = check_paths(
            site, [site / name for name in metadata["files"]])
    minimum_events = 100 if block in ("og-races", "og-stages") else 1
    if errors or event_count < minimum_events:
        raise ValueError(f"SEO generado inválido: {errors[:10]}, {event_count} eventos")
    metadata["seo"] = {"validator": validator, "html": html_count, "events": event_count}
    return html_count, event_count


def verify():
    state = read_state()
    validator = digest(ROOT / "tools/site/check_seo_output.py")
    started = time.monotonic()
    for block in BLOCKS:
        directory = CACHE_ROOT / block
        manifest = directory / "manifest.json"
        metadata = json.loads(manifest.read_text(encoding="utf-8"))
        changed = state["blocks"][block]["regenerated"]
        if block in OG_FAMILIES:
            # Conserva el alcance SEO previo: catálogos con SportsEvent.
            # Resultados y auxiliares solo contienen BreadcrumbList.
            if block in ("og-races", "og-stages", "og-cx") and (
                    changed or metadata.get("seo", {}).get("validator") != validator):
                html_count, event_count = validate_catalog_seo(block, metadata, validator)
                changed = True
                print(f"SEO {block}: {html_count} HTML, {event_count} SportsEvent")
            elif block in ("og-results", "og-extras"):
                metadata["seo"] = {"validator": validator, "html": len(metadata["files"]), "events": 0}
            else:
                print(f"SEO {block} reutilizado: {metadata['seo']['html']} HTML")
        elif block == "sitemap":
            verify_sitemap(ROOT / "_site", metadata["files"])
            verify_asset_canonicals(ROOT / "_site")
            ElementTree.parse(ROOT / "_site" / "atom.xml")
        else:
            current = int(state["day"][:4])
            for base in ("feed", "en/feed"):
                for key in ("", "-pro", "-wt", "-wwt", "-masc", "-fem"):
                    if not (ROOT / "_site" / base / f"{current}{key}.ics").is_file():
                        raise ValueError("Falta un feed del año actual")
                # Los años ya terminados se conservan como alias del año en curso
                # (gen_feeds.alias_previous_years); solo se rechaza lo anterior al primer feed.
                for annual in (ROOT / "_site" / base).glob("*.ics"):
                    if int(annual.name.split("-")[0].split(".")[0]) < 2026:
                        raise ValueError("iCal histórico no permitido")
            for name in metadata["files"]:
                content = (ROOT / "_site" / name).read_bytes()
                if not content.startswith(b"BEGIN:VCALENDAR") or not content.endswith(b"END:VCALENDAR"):
                    raise ValueError(f"iCal inválido: {name}")
        metadata["verified"] = True
        metadata.pop("stage_added", None)
        metadata.pop("stage_new", None)
        manifest.write_text(json.dumps(metadata, sort_keys=True), encoding="utf-8")
        output(f"save_{block}", changed)
    # Los índices fuente actuales nunca pertenecen a la caché OG.
    site = ROOT / "_site"
    _, _, errors = check_paths(site, [site / name for name in SOURCE_INDEXES])
    if errors:
        raise ValueError(f"SEO de índices actuales inválido: {errors}")
    print(f"Validación Pages: {time.monotonic() - started:.2f} s")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=("wait", "prepare", "run", "verify"))
    parser.add_argument("block", nargs="?", choices=BLOCKS)
    arguments = parser.parse_args()
    if arguments.command == "wait":
        wait_for_turn()
    elif arguments.command == "prepare":
        prepare()
    elif arguments.command == "verify":
        verify()
    elif not arguments.block:
        parser.error("run requiere un bloque")
    else:
        run_block(arguments.block)


if __name__ == "__main__":
    main()
