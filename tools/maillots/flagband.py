"""Bandera (PNG plano rasterizado del SVG de flag-icons) calcada dentro de un
rectángulo del maillot. Uso: flagband.py bandera.png x0 y0 x1 y1 salida.json
[--colors N] [--eps E]. El rectángulo va en unidades de la silueta; la bandera
se estira para llenarlo (las bandas de pecho son banderas estiradas)."""
import cv2, json, sys, numpy as np
args = sys.argv[1:]
img = cv2.imread(args[0]); x0, y0, x1, y1 = map(float, args[1:5]); out = args[5]
ncol = int(args[args.index('--colors') + 1]) if '--colors' in args else 8
eps = float(args[args.index('--eps') + 1]) if '--eps' in args else 1.5
if '--stretch' in args:  # alarga el extremo opuesto al asta repitiendo su última columna
    k = float(args[args.index('--stretch') + 1]); w0 = img.shape[1]
    img = np.concatenate([img, np.repeat(img[:, -2:-1], int(w0 * (k - 1)), axis=1)], axis=1)
h, w = img.shape[:2]
px = img.reshape(-1, 3)
cols, counts = np.unique(px // 4 * 4, axis=0, return_counts=True)
order = np.argsort(-counts)
pal = [cols[i].astype(np.float32) + 2 for i in order[:ncol] if counts[i] > 0.002 * len(px)]
lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
palab = [cv2.cvtColor(np.uint8([[p]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32) for p in pal]
label = np.stack([np.linalg.norm(lab - c, axis=2) for c in palab], axis=2).argmin(axis=2)
M = cv2.getAffineTransform(np.float32([[0, 0], [w, 0], [0, h]]), np.float32([[x0, y0], [x1, y0], [x0, y1]]))
layers = []
areas = [(label == i).sum() for i in range(len(pal))]
for i in np.argsort(-np.array(areas)):
    m = (label == i).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    cs, _ = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    polys = []
    for c in cs:
        if abs(cv2.contourArea(c)) < 0.0004 * w * h: continue
        a = cv2.approxPolyDP(c, eps, True).reshape(-1, 1, 2).astype(np.float32)
        if len(a) < 3: continue
        uv = cv2.transform(a, M).reshape(-1, 2)
        polys.append([round(float(v), 3) for p in uv for v in p])
    if polys:
        core = cv2.erode((label == i).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
        b, g, r = np.round(img[core].mean(0) if core.any() else pal[i] - 2).astype(int)
        layers.append({"fill": '#%02X%02X%02X' % (r, g, b), "polys": polys})
json.dump({"layers": layers}, open(out, "w"))
print([(l["fill"], len(l["polys"])) for l in layers])
