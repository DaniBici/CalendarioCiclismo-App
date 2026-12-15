# Genera los cuatro pesos de Cronometro Sans para iOS y Android a partir de
# `fonts/cronometro/ttf/CronometroSans-*.ttf`, incorporando las flechas
# (U+2190–U+2199, U+21C4, U+21C5, U+2713) para que «↗» no salga como emoji.
# En Android se ajustan las métricas verticales a las de Roboto (928 / -244
# sobre 1000 → 1856 / -488 sobre 2000) para mantener la altura de las filas.
import os
import sys
import tempfile
from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.ttLib.scaleUpem import scale_upem
from fontTools.varLib import instancer

W = sys.argv[1]
IOS_OUT = os.path.join(W, 'ios-app/CalendarioCiclismo/Resources/Fonts')
AND_OUT = os.path.join(W, 'android-app/app/src/main/res/font')

FLECHAS = list(range(0x2190, 0x219A)) + [0x21C4, 0x21C5, 0x2713]
WEIGHTS = (
    (400, 'Regular', 'regular'),
    (500, 'Medium', 'medium'),
    (600, 'SemiBold', 'semibold'),
    (700, 'Bold', 'bold'),
)

os.makedirs(IOS_OUT, exist_ok=True)
os.makedirs(AND_OUT, exist_ok=True)

with tempfile.TemporaryDirectory() as tmp:
    for wght, style, slug in WEIGHTS:
        base_path = os.path.join(W, f'fonts/cronometro/ttf/CronometroSans-{style}.ttf')
        base = TTFont(base_path)
        upem = base['head'].unitsPerEm

        # Extraer las flechas al peso correspondiente y escalarlas al mismo UPEM.
        woff_sym = os.path.join(W, 'fonts/web/google-sans-symbols.woff2')
        ttf_fallback = os.path.join(IOS_OUT, f'GoogleSans-{style}.ttf')
        try:
            sym = TTFont(woff_sym)
            inst = instancer.instantiateVariableFont(sym, {'wght': wght})
            inst.flavor = None
        except Exception:
            inst = TTFont(ttf_fallback)
        opts = subset.Options()
        opts.layout_features = ['*']
        opts.notdef_outline = True
        opts.name_IDs = ['*']
        sb = subset.Subsetter(opts)
        sb.populate(unicodes=FLECHAS)
        sb.subset(inst)
        if inst['head'].unitsPerEm != upem:
            scale_upem(inst, upem)

        sym_path = os.path.join(tmp, f'arrows-{style}.ttf')
        inst.save(sym_path)

        merged = Merger().merge([base_path, sym_path])
        ps = f'CronometroSans-{style}'
        for rec in merged['name'].names:
            if rec.nameID == 1:
                rec.string = 'Cronometro Sans'
            elif rec.nameID == 2:
                rec.string = style if style in ('Regular', 'Bold') else 'Regular'
            elif rec.nameID == 4:
                rec.string = f'Cronometro Sans {style}'
            elif rec.nameID == 6:
                rec.string = ps
            elif rec.nameID == 16:
                rec.string = 'Cronometro Sans'
            elif rec.nameID == 17:
                rec.string = style
        merged['name'].setName('Cronometro Sans', 16, 3, 1, 0x409)
        merged['name'].setName(style, 17, 3, 1, 0x409)
        merged['OS/2'].usWeightClass = wght

        ios_path = os.path.join(IOS_OUT, f'{ps}.ttf')
        merged.save(ios_path)

        # Android: métricas verticales de Roboto escaladas al UPEM de la fuente.
        asc = round(928 * upem / 1000)
        desc = round(-244 * upem / 1000)
        merged['hhea'].ascent = asc
        merged['hhea'].descent = desc
        merged['OS/2'].sTypoAscender = asc
        merged['OS/2'].sTypoDescender = desc
        and_path = os.path.join(AND_OUT, f'cronometro_sans_{slug}.ttf')
        merged.save(and_path)

        t_ios = TTFont(ios_path)
        t_and = TTFont(and_path)
        cm = t_ios.getBestCmap()
        print(
            ps,
            f'iOS={os.path.getsize(ios_path)}B ({t_ios["hhea"].ascent}/{t_ios["hhea"].descent})',
            f'Android={os.path.getsize(and_path)}B ({t_and["hhea"].ascent}/{t_and["hhea"].descent})',
            f'cmap={len(cm)}',
            f'arrows={sum(1 for u in FLECHAS if u in cm)}/{len(FLECHAS)}',
        )
