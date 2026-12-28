#!/usr/bin/env python3
"""Veenter Games holiday-party flyer: 5x7in @300dpi = 1500x2100."""
import random
from PIL import Image, ImageDraw, ImageFont, ImageOps
import qrcode

W, H = 1500, 2100
ART = "/home/wing-rider/kinbondjoy-work/games/title-card.jpg"
OUT = "/home/wing-rider/kinbondjoy-work/games/veenter-party-poster.png"
URL = "https://kinbondjoy.pw/games/veenter-games.html"

RED = (178, 32, 44)
GREEN = (24, 105, 58)
NAVY = (7, 26, 46)
INK = (28, 34, 44)
SNOW = (207, 227, 245)

def font(size, bold=True):
    p = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf" % ("-Bold" if bold else "")
    return ImageFont.truetype(p, size)

img = Image.new("RGB", (W, H), (250, 248, 242))
d = ImageDraw.Draw(img)

# scattered snowflakes (background, light)
random.seed(7)
for _ in range(60):
    x, y = random.randint(20, W-20), random.randint(20, H-20)
    r = random.choice([4, 5, 6, 8])
    if 950 < y < 1980 and 250 < x < 1250:   # keep the middle clear-ish
        continue
    for k in range(6):
        a = k * 3.14159 / 3
        d.line([x, y, x + r*2*__import__("math").cos(a), y + r*2*__import__("math").sin(a)],
               fill=SNOW, width=3)

# top: title art
art = Image.open(ART).convert("RGB")
aw = 1400
ah = int(art.height * aw / art.width)
art = art.resize((aw, ah), Image.LANCZOS)
img.paste(art, ((W - aw)//2, 40))

# banner ribbon
def ribbon(text, cy, fs, bg=RED, fg=(255,255,255)):
    f = font(fs)
    tw = d.textlength(text, font=f)
    pad = 46
    x0, x1 = (W - tw)//2 - pad, (W + tw)//2 + pad
    h = fs + 44
    y0, y1 = cy - h//2, cy + h//2
    d.polygon([(x0-34, cy), (x0, y0), (x1, y0), (x1+34, cy), (x1, y1), (x0, y1)],
              fill=bg, outline=NAVY, width=4)
    d.text((W/2, cy), text, font=f, fill=fg, anchor="mm")

ribbon("PLAY FREE — RIGHT IN YOUR BROWSER", 985, 58)

d.text((W/2, 1105), "A holiday mini-game the whole family can play",
       font=font(52), fill=GREEN, anchor="mm")
d.text((W/2, 1175), "Candy-cane battles · holiday heroes · adopt Mochi the cat",
       font=font(42, bold=False), fill=INK, anchor="mm")

# QR card
card = (300, 1240, 1200, 1950)
d.rounded_rectangle(card, radius=36, fill=(255,255,255), outline=RED, width=10)
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=10, border=2)
qr.add_data(URL); qr.make(fit=True)
qim = qr.make_image(fill_color=(20,20,20), back_color="white").convert("RGB")
qside = 560
qim = qim.resize((qside, qside), Image.NEAREST)
img.paste(qim, (W//2 - qside//2, 1285))
d.text((W/2, 1905), "SCAN TO PLAY", font=font(58), fill=RED, anchor="mm")

# footer event block
d.text((W/2, 1985), "Harbor Moms & Families Holiday Party",
       font=font(54), fill=NAVY, anchor="mm")
d.text((W/2, 2048), "PenMet Recreation Center  ·  Gig Harbor",
       font=font(44, bold=False), fill=INK, anchor="mm")

img.save(OUT)
print("saved", OUT, img.size)
