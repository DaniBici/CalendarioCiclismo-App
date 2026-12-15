"""Traza los colores de un maillot de referencia y los lleva a la silueta común (18 x 18).

Uso: python3 trace.py config.json salida.json
config: { "image": ruta, "palette": {"#hex": [r,g,b], ...} (el primero es el fondo y no se emite),
          "emit": ["#hex", ...] (orden de pintado),
          "regions": [{ "box": [x0,y0,x1,y1], "src": [[x,y]x3], "dst": [[u,v]x3] }],
          "epsilon": px, "minArea": px2, "kernel": px }
Salida: { "layers": [{ "fill": "#hex", "polys": [[u1,v1,u2,v2,...], ...] }] } con regla par-impar.
"""
import cv2, json, sys, numpy as np

cfg = json.load(open(sys.argv[1]))
im = cv2.imread(cfg["image"])
for poly_ in cfg.get("inpaintPoly", []):
    m_ = np.zeros(im.shape[:2], np.uint8); cv2.fillPoly(m_, [np.int32(poly_)], 255)
    im = cv2.inpaint(im, m_, 15, cv2.INPAINT_TELEA)
up_ = cfg.get("upscale", 1)
if up_ != 1:
    im = cv2.resize(im, None, fx=up_, fy=up_, interpolation=cv2.INTER_CUBIC)
    for r_ in cfg["regions"]:
        r_["box"] = [int(v * up_) for v in r_["box"]]
        r_["src"] = [[x * up_, y * up_] for x, y in r_["src"]]
        r_["exclude"] = [[int(v * up_) for v in e] for e in r_.get("exclude", [])]
        if "minArea" in r_: r_["minArea"] *= up_ * up_
    cfg["minArea"] = cfg.get("minArea", 400) * up_ * up_
for x0_, y0_, x1_, y1_ in cfg.get("inpaint", []):
    m_ = np.zeros(im.shape[:2], np.uint8); m_[y0_:y1_, x0_:x1_] = 255
    im = cv2.inpaint(im, m_, 21, cv2.INPAINT_TELEA)
if cfg.get("median"):
    im = cv2.medianBlur(im, cfg["median"])  # quita la textura de tela del render
names = list(cfg["palette"].keys())
pal = np.array([cfg["palette"][n][::-1] for n in names], dtype=np.uint8).reshape(-1, 1, 3)
lab_pal = cv2.cvtColor(pal, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
dist = np.stack([np.sqrt(((lab - c) ** 2).sum(axis=2)) for c in lab_pal], axis=2)
label = dist.argmin(axis=2)
# Costuras que no son diseño (cremallera): se rellenan con la columna vecina.
for x0, x1 in cfg.get("seams", []):
    mid = (x0 + x1) // 2
    label[:, x0:mid] = label[:, x0 - 1:x0]
    label[:, mid:x1] = label[:, x1:x1 + 1]

eps = cfg.get("epsilon", 2.5)
min_area = cfg.get("minArea", 400)
k = cfg.get("kernel", 3)
kernel = np.ones((k, k), np.uint8)
order = list(dict.fromkeys(cfg["emit"] + [n for r in cfg["regions"] for n in r.get("emit", [])]))
layers = {n: [] for n in order}

for region in cfg["regions"]:
    x0, y0, x1, y1 = region["box"]
    M = cv2.getAffineTransform(np.float32(region["src"]), np.float32(region["dst"]))
    for name in region.get("emit", cfg["emit"]):
        idxs = [names.index(m) for m in cfg.get("groups", {}).get(name, [name])]
        mask = np.zeros(label.shape, np.uint8)
        sub = np.isin(label[y0:y1, x0:x1], idxs).astype(np.uint8) * 255
        if "clip" in region:
            clip = np.zeros(label.shape, np.uint8)
            cv2.fillPoly(clip, [np.int32(region["clip"])], 255)
            sub = cv2.bitwise_and(sub, clip[y0:y1, x0:x1])
        for ex in region.get("exclude", []):
            ex0, ey0, ex1, ey1 = ex
            sub[max(ey0 - y0, 0):max(ey1 - y0, 0), max(ex0 - x0, 0):max(ex1 - x0, 0)] = 0
        rk = np.ones((region.get("kernel", k),) * 2, np.uint8)
        sub = cv2.morphologyEx(sub, cv2.MORPH_OPEN, rk)
        sub = cv2.morphologyEx(sub, cv2.MORPH_CLOSE, rk)
        if region.get("dropSideTouch"):
            n_, lab_, st_, _ = cv2.connectedComponentsWithStats(sub)
            for i_ in range(1, n_):
                bx, by, bw, bh, _a = st_[i_]
                if bx <= 0 or bx + bw >= sub.shape[1]:
                    sub[lab_ == i_] = 0
        mask[y0:y1, x0:x1] = sub
        contours, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        r_min = region.get("minArea", min_area)
        r_eps = region.get("epsilon", eps)
        for c in contours:
            if abs(cv2.contourArea(c)) < r_min:
                continue
            a = cv2.approxPolyDP(c, r_eps, True).reshape(-1, 2).astype(np.float32)
            if len(a) < 3:
                continue
            uv = cv2.transform(a.reshape(-1, 1, 2), M).reshape(-1, 2)
            layers[name].append([round(float(v), 2) for p in uv for v in p])

fills = cfg.get("fills", {})
out = {"layers": [{"fill": fills.get(n, n), "polys": layers[n]} for n in order if layers[n]]}
json.dump(out, open(sys.argv[2], "w"))
print({n: (len(layers[n]), sum(len(p) // 2 for p in layers[n])) for n in order})
