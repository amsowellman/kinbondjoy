#!/usr/bin/env python3
"""Veenter Games holiday-party flyer: 7x5in landscape @300dpi = 2100x1500.
2026-12-13 owner tweaks: white/ink-light background, Mochi easter-egg line,
'no extra app needed' emphasis."""
import math, random
from PIL import Image, ImageDraw, ImageFont
import qrcode

W, H = 2100, 1500
ART = "/home/wing-rider/kinbondjoy-work/games/title-card.jpg"
OUT = "/home/wing-rider/kinbondjoy-work/games/veenter-party-poster-7x5.png"
URL = "https://kinbondjoy.pw/games/veenter-games.html"

RED = (178, 32, 44)
GREEN = (24, 105, 58)
NAVY = (7, 26, 46)
INK = (28, 34, 44)

def font(size, bold=True):
    p = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf" % ("-Bold" if bold else "")
    return ImageFont.truetype(p, size)

img = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(img)

# top-left: title art (white bg blends into the page — minimal ink)
art = Image.open(ART).convert("RGB")
aw = 1150
ah = int(art.height * aw / art.width)
art = art.resize((aw, ah), Image.LANCZOS)
img.paste(art, (50, 30))

def ribbon(text, cx, cy, fs, bg=RED, fg=(255,255,255)):
    f = font(fs)
    tw = d.textlength(text, font=f)
    pad = 44
    x0, x1 = cx - tw/2 - pad, cx + tw/2 + pad
    h = fs + 40
    y0, y1 = cy - h//2, cy + h//2
    d.polygon([(x0-32, cy), (x0, y0), (x1, y0), (x1+32, cy), (x1, y1), (x0, y1)],
              fill=bg, outline=NAVY, width=4)
    d.text((cx, cy), text, font=f, fill=fg, anchor="mm")

ribbon("PLAY FREE — RIGHT IN YOUR BROWSER", 625, 790, 52)

d.text((625, 890), "No extra app needed!",
       font=font(50), fill=GREEN, anchor="mm")
d.text((625, 962), "A holiday mini-game the whole family can play",
       font=font(38), fill=INK, anchor="mm")
d.text((625, 1024), "Candy-cane battles · holiday heroes · unlock Mochi the cat (secret!)",
       font=font(32, bold=False), fill=INK, anchor="mm")

# right: QR card — red border back by owner request
card = (1290, 60, 2060, 1080)
d.rounded_rectangle(card, radius=36, fill=(255,255,255), outline=RED, width=10)
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=12, border=2)
qr.add_data(URL); qr.make(fit=True)
qim = qr.make_image(fill_color=(20,20,20), back_color="white").convert("RGB")
qside = 560
qim = qim.resize((qside, qside), Image.NEAREST)
img.paste(qim, ((1290+2060)//2 - qside//2, 130))
d.text(((1290+2060)//2, 985), "SCAN TO PLAY", font=font(58), fill=RED, anchor="mm")

# footer
d.text((W/2, 1240), "Harbor Moms & Families Holiday Party",
       font=font(56), fill=NAVY, anchor="mm")
d.text((W/2, 1320), "PenMet Recreation Center  ·  Gig Harbor",
       font=font(44, bold=False), fill=INK, anchor="mm")

img.save(OUT)
print("saved", OUT, img.size)
