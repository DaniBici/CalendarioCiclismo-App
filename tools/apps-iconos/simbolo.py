# Genera un símbolo propio (plantilla de SF Symbols) a partir de un icono Lucide de trazo.
import sys, os, json, re
from picosvg.svg import SVG
LUCIDE=os.environ.get('LUCIDE_ICONS', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'node_modules/lucide-static/icons'))
SCALE=float(os.environ.get("ESCALA","4.4"))  # 24 unidades de Lucide -> unas 106 de plantilla
TRAZO=os.environ.get('TRAZO','1.6')
CAP=70.459     # altura de mayúscula de la plantilla (letra de 100 pt)
def outline_paths(name):
    src=name if name.endswith('.svg') else f'{LUCIDE}/{name}.svg'
    # Trazo más fino que el 2 de origen: a los tamaños de la app, el 2 se ve grueso.
    texto=open(src).read().replace('stroke-width="2"', f'stroke-width="{TRAZO}"')
    svg=SVG.fromstring(texto).topicosvg()
    return re.findall(r'<path[^>]*\sd="([^"]+)"', svg.tostring())
def scale_path(d, k, dx, dy):
    out=[]; cmd=None; idx=0
    for tok in re.findall(r'[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?', d):
        if tok.isalpha():
            assert tok in 'MLQCZA', f'orden no prevista {tok}'
            cmd=tok; idx=0; out.append(tok)
            continue
        v=float(tok)
        if cmd=='A':
            i=idx%7
            if i in (0,1): v=v*k
            elif i==5: v=v*k+dx
            elif i==6: v=v*k+dy
        else:
            v=v*k + (dx if idx%2==0 else dy)
        idx+=1
        out.append(f'{v:.3f}'.rstrip('0').rstrip('.') if '.' in f'{v:.3f}' else f'{v:.0f}')
    return ' '.join(out)

def template(name):
    paths=outline_paths(name)
    size=24*SCALE; by=696.0
    top=-(CAP/2)-size/2           # centrado en la media altura de mayúscula
    # La plantilla solo admite traslación en el grupo: la escala va en las coordenadas.
    g=''.join(f'<path d="{scale_path(d, SCALE, 0, top)}"/>' for d in paths)
    pad=4.0
    # Tres pesos de referencia con el mismo dibujo: el sistema interpola entre
    # ellos y así resuelve cualquier peso y escala que pida una barra o un botón.
    pesos=(('Ultralight',515.0),('Regular',1391.0),('Black',2267.0))
    guias=''.join(f'''
  <line id="left-margin-{w}-S" style="fill:none;stroke:#00AEEF;stroke-width:0.5;opacity:1.0;" x1="{bx-pad}" x2="{bx-pad}" y1="{by-110}" y2="{by+30}"/>
  <line id="right-margin-{w}-S" style="fill:none;stroke:#00AEEF;stroke-width:0.5;opacity:1.0;" x1="{bx+size+pad}" x2="{bx+size+pad}" y1="{by-110}" y2="{by+30}"/>''' for w,bx in pesos)
    grupos=''.join(f'''
  <g id="{w}-S" transform="matrix(1 0 0 1 {bx} {by})">
   {g}
  </g>''' for w,bx in pesos)
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="3300" height="2200">
 <g id="Notes">
  <rect height="2200" id="artboard" style="fill:white;opacity:1" width="3300" x="0" y="0"/>
  <text id="template-version" style="stroke:none;fill:black;font-family:sans-serif;font-size:13;text-anchor:end;" transform="matrix(1 0 0 1 3036 1933)">Template v.3.0</text>
  <text id="descriptive-name" style="stroke:none;fill:black;font-family:sans-serif;font-size:13;text-anchor:end;" transform="matrix(1 0 0 1 3036 1917)">Generated from {os.path.basename(name)}</text>
 </g>
 <g id="Guides">
  <line id="Baseline-S" style="fill:none;stroke:#27AAE1;opacity:1;stroke-width:0.5;" x1="263" x2="3036" y1="696" y2="696"/>
  <line id="Capline-S" style="fill:none;stroke:#27AAE1;opacity:1;stroke-width:0.5;" x1="263" x2="3036" y1="{696-CAP}" y2="{696-CAP}"/>
  <line id="Baseline-M" style="fill:none;stroke:#27AAE1;opacity:1;stroke-width:0.5;" x1="263" x2="3036" y1="1126" y2="1126"/>
  <line id="Capline-M" style="fill:none;stroke:#27AAE1;opacity:1;stroke-width:0.5;" x1="263" x2="3036" y1="{1126-CAP}" y2="{1126-CAP}"/>
  <line id="Baseline-L" style="fill:none;stroke:#27AAE1;opacity:1;stroke-width:0.5;" x1="263" x2="3036" y1="1556" y2="1556"/>
  <line id="Capline-L" style="fill:none;stroke:#27AAE1;opacity:1;stroke-width:0.5;" x1="263" x2="3036" y1="{1556-CAP}" y2="{1556-CAP}"/>{guias}
 </g>
 <g id="Symbols">{grupos}
 </g>
</svg>
'''

def write(assets, symbol, lucide):
    d=f'{assets}/{symbol}.symbolset'; os.makedirs(d, exist_ok=True)
    open(f'{d}/{symbol}.svg','w').write(template(lucide))
    json.dump({"info":{"author":"xcode","version":1},"symbols":[{"filename":f"{symbol}.svg","idiom":"universal"}]}, open(f'{d}/Contents.json','w'), indent=2)
if __name__=='__main__':
    assets=sys.argv[1]
    for pair in sys.argv[2:]:
        sym,luc=pair.split('=')
        write(assets, sym, luc); print(sym,'<-',luc)
