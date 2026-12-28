#!/usr/bin/env python3
"""Veenter Games handout card 3.5x2in @300dpi = 1050x600 (front + coloring back),
plus 10-up letter sheets for quick printing."""
from PIL import Image, ImageDraw, ImageFont, ImageOps
import qrcode

CW, CH = 1050, 600
ART = "/home/wing-rider/kinbondjoy-work/games/title-card.jpg"
OUT_F = "/home/wing-rider/kinbondjoy-work/games/veenter-card-front.png"
OUT_B = "/home/wing-rider/kinbondjoy-work/games/veenter-card-back.png"
SHEET_F = "/home/wing-rider/kinbondjoy-work/games/veenter-card-front-sheet.png"
SHEET_B = "/home/wing-rider/kinbondjoy-work/games/veenter-card-back-sheet.png"
URL = "https://kinbondjoy.pw/games/veenter-games.html"

RED = (178, 32, 44)
GREEN = (24, 105, 58)
NAVY = (7, 26, 46)
INK = (28, 34, 44)

def font(size, bold=True):
    p = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf" % ("-Bold" if bold else "")
    return ImageFont.truetype(p, size)

def make_front():
    img = Image.new("RGB", (CW, CH), (255,255,255))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((4,4,CW-4,CH-4), radius=24, outline=RED, width=8)
    art = Image.open(ART).convert("RGB")
    aw = 560
    ah = int(art.height * aw / art.width)
    art = art.resize((aw, ah), Image.LANCZOS)
    img.paste(art, ((CW-aw)//2, 24))
    d.text((320, 405), "PLAY FREE", font=font(54), fill=RED, anchor="mm")
    d.text((320, 468), "No extra app needed!", font=font(32), fill=GREEN, anchor="mm")
    d.text((320, 525), "Holiday mini-game · whole family", font=font(24, bold=False), fill=INK, anchor="mm")
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=6, border=2)
    qr.add_data(URL); qr.make(fit=True)
    qim = qr.make_image(fill_color=(20,20,20), back_color="white").convert("RGB")
    qs = 280
    qim = qim.resize((qs, qs), Image.NEAREST)
    img.paste(qim, (745, 295))
    d.text((885, 273), "SCAN TO PLAY", font=font(22), fill=RED, anchor="mm")
    return img

def make_back():
    img = Image.new("RGB", (CW, CH), (255,255,255))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((4,4,CW-4,CH-4), radius=24, outline=(150,150,150), width=5)
    # faint line-art of the title card as a coloring page for Max
    art = Image.open(ART).convert("L").point(lambda p: 0 if p < 140 else 255)
    ah = 470
    aw = int(art.width * ah / art.height)
    art = art.resize((aw, ah), Image.LANCZOS)
    lines = Image.new("RGB", (aw, ah), (255,255,255))
    lines.paste((165,165,165), mask=art.point(lambda p: 255 if p == 0 else 0))
    img.paste(lines, ((CW-aw)//2, 90))
    d.text((CW/2, 45), "Color me!", font=font(40), fill=GREEN, anchor="mm")
    d.text((CW/2, CH-28), "then flip me over and scan to play!", font=font(24, bold=False), fill=INK, anchor="mm")
    return img

front, back = make_front(), make_back()
front.save(OUT_F); back.save(OUT_B)
print("saved", OUT_F, OUT_B)

# 8-up letter sheets (2 cols x 4 rows — roomy margins so home printers don't cut cards off)
S, H = 2550, 3300
sx = (S - 2*CW - 60)//2
gap = 60
sy = (H - (4*CH + 3*gap))//2
sheet_f = Image.new("RGB", (S, H), (255,255,255))
sheet_b = Image.new("RGB", (S, H), (255,255,255))
for r in range(4):
    for c in range(2):
        x = sx + c*(CW+gap); y = sy + r*(CH+gap)
        sheet_f.paste(front, (x, y)); sheet_b.paste(back, (x, y))
sheet_f.save(SHEET_F); sheet_b.save(SHEET_B)
print("saved sheets", sheet_f.size)
