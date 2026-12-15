"""Escudo rasterizado sobre magenta llevado al maillot a escala uniforme.
Uso: emblem_place.py escudo.png cx cy alto k salida.json [eps] [minArea]"""
import cv2, json, sys, numpy as np
img = cv2.imread(sys.argv[1]); cx, cy, eh = map(float, sys.argv[2:5]); K = int(sys.argv[5]); out = sys.argv[6]
eps = float(sys.argv[7]) if len(sys.argv) > 7 else 2.0; mina = float(sys.argv[8]) if len(sys.argv) > 8 else 60
d = np.linalg.norm(img.astype(np.float32) - np.float32([255, 0, 255]), axis=2)
fg = d > 120
ys, xs = np.nonzero(fg); bx0, bx1, by0, by1 = xs.min(), xs.max(), ys.min(), ys.max()
s = eh / (by1 - by0)
M = np.float32([[s, 0, cx - s * (bx0 + bx1) / 2], [0, s, cy - s * (by0 + by1) / 2]])
_, lb, ct = cv2.kmeans(img[fg].astype(np.float32), K, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5), 3, cv2.KMEANS_PP_CENTERS)
full = np.full(fg.shape, -1, np.int32); full[fg] = lb.ravel()
layers = []
for k in np.argsort([-(lb == i).sum() for i in range(K)]):
    m = (full == k).astype(np.uint8) * 255
    cs, _ = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    polys = []
    for c in cs:
        if abs(cv2.contourArea(c)) < mina: continue
        a = cv2.approxPolyDP(c, eps, True).reshape(-1, 1, 2).astype(np.float32)
        if len(a) >= 3: polys.append([round(float(v), 3) for p in cv2.transform(a, M).reshape(-1, 2) for v in p])
    if polys:
        b, g, r = ct[k].astype(int); layers.append({"fill": '#%02X%02X%02X' % (r, g, b), "polys": polys})
json.dump({"layers": layers}, open(out, "w"))
print('escudo', [(l['fill'], len(l['polys'])) for l in layers])
