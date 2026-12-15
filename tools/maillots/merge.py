import json, sys
out = sys.argv[-1]; layers = []
for f in sys.argv[1:-1]:
    layers += json.load(open(f))['layers']
json.dump({'layers': layers}, open(out, 'w'))
print('capas', len(layers), 'puntos', sum(len(p) // 2 for l in layers for p in l['polys']), 'bytes', len(json.dumps({'layers': layers})))
