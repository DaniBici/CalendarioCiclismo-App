"""Piezas geométricas comunes en unidades de la silueta (18 × 18)."""
import numpy as np

def neck(t):
    P0, P1, P2 = np.array([6.4, .7]), np.array([9, 3.2]), np.array([11.6, .7])
    return (1 - t) ** 2 * P0 + 2 * t * (1 - t) * P1 + t * t * P2

def collar(width):
    q = [neck(u) for u in np.linspace(0, 1, 24)]
    return [round(float(v), 3) for p in [tuple(x) for x in q] + [(x, y + width) for x, y in q[::-1]] for v in p]

def mirror(poly):
    return [round(18 - v, 3) if i % 2 == 0 else v for i, v in enumerate(poly)]

def cuff_stripes(stripes):
    """stripes: [(color|None, grosor)] desde el borde de la manga hacia el hombro."""
    layers = {}; d = 0
    for col, t in stripes:
        a, b = d, d + t; d = b
        if not col: continue
        p = [0.2 + 0.51 * a, 6.9 - 0.86 * a, 2.7 + 0.51 * a, 8.6 - 0.86 * a, 2.7 + 0.51 * b, 8.6 - 0.86 * b, 0.2 + 0.51 * b, 6.9 - 0.86 * b]
        p = [round(v, 3) for v in p]
        layers.setdefault(col, []).extend([p, mirror(p)])
    return layers

def band(a, b, x0=4, x1=14):
    return [x0, a, x1, a, x1, b, x0, b]

def layers_list(*groups):
    out = []
    for g in groups:
        for col, polys in g.items():
            out.append({"fill": col, "polys": polys})
    return out
