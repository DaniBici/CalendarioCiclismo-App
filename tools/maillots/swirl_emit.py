"""Coloca la espiral ajustada en unidades del maillot, colorea cada arco con la
foto (blanco, claro o celeste) y la recorta por las capas de la franja.
Uso: swirl_emit.py foto icono band.json salida.json s giro cx cy"""
import cv2, sys, json, numpy as np
im = cv2.medianBlur(cv2.imread(sys.argv[1]), 3); icon = cv2.imread(sys.argv[2], cv2.IMREAD_UNCHANGED)[:, :160]
band = json.load(open(sys.argv[3])); s, th, cx, cy = map(float, sys.argv[5:9])
h0, w0 = icon.shape[:2]
M = cv2.getRotationMatrix2D((w0 / 2, h0 / 2), th, s); M[0, 2] += cx - w0 / 2; M[1, 2] += cy - h0 / 2
PU = 60  # píxeles por unidad del ráster de salida
def to_unit_px(x, y): return ((4 + (x - 205) / 37.5) * PU, (3.2 + (y - 90) / 37.5) * PU)
# afín icono -> ráster en unidades
A = np.array([[1 / 37.5 * PU, 0, (4 - 205 / 37.5) * PU], [0, 1 / 37.5 * PU, (3.2 - 90 / 37.5) * PU]])
M3 = np.vstack([M, [0, 0, 1]]); A3 = np.vstack([A, [0, 0, 1]]); MU = (A3 @ M3)[:2]
W, H = 18 * PU, 18 * PU
clip = np.zeros((H, W), np.uint8)
for l in band["layers"]:
    for p in l["polys"]:
        cv2.fillPoly(clip, [np.int32(np.array(p).reshape(-1, 2) * PU)], 255)
pal = {"#FFFFFF": [210, 214, 243], "#8FD3EE": [130, 200, 235], "#1AA8E2": [30, 165, 220]}
labp = {k: cv2.cvtColor(np.uint8([[v[::-1]]]), cv2.COLOR_BGR2LAB)[0, 0].astype(float) for k, v in pal.items()}
alpha = (icon[:, :, 3] > 100).astype(np.uint8)
n, comp = cv2.connectedComponents(alpha)
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(float)
layers = {}
for k in range(1, n):
    m = (comp == k).astype(np.uint8) * 255
    mp = cv2.warpAffine(m, M, (im.shape[1], im.shape[0])) > 127
    mu = cv2.warpAffine(m, MU, (W, H)) > 127
    mu &= clip > 0
    if mu.sum() < 20: continue
    # muestra de la foto solo dentro de la franja
    yy, xx = np.nonzero(mp)
    inside = (xx >= 205) & (yy >= 226) & (yy <= 350)
    if inside.sum() < 5: continue
    rgb = icon[comp == k][:, :3].mean(0)[::-1]
    col = '#%02X%02X%02X' % tuple(int(round(v)) for v in rgb)  # color oficial del arco
    cs, hier = cv2.findContours(mu.astype(np.uint8) * 255, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    for cn in cs:
        if cv2.contourArea(cn) < 15: continue
        ap = cv2.approxPolyDP(cn, 0.6, True).reshape(-1, 2) / PU
        layers.setdefault(col, []).append([round(float(v), 3) for p in ap for v in p])
json.dump({"layers": [{"fill": c, "polys": v} for c, v in layers.items()]}, open(sys.argv[4], "w"))
print({c: len(v) for c, v in layers.items()})
