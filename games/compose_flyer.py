#!/usr/bin/env python3
"""Doodle Alive game-making party — 8.5x11 LANDSCAPE flyer (3300x2550 @ 300dpi) with QR."""
import qrcode, cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

# ---- constants (reprint = change these) ----
W, H = 3300, 2550            # 11 x 8.5 in landscape @ 300dpi
ART = "/home/wing-rider/kinbondjoy-work/games/flyer-art/s2_monster_party.png"
OUT = "/home/wing-rider/kinbondjoy-work/games/doodle-alive-flyer-draft.png"
QR_URL = "https://kinbondjoy.pw/media/doodle-alive/events.html"
FDIR = "/usr/share/fonts/truetype/dejavu/"
TITLE_F = ImageFont.truetype(FDIR + "DejaVuSans-Bold.ttf", 190)
SUB_F = ImageFont.truetype(FDIR + "DejaVuSans-Bold.ttf", 110)
HEAD_F = ImageFont.truetype(FDIR + "DejaVuSans-Bold.ttf", 84)
BODY_F = ImageFont.truetype(FDIR + "DejaVuSans.ttf", 68)
SMALL_F = ImageFont.truetype(FDIR + "DejaVuSans.ttf", 54)
BADGE_F = ImageFont.truetype(FDIR + "DejaVuSans-Bold.ttf", 96)

PURPLE = (36, 26, 82)
ACCENT = (255, 207, 63)
INK = (30, 20, 60)

canvas = Image.new("RGB", (W, H), (255, 255, 255))
d = ImageDraw.Draw(canvas)

# ---- header band ----
d.rectangle([0, 0, W, 300], fill=PURPLE)
t = "DOODLE ALIVE!"
tw = d.textlength(t, font=TITLE_F)
d.text(((W - tw) / 2, 30), t, font=TITLE_F, fill=(255, 255, 255))
t2 = "Game-Making Party!"
tw2 = d.textlength(t2, font=SUB_F)
d.text(((W - tw2) / 2, 195), t2, font=SUB_F, fill=ACCENT)

# ---- TODAY badge ----
badge = "TODAY  •  4 - 6 PM"
bw = d.textlength(badge, font=BADGE_F)
bx, by = 200, 400
d.rounded_rectangle([bx, by, bx + bw + 90, by + 150], radius=75, fill=ACCENT, outline=(122, 77, 0), width=8)
d.text((bx + 45, by + 22), badge, font=BADGE_F, fill=(74, 43, 0))

# ---- copy block (left column) ----
lines = [
    (HEAD_F, "Come create our own", (219, 120, 30)),
    (HEAD_F, "game together!", (219, 120, 30)),
    (BODY_F, "Explore the Doodle Studio - your drawings", INK),
    (BODY_F, "become storybook characters with voices,", INK),
    (BODY_F, "and even star in a mini game you can play!", INK),
    ("", "", ""),
    (HEAD_F, "Bring your own tablet(s)!", (42, 157, 58)),
    (BODY_F, "Or borrow one of ours.", INK),
    ("", "", ""),
    (HEAD_F, "No sign-up needed -", (61, 90, 241)),
    (HEAD_F, "just bring your imagination!", (61, 90, 241)),
    ("", "", ""),
    (BODY_F, "Doodle it. Voice it. Play it!", (155, 60, 160)),
]
y = 620
for f, txt, col in lines:
    if f == "":
        y += 60
        continue
    d.text((200, y), txt, font=f, fill=col)
    y += int(f.size * 1.5)

# ---- art (right side, white-background doodle art) ----
art = Image.open(ART).convert("RGB")
target_w = 1480
target_h = int(art.height * target_w / art.width)
if target_h > 1400:
    target_h = 1400
    target_w = int(art.width * target_h / art.height)
art = art.resize((target_w, target_h), Image.LANCZOS)
canvas.paste(art, (W - target_w - 120, 380))

# ---- QR on a white rounded card (bottom-left of art zone / bottom center-right) ----
qobj = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=10, border=2)
qobj.add_data(QR_URL)
qobj.make(fit=True)
qr = qobj.make_image(fill_color=(20, 20, 20), back_color=(255, 255, 255)).convert("RGB")
qr = qr.resize((560, 560), Image.NEAREST)
qx, qy = W - 560 - 200, H - 560 - 210
d.rounded_rectangle([qx - 40, qy - 110, qx + 600, qy + 600], radius=40, fill=(255, 255, 255),
                    outline=PURPLE, width=10)
canvas.paste(qr, (qx, qy))
cap = "Scan to open the party page!"
cw = d.textlength(cap, font=SMALL_F)
d.text((qx + (560 - cw) / 2, qy - 85), cap, font=SMALL_F, fill=PURPLE)

# ---- footer note ----
foot = "Questions? Just ask Steve or Jessica!"
fw = d.textlength(foot, font=SMALL_F)
d.text(((W - fw) / 2, H - 130), foot, font=SMALL_F, fill=(110, 100, 140))

canvas.save(OUT)

# ---- QR verification ----
img = cv2.imread(OUT)
decoded, *_ = cv2.QRCodeDetector().detectAndDecode(img)
print("QR decoded:", repr(decoded), "match:", decoded == QR_URL)
print("saved", OUT)
