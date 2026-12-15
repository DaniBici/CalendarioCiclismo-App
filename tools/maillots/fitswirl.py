"""Ajusta el icono plano (alfa) a la máscara clara de la foto por escala, giro y
desplazamiento, puntuando solo dentro de la franja. Uso: fitswirl.py foto icono"""
import cv2, sys, numpy as np
im = cv2.medianBlur(cv2.imread(sys.argv[1]), 3)
icon = cv2.imread(sys.argv[2], cv2.IMREAD_UNCHANGED)[:, :160]
ia = (icon[:, :, 3] > 100).astype(np.float32)
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
def labc(c): return cv2.cvtColor(np.uint8([[c[::-1]]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32)
light = [labc(c) for c in ([210, 214, 243], [130, 200, 235], [30, 165, 220])]
dark = [labc(c) for c in ([5, 60, 140], [5, 100, 200])]
dl = np.min([np.linalg.norm(lab - c, axis=2) for c in light], axis=0)
dd = np.min([np.linalg.norm(lab - c, axis=2) for c in dark], axis=0)
J = np.where(dl < dd, 1.0, -1.0).astype(np.float32)
# franja: entre los bordes del ajuste lineal (coordenadas del recorte)
band = np.zeros(J.shape, np.float32)
cv2.fillPoly(band, [np.int32([[205, 226], [352, 226], [352, 350], [205, 350]])], 1)
Jb = J * band
pad = 300
Jp = cv2.copyMakeBorder(Jb, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=0)
best = None
h0, w0 = ia.shape
for s in np.arange(0.9, 3.01, 0.1):
    for th in range(0, 360, 6):
        M = cv2.getRotationMatrix2D((w0 / 2, h0 / 2), th, s)
        n = int(max(h0, w0) * s * 1.5)
        M[0, 2] += n / 2 - w0 / 2; M[1, 2] += n / 2 - h0 / 2
        T = cv2.warpAffine(ia, M, (n, n))
        disc = cv2.warpAffine(np.ones_like(ia), M, (n, n))
        T2 = (2 * T - 1) * disc
        r = cv2.matchTemplate(Jp, T2, cv2.TM_CCORR)
        _, mx, _, loc = cv2.minMaxLoc(r)
        if best is None or mx > best[0]:
            best = (mx, s, th, loc, n)
mx, s, th, loc, n = best
cx = loc[0] - pad + n / 2; cy = loc[1] - pad + n / 2
print('score', round(mx), 'escala', round(s, 2), 'giro', th, 'centro', round(cx, 1), round(cy, 1))
