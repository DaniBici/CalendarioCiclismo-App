import json, sys
body, logo, out = sys.argv[1:4]
b = json.load(open(body)); l = json.load(open(logo))
u = lambda py: round(8.02 + (py - 644) * 10 / 359, 3)
rects = [('#2490CC', u(593), u(626)), ('#0C60A8', u(626), u(662)), ('#183060', u(662), u(696))]
top, bot = u(593) - 0.15, u(696) + 0.15
def inside(p):
    xs, ys = p[0::2], p[1::2]
    return min(xs) >= 3.9 and max(xs) <= 14.1 and min(ys) >= top and max(ys) <= bot
layers = [{'fill': f, 'polys': [[4, y0, 14, y0, 14, y1, 4, y1]]} for f, y0, y1 in rects]
for layer in b['layers']:
    polys = [p for p in layer['polys'] if not (layer['fill'] != '#FDC300' and inside(p))]
    if polys: layers.append({'fill': layer['fill'], 'polys': polys})
# Bloque central del cuello: tres franjas rectas, la clara hasta el escote.
cx0, cx1 = 8.33, 9.81
def in_block(p):
    xs, ys = p[0::2], p[1::2]
    return min(xs) >= cx0 - 0.25 and max(xs) <= cx1 + 0.25 and min(ys) >= 1.5 and max(ys) <= 3.3
for layer in layers[3:]:
    if layer['fill'] in ('#2490CC', '#0C60A8', '#183060'):
        layer['polys'] = [p for p in layer['polys'] if not in_block(p)]
layers = [x for x in layers if x['polys']]
for f, y0, y1 in [('#2490CC', 1.0, 2.453), ('#0C60A8', 2.453, 2.819), ('#183060', 2.819, 3.12)]:
    layers.append({'fill': f, 'polys': [[cx0, y0, cx1, y0, cx1, y1, cx0, y1]]})
def clip_slab(p, xmin, xmax):
    pts = list(zip(p[0::2], p[1::2]))
    for edge, keep in ((xmin, lambda x: x >= xmin), (xmax, lambda x: x <= xmax)):
        out = []
        for i, cur in enumerate(pts):
            prev = pts[i - 1]
            if keep(cur[0]):
                if not keep(prev[0]):
                    t = (edge - prev[0]) / (cur[0] - prev[0]); out.append((edge, prev[1] + t * (cur[1] - prev[1])))
                out.append(cur)
            elif keep(prev[0]):
                t = (edge - prev[0]) / (cur[0] - prev[0]); out.append((edge, prev[1] + t * (cur[1] - prev[1])))
        pts = out
        if not pts: return None
    return [round(v, 3) for q in pts for v in q] if len(pts) >= 3 else None
for layer in layers:
    if layer['fill'] == '#48505F':
        layer['polys'] = [q for q in (clip_slab(p, 6.75, 11.25) for p in layer['polys']) if q]
layers += l['layers']
json.dump({'layers': layers}, open(out, 'w'))
print('capas', len(layers), 'puntos', sum(len(p) // 2 for x in layers for p in x['polys']))
