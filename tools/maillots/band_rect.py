import json, sys
src, out = sys.argv[1], sys.argv[2]
t = json.load(open(src))
rect = {'fill': '#000000', 'polys': [[4, 6.677, 14, 6.677, 14, 10.983, 4, 10.983]]}
t['layers'] = [rect] + t['layers']
json.dump(t, open(out, 'w'))
