#!/usr/bin/env python3
"""Genera Cronometro Sans a partir de Google Sans Flex (SIL OFL 1.1).

Uso, desde la raíz del repositorio:
    python fonts/cronometro/construir.py <GoogleSansFlex[ROND,opsz,slnt,wdth,wght].ttf>

Escribe la fuente variable y los cuatro pesos estáticos en fonts/cronometro/ttf/,
los subconjuntos variables de la web en fonts/web/ y los TTF de los PDF en
fonts/pdf/.

Requiere Python 3.10 o posterior con fonttools y brotli.
Origen de la base y decisiones de diseño: README.md de esta carpeta.
"""
import hashlib
import os
import sys
import tempfile
from array import array

from fontTools import subset
from fontTools.merge import Merger
from fontTools.otlLib.builder import buildStatTable
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import ttProgram
from fontTools.ttLib.tables._f_v_a_r import NamedInstance
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.ttLib.scaleUpem import scale_upem
from fontTools.varLib.instancer import instantiateVariableFont

BASE_SHA256 = 'a9ac770798857d5e8ac593ced42b22e40a7c08cec98319f92b0eccc2783a77ba'
FAMILIA = 'Cronometro Sans'
PS = 'CronometroSans'
VERSION = '1.000'

# Ejes fijos de la base.
OPSZ, WDTH, ROND = 24, 94, 62
# Peso propio -> (wght de la base con el mismo grosor de asta que Google Sans, nombre de estilo).
PESOS = {
    400: (405, 'Regular'),
    500: (500, 'Medium'),
    600: (549, 'SemiBold'),
    700: (597, 'Bold'),
}
BASE_MIN, BASE_MAX = PESOS[400][0], PESOS[700][0]
ESCALA_Y = 0.975      # altura de las letras; anchos e interlineado no cambian
ESPACIO = 0.18        # ancho del espacio, en fracción del cuerpo
RADIO = round(ROND * 1.2)   # radio de esquina equivalente al del eje ROND, en unidades de la base

# Pares de interletraje de la G que se anulan: la segunda letra queda junto al
# espolón, que ocupa el hueco donde antes entraba la curva.
G_SIN_AJUSTE = {
    'A', 'AE', 'J', 'X', 'Z', 'j', 's', 'x', 'comma', 'period', 'underscore',
    'slash', 'questiondown', 'uni1EA0', 'uni1EAE', 'uni1E63',
    'uni2080', 'uni2081', 'uni2082', 'uni2083', 'uni2084', 'uni2085',
    'uni2086', 'uni2088', 'uni2089',
}

# Rangos Unicode de los subconjuntos web: los mismos que css/fonts.css.
RANGOS = {
    'latin': 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    'latin-ext': 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
    'vietnamese': 'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB',
}

# El eje de peso de la fuente variable queda con un único maestro: 0 es el peso
# 400 y 1 el 700.
MAESTRO = {'wght': (0.0, 1.0, 1.0)}


def abrir(ruta):
    """Abre una fuente con las tablas de extensión aplanadas.

    El instanciador de fontTools falla con las tablas de extensión de esta
    familia; por el mismo motivo no se usa deepcopy, que las regenera.
    """
    # Sin sello de fecha nuevo: dos construcciones seguidas dan los mismos ficheros.
    f = TTFont(ruta, recalcTimestamp=False)
    for tag in ('GPOS', 'GSUB'):
        for lk in f[tag].table.LookupList.Lookup:
            if lk.SubTable and type(lk.SubTable[0]).__name__.startswith('Extension'):
                subs = [st.ExtSubTable for st in lk.SubTable]
                lk.LookupType = subs[0].LookupType
                lk.SubTable = subs
    return f


def maestros(f, nombre):
    """Puntos del glifo en los dos extremos de peso, sin los puntos fantasma."""
    g = f['glyf'][nombre]
    p0 = [tuple(p) for p in g.coordinates]
    d = f['gvar'].variations[nombre][0].coordinates
    p1 = [(x + (d[i][0] if d[i] else 0), y + (d[i][1] if d[i] else 0)) for i, (x, y) in enumerate(p0)]
    return p0, p1


def _mezcla(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def _corte_en_x(p0, p1, p2, x):
    """Parámetro de la curva cuadrática en el que cruza la vertical x."""
    a = p0[0] - 2 * p1[0] + p2[0]
    b = 2 * (p1[0] - p0[0])
    c = p0[0] - x
    if abs(a) < 1e-9:
        return -c / b
    r = (b * b - 4 * a * c) ** 0.5
    for t in ((-b - r) / (2 * a), (-b + r) / (2 * a)):
        if -1e-6 <= t <= 1 + 1e-6:
            return min(max(t, 0.0), 1.0)
    raise ValueError('la curva no cruza la vertical')


def _g_con_asta(pts, asta):
    """Sustituye la curva inferior derecha de la G por un asta hasta la línea de base.

    Los puntos 0 a 43 son los de la base: el 43 cierra la esquina derecha del
    travesaño y los 46 a 48, con el 0, trazan la curva que baja hasta la base.
    La cola nueva tiene siempre diez puntos, para que los pesos interpolen.
    Devuelve los puntos y las marcas «en curva» de la cola.
    """
    x_der = pts[43][0]
    x_izq = x_der - asta
    a, c1, c2, fin = pts[46], pts[47], pts[48], pts[0]
    medio = _mezcla(c1, c2, 0.5)
    if x_izq >= medio[0]:
        t = _corte_en_x(a, c1, medio, x_izq)
        corte = (x_izq, _mezcla(_mezcla(a, c1, t), _mezcla(c1, medio, t), t)[1])
        ca, m, cb = _mezcla(c1, medio, t), medio, c2
    else:
        t = _corte_en_x(medio, c2, fin, x_izq)
        corte = (x_izq, _mezcla(_mezcla(medio, c2, t), _mezcla(c2, fin, t), t)[1])
        c = _mezcla(c2, fin, t)
        ca, cb = _mezcla(corte, c, 0.5), _mezcla(c, fin, 0.5)
        m = _mezcla(ca, cb, 0.5)
    r = RADIO
    cola = [
        ((x_der, r), 1), ((x_der, 0), 0), ((x_der - r, 0), 1),
        ((x_izq + r, 0), 1), ((x_izq, 0), 0), ((x_izq, r), 1),
        (corte, 1), (ca, 0), (m, 1), (cb, 0),
    ]
    puntos = [(round(x), round(y)) for x, y in pts[:44]] + [(round(p[0]), round(p[1])) for p, _ in cola]
    return puntos, [marca for _, marca in cola]


def g_de_espolon(f):
    glyf, gvar = f['glyf'], f['gvar']
    vieja = glyf['G']
    if vieja.numberOfContours != 1 or len(vieja.coordinates) != 49:
        sys.exit('La G de la base no tiene la estructura esperada')
    p0, p1 = maestros(f, 'G')
    l0, l1 = maestros(f, 'l')
    asta0 = max(x for x, _ in l0) - min(x for x, _ in l0)
    asta1 = max(x for x, _ in l1) - min(x for x, _ in l1)
    n0, cola = _g_con_asta(p0, asta0)
    n1, _ = _g_con_asta(p1, asta1)
    fantasmas = list(gvar.variations['G'][0].coordinates[-4:])
    nueva = Glyph()
    nueva.numberOfContours = 1
    nueva.endPtsOfContours = [len(n0) - 1]
    nueva.coordinates = GlyphCoordinates(n0)
    nueva.flags = array('B', [marca & 1 for marca in vieja.flags[:44]] + cola)
    nueva.program = ttProgram.Program()
    nueva.program.fromBytecode(b'')
    glyf['G'] = nueva
    nueva.recalcBounds(glyf)
    f['hmtx']['G'] = (f['hmtx']['G'][0], nueva.xMin)
    deltas = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(n0, n1)]
    gvar.variations['G'] = [TupleVariation(dict(MAESTRO), deltas + fantasmas)]


def interletraje_g(f):
    for lk in f['GPOS'].table.LookupList.Lookup:
        for st in lk.SubTable:
            st = getattr(st, 'ExtSubTable', st)
            if type(st).__name__ != 'PairPos' or st.Format != 2 or 'G' not in st.Coverage.glyphs:
                continue
            c1 = st.ClassDef1.classDefs.get('G', 0)
            clases2 = {st.ClassDef2.classDefs[n] for n in G_SIN_AJUSTE if n in st.ClassDef2.classDefs}
            for c2 in clases2:
                v = st.Class1Record[c1].Class2Record[c2].Value1
                if v is not None and v.XAdvance < 0:
                    v.XAdvance = 0
                    if getattr(v, 'XAdvDevice', None) is not None:
                        v.XAdvDevice = None


def escalar_altura(f, k):
    glyf = f['glyf']
    for n in glyf.keys():
        g = glyf[n]
        if g.isComposite():
            for c in g.components:
                c.y = round(c.y * k)
        elif g.numberOfContours > 0:
            g.coordinates.scale((1, k))
            g.coordinates.toInt()
    gvar = f['gvar']
    for n in glyf.keys():
        # El subconjuntado exige una entrada por glifo, aunque no varíe.
        variaciones = gvar.variations[n] if n in gvar.variations else []
        for tv in variaciones:
            tv.coordinates = [None if d is None else (d[0], round(d[1] * k)) for d in tv.coordinates]
        gvar.variations[n] = variaciones
    for n in glyf.keys():
        glyf[n].recalcBounds(glyf)
    o = f['OS/2']
    o.sxHeight = round(o.sxHeight * k)
    o.sCapHeight = round(o.sCapHeight * k)

    def ancla(a):
        if a is not None:
            a.YCoordinate = round(a.YCoordinate * k)

    # Solo el valor por defecto de las anclas: su variación con el peso es de
    # pocas unidades y el error de no escalarla no se aprecia.
    for lk in f['GPOS'].table.LookupList.Lookup:
        for st in lk.SubTable:
            st = getattr(st, 'ExtSubTable', st)
            nombre = type(st).__name__
            if nombre == 'MarkBasePos':
                for r in st.MarkArray.MarkRecord:
                    ancla(r.MarkAnchor)
                for r in st.BaseArray.BaseRecord:
                    for a in r.BaseAnchor:
                        ancla(a)
            elif nombre == 'MarkMarkPos':
                for r in st.Mark1Array.MarkRecord:
                    ancla(r.MarkAnchor)
                for r in st.Mark2Array.Mark2Record:
                    for a in r.Mark2Anchor:
                        ancla(a)


def fijar_espacio(f):
    """Espacio de ancho fijo en todos los pesos.

    Sin HVAR ni MVAR, los anchos salen de los puntos fantasma de gvar, y el
    espacio deja de variar con el peso.
    """
    upm = f['head'].unitsPerEm
    cmap = f.getBestCmap()
    for cp in (0x20, 0xA0):
        n = cmap[cp]
        f['hmtx'][n] = (round(ESPACIO * upm), 0)
        f['gvar'].variations[n] = []
    for tabla in ('HVAR', 'MVAR'):
        if tabla in f:
            del f[tabla]


def eje_de_peso(f):
    """Reescala el eje a 400-700 y hace corresponder cada peso propio con el de la base."""
    eje = f['fvar'].axes[0]
    eje.minValue, eje.defaultValue, eje.maxValue = 400, 400, 700
    avar = newTable('avar')
    avar.segments = {'wght': {-1.0: -1.0, 0.0: 0.0, 1.0: 1.0}}
    for peso, (base, _) in PESOS.items():
        avar.segments['wght'][(peso - 400) / 300] = (base - BASE_MIN) / (BASE_MAX - BASE_MIN)
    f['avar'] = avar


def funciones_sin_logos(f):
    """Funciones de maquetación que se conservan: todas menos calt y aalt.

    calt sustituye secuencias de texto por los logos de Google y aalt los
    ofrece como alternativas. Sin ellas y sin la zona de uso privado, el
    subconjuntado elimina los glifos de los logos (G.logo, Google.logo y el
    resto).
    """
    tags = set()
    for tabla in ('GSUB', 'GPOS'):
        tags |= {fr.FeatureTag for fr in f[tabla].table.FeatureList.FeatureRecord}
    return sorted(tags - {'calt', 'aalt'})


def _nombres_en_uso(f):
    """Identificadores de nombre que citan las funciones de GSUB (conjuntos estilísticos)."""
    ids = set()
    for fr in f['GSUB'].table.FeatureList.FeatureRecord:
        p = getattr(fr.Feature, 'FeatureParams', None)
        if p is not None and hasattr(p, 'UINameID'):
            ids.add(p.UINameID)
    return ids


def nombrar(f, peso, estilo, variable=False):
    name = f['name']
    ribbi = estilo in ('Regular', 'Bold')
    ps = f'{PS}-{estilo}'
    valores = {
        0: 'Copyright 2015 Google LLC. All Rights Reserved. '
           'Copyright 2026 The Cronometro Sans Project Authors (https://calendariociclismo.app)',
        1: FAMILIA if ribbi else f'{FAMILIA} {estilo}',
        2: estilo if ribbi else 'Regular',
        3: f'{VERSION};{ps}',
        4: f'{FAMILIA} {estilo}' if estilo != 'Regular' else FAMILIA,
        5: f'Version {VERSION}',
        6: ps,
        10: 'Cronometro Sans is a Modified Version of Google Sans Flex made for Calendario Ciclismo. '
            'It is not affiliated with or endorsed by Google LLC.',
        13: 'This Font Software is licensed under the SIL Open Font License, Version 1.1. '
            'This license is available with a FAQ at: https://openfontlicense.org',
        14: 'https://openfontlicense.org',
    }
    if not ribbi:
        valores[16] = FAMILIA
        valores[17] = estilo
    if variable:
        valores[25] = PS
    usados = _nombres_en_uso(f)
    name.names = [n for n in name.names if n.nameID in usados]
    for nid, texto in valores.items():
        name.setName(texto, nid, 3, 1, 0x409)
    o = f['OS/2']
    o.usWeightClass = peso
    o.achVendID = 'NONE'
    o.fsSelection = (o.fsSelection & ~0b1100001) | (0b100000 if estilo == 'Bold' else 0b1000000)
    f['head'].macStyle = 1 if estilo == 'Bold' else 0


def estilos_variables(f):
    """Instancias con nombre y tabla STAT de la fuente variable."""
    name = f['name']
    fvar = f['fvar']
    fvar.instances = []
    valores = []
    for peso, (_, estilo) in PESOS.items():
        inst = NamedInstance()
        inst.subfamilyNameID = name.addName(estilo, platforms=((3, 1, 0x409),))
        inst.coordinates = {'wght': peso}
        fvar.instances.append(inst)
        valor = {'value': peso, 'name': estilo}
        if peso == 400:
            valor.update(flags=0x2, linkedValue=700)
        valores.append(valor)
    fvar.axes[0].axisNameID = name.addName('Weight', platforms=((3, 1, 0x409),))
    buildStatTable(f, [{'tag': 'wght', 'name': 'Weight', 'values': valores}])


def subconjunto(f, unicodes, **kw):
    opts = subset.Options()
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.name_languages = ['*']
    opts.notdef_outline = True
    opts.glyph_names = True
    opts.hinting = True
    for k, v in kw.items():
        setattr(opts, k, v)
    s = subset.Subsetter(opts)
    s.populate(unicodes=unicodes)
    s.subset(f)


def construir_variable(ruta_base):
    f = abrir(ruta_base)
    instantiateVariableFont(
        f, {'opsz': OPSZ, 'wdth': WDTH, 'ROND': ROND, 'slnt': 0, 'wght': (BASE_MIN, BASE_MIN, BASE_MAX)},
        inplace=True)
    g_de_espolon(f)
    interletraje_g(f)
    escalar_altura(f, ESCALA_Y)
    fijar_espacio(f)
    eje_de_peso(f)
    nombrar(f, 400, 'Regular', variable=True)
    estilos_variables(f)
    # La zona de uso privado (U+E000-E006) contiene los logos de Google.
    propios = [cp for cp in f.getBestCmap() if not 0xE000 <= cp <= 0xF8FF]
    subconjunto(f, propios, layout_features=funciones_sin_logos(f))
    return f


def construir_pdf(aqui, estilo):
    """TTF para jsPDF: el peso estático sin tablas de maquetación, que jsPDF no
    usa, más los caracteres que Cronometro Sans no cubre, tomados de Google Sans
    (resto/), para que un nombre poco frecuente no salga con huecos."""
    descartar = ('GSUB', 'GPOS', 'GDEF', 'BASE', 'gasp', 'prep')
    with tempfile.TemporaryDirectory() as tmp:
        propia = TTFont(os.path.join(aqui, 'ttf', f'{PS}-{estilo}.ttf'), recalcTimestamp=False)
        subconjunto(propia, list(propia.getBestCmap()), layout_features=[], glyph_names=False, hinting=False,
                    drop_tables=list(descartar))
        ruta_propia = os.path.join(tmp, 'propia.ttf')
        propia.save(ruta_propia)
        resto = TTFont(os.path.join(aqui, 'resto', f'GoogleSans-{estilo}-resto.ttf'), recalcTimestamp=False)
        for tabla in descartar:
            if tabla in resto:
                del resto[tabla]
        scale_upem(resto, propia['head'].unitsPerEm)
        ruta_resto = os.path.join(tmp, 'resto.ttf')
        resto.save(ruta_resto)
        f = Merger().merge([ruta_propia, ruta_resto])
    nombres = propia['name']
    f['name'] = nombres
    nombres.setName(
        nombres.getDebugName(0) + '. Portions Copyright 2025 The Google Sans Project Authors '
        '(github.com/googlefonts/googlesans)', 0, 3, 1, 0x409)
    return f


def rango(texto):
    out = []
    for parte in texto.replace('U+', '').split(','):
        a, _, b = parte.strip().partition('-')
        out.extend(range(int(a, 16), int(b or a, 16) + 1))
    return out


def main():
    ruta_base = sys.argv[1]
    aqui = os.path.dirname(os.path.abspath(__file__))
    carpeta_ttf = os.path.join(aqui, 'ttf')
    carpeta_web = os.path.join(aqui, '..', 'web')
    with open(ruta_base, 'rb') as fh:
        suma = hashlib.sha256(fh.read()).hexdigest()
    if suma != BASE_SHA256:
        sys.exit(f'La base no es la esperada: sha256 {suma}')
    os.makedirs(carpeta_ttf, exist_ok=True)

    variable = os.path.join(carpeta_ttf, f'{PS}[wght].ttf')
    f = construir_variable(ruta_base)
    f.save(variable)
    print(f'Variable: {len(f.getGlyphOrder())} glifos')

    for nombre, texto in RANGOS.items():
        w = TTFont(variable, recalcTimestamp=False)
        subconjunto(w, [cp for cp in rango(texto) if cp in w.getBestCmap()])
        w.flavor = 'woff2'
        w.save(os.path.join(carpeta_web, f'cronometro-sans-{nombre}.woff2'))

    # Los pesos estáticos salen de la variable: mismo dibujo que en la web.
    for peso, (_, estilo) in PESOS.items():
        e = abrir(variable)
        instantiateVariableFont(e, {'wght': peso}, inplace=True)
        if 'STAT' in e:
            del e['STAT']
        nombrar(e, peso, estilo)
        e.save(os.path.join(carpeta_ttf, f'{PS}-{estilo}.ttf'))
        print(f'{estilo}: {len(e.getGlyphOrder())} glifos')

    carpeta_pdf = os.path.join(aqui, '..', 'pdf')
    for estilo in ('Regular', 'Medium', 'Bold'):
        f = construir_pdf(aqui, estilo)
        f.save(os.path.join(carpeta_pdf, f'{PS}-{estilo}.ttf'))
        print(f'PDF {estilo}: {len(f.getGlyphOrder())} glifos')


if __name__ == '__main__':
    main()
