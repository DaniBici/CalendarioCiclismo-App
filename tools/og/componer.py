#!/usr/bin/env python3
"""Compone la imagen Open Graph única de calendariociclismo.app (1200 × 630).

Entrada: el gráfico sin texto (perfil de etapa con el punto, fondo #10141c),
generado con ImageGen. Salida: JPG con el logotipo en placa
(`logo-placa.png`, el de la cabecera de la web) y la URL en Cronometro Sans.

El gráfico se sube `--subir` px: la base del perfil queda por encima de la franja
inferior que X cubre con el titular de la tarjeta. El hueco inferior se rellena
con filas del fondo vacío de la parte superior del propio gráfico.

Uso:
  python3 tools/og/componer.py ARTE.png SALIDA.jpg [--subir 90] [--logo-y 66]

Requiere Pillow. La fuente sale de `fonts/cronometro/ttf/CronometroSans-Regular.ttf`.
"""
import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
LOGO = ROOT / ".agents/skills/cc-graficos-sociales/assets/logo-placa.png"
FUENTE = ROOT / "fonts/cronometro/ttf/CronometroSans-Regular.ttf"
ANCHO, ALTO = 1200, 630
MARGEN_X = 56          # coincide con el inicio de la línea del perfil
ALTO_LOGO = 78           # placa de la altura de los iconos del logotipo anterior
URL = "calendariociclismo.app"
COLOR_URL = (183, 193, 206)   # --text-muted del tema oscuro (#b7c1ce)
TAM_URL = 36
SEPARACION_URL = 26


def subir_gráfico(arte, n):
    """Desplaza el gráfico n px hacia arriba y rellena el fondo inferior."""
    if n <= 0:
        return arte
    salida = Image.new("RGB", arte.size)
    salida.paste(arte.crop((0, n, arte.width, arte.height)), (0, 0))
    salida.paste(arte.crop((0, 0, arte.width, n)), (0, arte.height - n))
    return salida


def componer(arte_ruta, salida_ruta, subir, logo_y):
    arte = Image.open(arte_ruta).convert("RGB")
    if arte.size != (ANCHO, ALTO):
        arte = arte.resize((ANCHO, ALTO), Image.LANCZOS)
    im = subir_gráfico(arte, subir).convert("RGBA")

    logo = Image.open(LOGO).convert("RGBA")
    alto_logo = ALTO_LOGO
    logo = logo.resize((round(logo.width * ALTO_LOGO / logo.height), ALTO_LOGO), Image.LANCZOS)
    im.alpha_composite(logo, (MARGEN_X, logo_y))

    fuente = ImageFont.truetype(str(FUENTE), TAM_URL)
    ImageDraw.Draw(im).text((MARGEN_X, logo_y + alto_logo + SEPARACION_URL), URL, font=fuente, fill=COLOR_URL)

    im.convert("RGB").save(salida_ruta, quality=92, optimize=True, progressive=True, subsampling=0)
    print(f"{salida_ruta}: {Path(salida_ruta).stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("arte")
    p.add_argument("salida")
    p.add_argument("--subir", type=int, default=90, help="px que sube el gráfico (90)")
    p.add_argument("--logo-y", type=int, default=66, help="posición vertical del logotipo (66)")
    a = p.parse_args()
    componer(a.arte, a.salida, a.subir, a.logo_y)
