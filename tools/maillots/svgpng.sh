#!/bin/sh
# Rasteriza un SVG sobre fondo magenta (para separarlo del fondo). Uso: svgpng.sh in.svg out.png [lado]
S=/private/tmp/claude-501/s/576235703081/scratchpad; N=${3:-1000}
printf '<!doctype html><style>html,body{margin:0;background:#FF00FF}img{display:block;width:%spx;height:%spx;object-fit:contain}</style><img src="file://%s">' "$N" "$N" "$1" > "$S/svg.html"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$S/chrome-prof" --allow-file-access-from-files --force-device-scale-factor=1 --window-size=$N,$N --virtual-time-budget=3000 --screenshot="$2" "file://$S/svg.html" 2>/dev/null
