#!/bin/sh
# Rasteriza flags/<código>.svg del repositorio a PNG de 1200 × 900.
W="$1"; CC="$2"; OUT="$3"; S=/private/tmp/claude-501/s/576235703081/scratchpad
printf '<!doctype html><style>html,body{margin:0}img{display:block;width:1200px;height:900px}</style><img src="file://%s/flags/%s.svg">' "$W" "$CC" > "$S/flag.html"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$S/chrome-prof" --allow-file-access-from-files --force-device-scale-factor=1 --window-size=1200,900 --virtual-time-budget=2000 --screenshot="$OUT" "file://$S/flag.html" 2>/dev/null
