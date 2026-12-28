#!/usr/bin/env python3
"""Max's copy sheet v2: plain number+letter pairs (1 A, 2 B, …), uniform size/font/color."""
from PIL import Image, ImageDraw, ImageFont

W, H = 2550, 3300
OUT = "/home/wing-rider/kinbondjoy-work/games/max-alphabet-sheet.png"
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"  # serif: capital I gets top/bottom bars
INK = (30, 34, 44)

img = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(img)

f = ImageFont.truetype(FB, 210)      # one size, one font, one color for everything
ft = ImageFont.truetype(FB, 90)

d.text((W/2, 170), "Max's Alphabet", font=ft, fill=INK, anchor="mm")

letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
cols, rows = 3, 9
cellw, cellh = 800, 300
x0 = (W - cols*cellw)//2
y0 = 400

for i, ch in enumerate(letters):
    r, c = divmod(i, cols)
    cx = x0 + c*cellw + 60
    cy = y0 + r*cellh + cellh//2
    d.text((cx, cy), f"{i+1} {ch}", font=f, fill=INK, anchor="lm")

img.save(OUT)
print("saved", OUT, img.size)
