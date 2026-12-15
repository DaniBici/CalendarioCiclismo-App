"""Recorte con cuadrícula rotulada (coordenadas del original). Uso: grid.py img x0 y0 x1 y1 paso salida [ancho]"""
import cv2, sys
im = cv2.imread(sys.argv[1]); x0, y0, x1, y1, step = map(int, sys.argv[2:7]); out = sys.argv[7]
w = int(sys.argv[8]) if len(sys.argv) > 8 else 900
c = im[y0:y1, x0:x1].copy(); s = w / c.shape[1]; c = cv2.resize(c, None, fx=s, fy=s)
for x in range((x0 // step + 1) * step, x1, step):
    X = int((x - x0) * s); cv2.line(c, (X, 0), (X, c.shape[0]), (255, 0, 255), 1); cv2.putText(c, str(x), (X + 2, 14), 0, 0.4, (255, 0, 255), 1)
for y in range((y0 // step + 1) * step, y1, step):
    Y = int((y - y0) * s); cv2.line(c, (0, Y), (c.shape[1], Y), (0, 200, 255), 1); cv2.putText(c, str(y), (2, Y - 2), 0, 0.4, (0, 200, 255), 1)
cv2.imwrite(out, c)
