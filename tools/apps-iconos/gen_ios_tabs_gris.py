# Variante gris de los iconos de la barra inferior de iOS para la pestaña sin
# seleccionar: la barra de cristal de iOS 26 no admite color para ese estado,
# así que el icono lleva su gris (el del texto secundario) en claro y oscuro.
import os, sys, json
S=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,S); os.chdir(S)
RAIZ=os.path.dirname(os.path.dirname(S))
import simbolo
A=os.path.join(RAIZ,'ios-app/CalendarioCiclismo/Assets.xcassets')
LADO=float(os.environ.get('LADO','27'))
for n in ('today','upcoming','results','videos','transfers','calendar','teams'):
    paths=simbolo.outline_paths(f'{S}/svg/tab-{n}.svg')
    d=f'{A}/cc.tab.{n}.gris.imageset'; os.makedirs(d, exist_ok=True)
    for modo,color in (('claro','#5f6368'),('oscuro','#a9adb5')):
        g=''.join(f'<path fill="{color}" d="{p}"/>' for p in paths)
        open(f'{d}/{n}-{modo}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{LADO:g}" height="{LADO:g}" viewBox="0 0 24 24">{g}</svg>\n')
    json.dump({"images":[{"filename":f"{n}-claro.svg","idiom":"universal"},{"appearances":[{"appearance":"luminosity","value":"dark"}],"filename":f"{n}-oscuro.svg","idiom":"universal"}],"info":{"author":"xcode","version":1},"properties":{"preserves-vector-representation":True,"template-rendering-intent":"original"}}, open(f'{d}/Contents.json','w'), indent=2)
    print('cc.tab.%s.gris'%n)
