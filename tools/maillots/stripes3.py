"""Pinceladas con bordes ajustados por polinomio robusto.
Por columna, tramos en orden fijo (cfg["emit"]) de arriba abajo, fuera de la
máscara; cada borde se ajusta con un polinomio (grado cfg["degree"]) descartando
columnas atípicas; la extensión horizontal es la de las columnas detectadas.
Uso: python3 stripes3.py config.json salida.json"""
import cv2, json, sys, numpy as np
cfg = json.load(open(sys.argv[1]))
im = cv2.imread(cfg["image"])
if cfg.get("median"): im = cv2.medianBlur(im, cfg["median"])
x0, y0, x1, y1 = cfg["box"]
names = list(cfg["palette"])
pal = cv2.cvtColor(np.array([[cfg["palette"][n][::-1] for n in names]], np.uint8), cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
label = np.stack([np.sqrt(((lab - c) ** 2).sum(axis=2)) for c in pal], axis=2).argmin(axis=2)
if cfg.get("rules"):
    # Clases por umbrales Lab: 0 blanco, 1 amarillo, 2 oscuro, 3 rojo.
    L = lab[:, :, 0] * 100 / 255; A = lab[:, :, 1] - 128; Bb = lab[:, :, 2] - 128
    label = np.zeros(L.shape, int)
    label[(Bb > 18) & (L > 70) & (A < 5)] = 1
    label[(L < 58) & (A < 22)] = 2
    label[A > 25] = 3
    names = ["blanco", "Y", "D", "R"]
mask = np.zeros(label.shape, np.uint8)
for poly in cfg.get("mask", []): cv2.fillPoly(mask, [np.int32(poly)], 255)
M = cv2.getAffineTransform(np.float32(cfg["src"]), np.float32(cfg["dst"]))
order = cfg["emit"]; tok = cfg.get("tokens", {}); idx = [names.index(tok.get(n, n)) for n in order]
xs = np.arange(x0, x1); minrun = cfg.get("minRun", 3)
T = {n: np.full(len(xs), np.nan) for n in order}; B = {n: np.full(len(xs), np.nan) for n in order}
for i, x in enumerate(xs):
    if (mask[y0:y1, x] > 0).any(): continue
    col = label[y0:y1, x]; cur = 0
    for n, k in zip(order, idx):
        y = cur
        while y < len(col):
            if col[y] == k:
                s = y
                while y < len(col) and col[y] == k: y += 1
                if y - s >= minrun:
                    T[n][i], B[n][i] = y0 + s, y0 + y; cur = y; break
            else: y += 1
deg = cfg.get("degree", 3); step = cfg.get("step", 3)
def robust(xv, yv):
    keep = np.ones(len(xv), bool)
    for _ in range(4):
        p = np.polyfit(xv[keep], yv[keep], deg); r = np.abs(np.polyval(p, xv) - yv)
        thr = max(2.0, 2.5 * np.median(r[keep]))
        keep = r < thr
    return p, keep
layers = []
for n in order:
    t, b = T[n], B[n]; pres = ~np.isnan(t)
    if pres.sum() < 10: continue
    xv = xs[pres].astype(float)
    pt, kt = robust(xv, t[pres]); pb, kb = robust(xv, b[pres])
    good = xv[kt & kb]
    ext = cfg.get("extent", {}).get(n)
    xa, xb = (ext if ext else (np.percentile(good, 1), np.percentile(good, 99)))
    grid = np.append(np.arange(xa, xb, step), xb)
    lo, hi = np.percentile(good, 2), np.percentile(good, 98)
    gx = np.clip(grid, lo, hi) if cfg.get("clip", True) else grid  # fuera de los datos, el borde se prolonga sin extrapolar la curva
    top = np.polyval(pt, gx); bot = np.polyval(pb, gx)
    bot = np.maximum(bot, top + 0.5)
    pts = np.float32(list(zip(grid, top)) + list(zip(grid[::-1], bot[::-1]))).reshape(-1, 1, 2)
    uv = cv2.transform(pts, M).reshape(-1, 2)
    layers.append({"fill": cfg["fills"][n], "polys": [[round(float(v), 3) for p in uv for v in p]]})
    print(n, 'x', round(xa), round(xb), 'columnas', int(pres.sum()), 'válidas', int((kt & kb).sum()))
json.dump({"layers": layers}, open(sys.argv[2], "w"))
