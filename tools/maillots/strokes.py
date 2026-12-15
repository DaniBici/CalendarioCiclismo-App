"""Pinceladas por contornos con clases Lab por umbrales (amarillo, morado,
verde, rojo, negro), tras borrar la cremallera. Uso: strokes.py config.json salida.json"""
import cv2, json, sys, numpy as np
cfg = json.load(open(sys.argv[1]))
im = cv2.imread(cfg["image"])
for x0, y0, x1, y1 in cfg.get("inpaint", []):
    m = np.zeros(im.shape[:2], np.uint8); m[y0:y1, x0:x1] = 255
    im = cv2.inpaint(im, m, 9, cv2.INPAINT_TELEA)
im = cv2.medianBlur(im, cfg.get("median", 5))
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
L = lab[:, :, 0] * 100 / 255; A = lab[:, :, 1] - 128; B = lab[:, :, 2] - 128
cls = {
    "amarillo": (B > 18) & (L > 55) & (A > -14) & (A < 25),
    "verde": A < -14,
    "rojo": A > 25,
    "morado": (L < 40) & (B < -9) & (A > 2),
    "negro": (L < 30) & (np.abs(B) < 9) & (np.abs(A) < 9),
}
# Cremallera: cada clase se rellena con la unión de sus columnas vecinas.
for za, zb in cfg.get("bridge", []):
    for name in cls:
        m = cls[name]
        left = m[:, za - 1:za].repeat(zb - za, axis=1); right = m[:, zb:zb + 1].repeat(zb - za, axis=1)
        m[:, za:zb] = left | right
x0, y0, x1, y1 = cfg["box"]
M = cv2.getAffineTransform(np.float32(cfg["src"]), np.float32(cfg["dst"]))
k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (cfg.get("kernel", 5),) * 2)
layers = []
for name in cfg["emit"]:
    mask = np.zeros(L.shape, np.uint8)
    mask[y0:y1, x0:x1] = cls[name][y0:y1, x0:x1].astype(np.uint8) * 255
    mask = cv2.morphologyEx(cv2.morphologyEx(mask, cv2.MORPH_OPEN, k), cv2.MORPH_CLOSE, k)
    cs, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    polys = []
    for c in cs:
        if cv2.contourArea(c) < cfg.get("minArea", 400): continue
        ap = cv2.approxPolyDP(c, cfg.get("epsilon", 1.5), True).astype(np.float32)
        uv = cv2.transform(ap, M).reshape(-1, 2)
        polys.append([round(float(v), 3) for p in uv for v in p])
    if polys: layers.append({"fill": cfg["fills"][name], "polys": polys})
    print(name, len(polys), sum(len(p) // 2 for p in polys))
json.dump({"layers": layers}, open(sys.argv[2], "w"))
