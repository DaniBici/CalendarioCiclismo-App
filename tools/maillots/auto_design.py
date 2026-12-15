"""Diseño de campeón a partir de la bandera (flags/<código>.svg rasterizada a
1200 × 900), para países sin norma ni foto utilizable. Maillot blanco con la
bandera en una banda del pecho (y 7,0-9,6). Modos:
  stretch  bandera estirada a lo ancho (solo franjas; Eritrea);
  anchor   bandera a escala desde el asta y franjas alargadas a la derecha
           (triángulos y cantones; Sudáfrica);
  emblem   franjas estiradas y escudo sin deformar en su posición relativa
           (Ecuador, Portugal, Eslovaquia…);
  centered banda del color de los bordes con el símbolo centrado a escala;
  auto     elige según la bandera.
Uso: auto_design.py bandera.png modo salida.json [--emblem escudo.png]"""
import cv2, json, sys, numpy as np
img = cv2.imread(sys.argv[1]); mode = sys.argv[2]; out = sys.argv[3]
H, W = img.shape[:2]
Y0, Y1, X0, X1 = 7.0, 9.6, 4.0, 14.0
BH = Y1 - Y0
lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)

def hexc(bgr):
    b, g, r = [int(round(v)) for v in bgr]; return '#%02X%02X%02X' % (r, g, b)

def trace(mask_img, labels, colors, M, min_area, eps):
    layers = []
    for k in np.argsort([-(labels == i).sum() for i in range(len(colors))]):
        m = (labels == k).astype(np.uint8) * 255
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        cs, _ = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        polys = []
        for c in cs:
            if abs(cv2.contourArea(c)) < min_area: continue
            a = cv2.approxPolyDP(c, eps, True).reshape(-1, 1, 2).astype(np.float32)
            if len(a) < 3: continue
            uv = cv2.transform(a, M).reshape(-1, 2)
            polys.append([round(float(v), 3) for p in uv for v in p])
        if polys: layers.append({"fill": hexc(colors[k]), "polys": polys})
    return layers

def quantize(pix, k):
    k = max(1, min(k, len(pix)))
    _, lb, ct = cv2.kmeans(pix.astype(np.float32), k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5), 3, cv2.KMEANS_PP_CENTERS)
    return lb.ravel(), ct

def flat_colors(im, maxk=8):
    """Colores planos de una bandera: los más frecuentes, sin el antialias."""
    px = im.reshape(-1, 3) // 4 * 4
    cols, cnt = np.unique(px, axis=0, return_counts=True)
    keep = [cols[i] + 2 for i in np.argsort(-cnt)[:maxk] if cnt[i] > 0.003 * len(px)]
    pl = [cv2.cvtColor(np.uint8([[c]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32) for c in keep]
    L = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
    lbl = np.stack([np.linalg.norm(L - c, axis=2) for c in pl], axis=2).argmin(axis=2)
    real = [im[cv2.erode((lbl == i).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0].mean(0) if (lbl == i).any() else keep[i] for i in range(len(keep))]
    return lbl, [np.nan_to_num(c) for c in real]

def stripes_model():
    rows = np.median(lab, axis=1); cols = np.median(lab, axis=0)
    dh = np.linalg.norm(lab - rows[:, None, :], axis=2); dv = np.linalg.norm(lab - cols[None, :, :], axis=2)
    fh, fv = (dh > 18).mean(), (dv > 18).mean()
    return ('h', dh > 18, fh) if fh <= fv else ('v', dv > 18, fv)

def band_from(im, x0=X0, x1=X1):
    lbl, cols = flat_colors(im)
    M = cv2.getAffineTransform(np.float32([[0, 0], [im.shape[1], 0], [0, im.shape[0]]]), np.float32([[x0, Y0], [x1, Y0], [x0, Y1]]))
    return trace(None, lbl, cols, M, 0.0004 * im.shape[0] * im.shape[1], 1.5)

def edge_uniform(col):
    c = lab[:, col]; return np.linalg.norm(c - np.median(c, 0), axis=1).max() < 12

if mode == 'auto':
    orient, fg, frac = stripes_model()
    lc, rc = np.median(lab[:, 2], 0), np.median(lab[:, -3], 0)
    if edge_uniform(2) and edge_uniform(-3) and np.linalg.norm(lc - rc) < 10 and frac > 0.01:
        mode = 'centered'
    elif frac < 0.006:
        mode = 'stretch'
    else:
        cols_fg = np.nonzero(fg.mean(axis=0) > 0.02)[0]
        left = len(cols_fg) and cols_fg.min() < W * 0.03
        right = len(cols_fg) and cols_fg.max() > W * 0.97
        if left and right:
            mode = 'stretch'   # cruces, aspas, diagonales y cuarteles: la bandera entera
        elif orient == 'h' and (left or fg[:, W // 2:].mean() < 0.004):
            mode = 'anchor'    # triángulo o cantón en el asta
        else:
            mode = 'emblem'

layers = []
if mode == 'stretch':
    layers = band_from(img)
elif mode == 'anchor':
    k = (X1 - X0) / BH / (W / H)  # factor de alargamiento para mantener la escala
    ext = np.concatenate([img, np.repeat(img[:, -2:-1], int(W * (k - 1)), axis=1)], axis=1)
    layers = band_from(ext)
elif mode == 'centered':
    bg = np.median(img[:, 2], 0)
    s = BH / H; fw = W * s; cx = (X0 + X1) / 2
    layers = [{"fill": hexc(bg), "polys": [[X0, Y0, X1, Y0, X1, Y1, X0, Y1]]}]
    layers += band_from(img, cx - fw / 2, cx + fw / 2)
elif mode == 'emblem':
    orient, fg, frac = stripes_model()
    fg = cv2.morphologyEx(fg.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
    rows = np.median(img, axis=1); cols = np.median(img, axis=0)
    base = np.repeat(rows[:, None, :], W, axis=1) if orient == 'h' else np.repeat(cols[None, :, :], H, axis=0)
    layers = band_from(base.astype(np.uint8))
    ys, xs = np.nonzero(fg)
    if len(xs) and '--noemblem' not in sys.argv:
        bx0, bx1, by0, by1 = xs.min(), xs.max(), ys.min(), ys.max()
        eh = float(sys.argv[sys.argv.index('--eh') + 1]) if '--eh' in sys.argv else BH * 1.15
        if '--flagscale' in sys.argv: eh = (by1 - by0) * BH / H  # a la escala de la bandera
        s = eh / max(by1 - by0, 1)
        ex = X0 + (X1 - X0) * ((bx0 + bx1) / 2 / W)
        if '--ecx' in sys.argv: ex = float(sys.argv[sys.argv.index('--ecx') + 1])
        ey = (Y0 + Y1) / 2
        M = np.float32([[s, 0, ex - s * (bx0 + bx1) / 2], [0, s, ey - s * (by0 + by1) / 2]])
        lb, ct = quantize(img[fg], int(sys.argv[sys.argv.index('--k') + 1]) if '--k' in sys.argv else 8)
        full = np.full((H, W), -1, np.int32); full[fg] = lb
        opt = lambda k, d: float(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
        layers += trace(None, full, ct, M, opt('--mina', 120), opt('--eps', 2.6))
json.dump({"mode": mode, "spec": {"base": "#FFFFFF", "sleeves": "#FFFFFF", "layers": layers}}, open(out, "w"), separators=(',', ':'))
print(mode, len(layers), sum(len(p) for l in layers for p in l['polys']) // 2)
