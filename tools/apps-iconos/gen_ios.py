# Regenera todos los símbolos cc.* de iOS. ESCALA general y ESCALA_TAB para la barra inferior.
import os,sys
S=os.path.dirname(os.path.abspath(__file__))
RAIZ=os.path.dirname(os.path.dirname(S)); sys.path.insert(0,S); os.chdir(S)
from mapa_ios import MAPA
A=os.path.join(RAIZ, 'ios-app/CalendarioCiclismo/Assets.xcassets')
L=os.environ.get('LUCIDE_ICONS', os.path.join(S, 'node_modules/lucide-static/icons'))
import simbolo
gen=float(os.environ.get('ESCALA','3.8')); tab=float(os.environ.get('ESCALA_TAB','3.69'))
simbolo.SCALE=gen; bad=[]
for sf,luc in MAPA.items():
    try:
        if luc.endswith('+fill'):
            base=luc[:-5]; p=f'svg/{base}-fill.svg'; open(p,'w').write(open(f'{L}/{base}.svg').read().replace('fill="none"','fill="currentColor"'))
            simbolo.write(A,'cc.'+sf,os.path.abspath(p))
        else: simbolo.write(A,'cc.'+sf,luc)
    except Exception as e: bad.append((sf,str(e)[:50]))
simbolo.SCALE=tab
for n in ('today','upcoming','results','videos','transfers','calendar','teams'):
    simbolo.write(A,'cc.tab.'+n,f'{S}/svg/tab-{n}.svg')
print('fallos:',bad)
