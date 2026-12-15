"""Simplifica las capas trazadas de los diseños para el tamaño de icono.
Uso: simplify_specs.py entrada_dir salida_dir eps minArea
Douglas-Peucker con tolerancia `eps` (unidades de la silueta), redondeo a 2
decimales y fuera los polígonos de área menor que `minArea`."""
import cv2, json, os, sys, numpy as np
src, dst, eps, mina = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
os.makedirs(dst, exist_ok=True)
for f in sorted(os.listdir(src)):
    if not f.endswith('.json'): continue
    spec = json.load(open(os.path.join(src, f)))
    for layer in spec.get('layers', []):
        out = []
        for p in layer['polys']:
            a = np.float32(p).reshape(-1, 1, 2)
            if abs(cv2.contourArea(a)) < mina: continue
            b = cv2.approxPolyDP(a, eps, True).reshape(-1, 2)
            if len(b) < 3: continue
            pts = [round(float(v), 2) for q in b for v in q]
            out.append(pts)
        layer['polys'] = out
    spec['layers'] = [l for l in spec.get('layers', []) if l['polys']]
    json.dump(spec, open(os.path.join(dst, f), 'w'), separators=(',', ':'))
