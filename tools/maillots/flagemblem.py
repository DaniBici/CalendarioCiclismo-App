"""Escudo de una bandera de franjas horizontales: píxeles que difieren del
color de su franja, agrupados por color y llevados al maillot con escala
uniforme. Uso: flagemblem.py bandera.png "y0:y1,..." cx cy alto salida.json
(las franjas en filas del PNG; cx, cy, centro del escudo en el maillot; alto, su
altura en unidades)."""
import cv2, json, sys, numpy as np
img = cv2.imread(sys.argv[1]); h, w = img.shape[:2]
spans = [tuple(map(int, s.split(':'))) for s in sys.argv[2].split(',')]
cx, cy, height = map(float, sys.argv[3:6])
lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
fg = np.zeros((h, w), bool)
for a, b in spans:
    band = lab[a:b]; ref = np.median(band.reshape(-1, 3), axis=0)
    fg[a:b] = np.linalg.norm(band - ref, axis=2) > 18
fg = cv2.morphologyEx(fg.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
ys, xs = np.nonzero(fg); bx0, bx1, by0, by1 = xs.min(), xs.max(), ys.min(), ys.max()
s = height / (by1 - by0)
M = np.float32([[s, 0, cx - s * (bx0 + bx1) / 2], [0, s, cy - s * (by0 + by1) / 2]])
px = img[fg].astype(np.float32)
K = int(sys.argv[7]) if len(sys.argv) > 7 else 8
_, labels, centers = cv2.kmeans(px, K, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5), 3, cv2.KMEANS_PP_CENTERS)
full = np.full((h, w), -1, np.int32); full[fg] = labels.ravel()
layers = []
for k in np.argsort([-(labels == i).sum() for i in range(K)]):
    m = (full == k).astype(np.uint8) * 255
    cs, _ = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    polys = []
    for c in cs:
        if abs(cv2.contourArea(c)) < float(__import__("os").environ.get("MINA", "30")): continue
        a = cv2.approxPolyDP(c, float(__import__("os").environ.get("EPS", "1.6")), True).reshape(-1, 1, 2).astype(np.float32)
        if len(a) < 3: continue
        uv = cv2.transform(a, M).reshape(-1, 2)
        polys.append([round(float(v), 3) for p in uv for v in p])
    if polys:
        b, g, r = centers[k].astype(int)
        layers.append({"fill": '#%02X%02X%02X' % (r, g, b), "polys": polys})
json.dump({"layers": layers}, open(sys.argv[6], "w"))
print('escudo', bx0, by0, bx1, by1, [(l['fill'], len(l['polys'])) for l in layers])
