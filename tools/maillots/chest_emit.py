"""Logotipo del pecho desde el plano oficial: espiral y dos líneas de texto,
cada parte llevada a su caja en unidades. Uso: chest_emit.py logo.png salida.json"""
import cv2, sys, json, numpy as np
a = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED); al = (a[:, :, 3] > 100).astype(np.uint8)
def U(x, y): return (4 + (x - 205) / 37.5, 3.2 + (y - 90) / 37.5)
PU = 400
parts = {  # región del plano (x0,y0,x1,y1) -> caja de destino en recorte de foto
    "espiral": ((0, 0, 160, 158), (257, 128, 297, 168)),
    "linea1": ((165, 0, 472, 79), (265, 174, 335, 186)),
    "linea2": ((165, 79, 472, 158), (247, 186, 335, 198)),
}
layers = {}
for name, ((x0, y0, x1, y1), (X0, Y0, X1, Y1)) in parts.items():
    sub = al[y0:y1, x0:x1]
    ys, xs = np.nonzero(sub); bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    sub = sub[by0:by1, bx0:bx1]; rgb = a[y0 + by0:y0 + by1, x0 + bx0:x0 + bx1, :3]
    (u0, v0), (u1, v1) = U(X0, Y0), U(X1, Y1)
    if name == "espiral":  # conservar proporción
        s = min((u1 - u0) / sub.shape[1], (v1 - v0) / sub.shape[0]); sx = sy = s
    else:
        sx = (u1 - u0) / sub.shape[1]; sy = sx  # proporción del texto, ajustada al ancho
    n, comp = cv2.connectedComponents(sub)
    for k in range(1, n):
        m = (comp == k).astype(np.uint8)
        col = '#%02X%02X%02X' % tuple(int(round(v)) for v in rgb[comp == k].mean(0)[::-1])
        big = cv2.resize(m * 255, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC)
        cs, _ = cv2.findContours((big > 127).astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
        for c in cs:
            if cv2.contourArea(c) < 8: continue
            p = cv2.approxPolyDP(c, 2.2, True).reshape(-1, 2) / 4.0
            pts = [(u0 + x * sx, v0 + y * sy) for x, y in p]
            layers.setdefault(col, []).append([round(float(v), 4) for q in pts for v in q])
    print(name, 'ancho', round(sub.shape[1] * sx, 2), 'alto', round(sub.shape[0] * sy, 2))
json.dump({"layers": [{"fill": c, "polys": v} for c, v in layers.items()]}, open(sys.argv[2], "w"))
