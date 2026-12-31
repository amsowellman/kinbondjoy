#!/usr/bin/env python3
"""Doodle Alive 5x7 / 7x5 table ad with QR — PDF output. Reprint = change ORIENTATION/ART constants.

Layout notes (2026-12-30 restyle, owner feedback):
- white background for easy printing; warm ember palette to match the lantern-fox site theme
- 7x5 has its own two-column layout: copy + questions left, QR card + fox art right;
  big easy-to-read type (owner: better use of white space, bigger fonts)
- website URL printed under the QR so it is readable without scanning
"""
import qrcode, cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

DPI = 300
SIZES = {"portrait": (1500, 2100), "landscape": (2100, 1500)}
FDIR = "/usr/share/fonts/truetype/dejavu/"
QR_URL = "https://kinbondjoy.pw/media/doodle-alive/events.html"
SITE_URL = "kinbondjoy.pw"

EMBER = (224, 98, 61)      # site accent — warm orange to match the lantern fox
EMBER_DARK = (178, 68, 33)
ACCENT = (255, 207, 63)
INK = (30, 20, 60)


def F(name, size):
    return ImageFont.truetype(FDIR + name, size)


def qr_image(size):
    qobj = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=10, border=2)
    qobj.add_data(QR_URL)
    qobj.make(fit=True)
    qr = qobj.make_image(fill_color=(20, 20, 20), back_color=(255, 255, 255)).convert("RGB")
    return qr.resize((size, size), Image.NEAREST)


COPY_LINES = [
    ("head", "Come create our own game together!", (219, 120, 30)),
    ("body", "Your drawings become storybook characters", INK),
    ("body", "with voices - and star in a mini game!", INK),
    ("gap", "", ""),
    ("head", "Bring your own tablet(s)!", (42, 157, 58)),
    ("body", "Or borrow one of ours.", INK),
    ("gap", "", ""),
    ("head", "No sign-up needed -", (61, 90, 241)),
    ("head", "just bring your imagination!", (61, 90, 241)),
]
FOOT = "Questions? Just ask Steve or Jessica!"


def draw_copy(d, x, y, head_f, body_f, gap):
    for kind, txt, col in COPY_LINES:
        if kind == "gap":
            y += gap
            continue
        f = head_f if kind == "head" else body_f
        d.text((x, y), txt, font=f, fill=col)
        y += int(f.size * 1.3)
    return y


def compose(orientation, art_path, out_png, out_pdf):
    W, H = SIZES[orientation]
    cv = Image.new("RGB", (W, H), (255, 255, 255))
    d = ImageDraw.Draw(cv)

    if orientation == "portrait":
        title_f = F("DejaVuSans-Bold.ttf", 120)
        sub_f = F("DejaVuSans-Bold.ttf", 66)
        badge_f = F("DejaVuSans-Bold.ttf", 62)
        head_f = F("DejaVuSans-Bold.ttf", 52)
        body_f = F("DejaVuSans.ttf", 40)
        small_f = F("DejaVuSans.ttf", 34)
        url_f = F("DejaVuSans-Bold.ttf", 40)
        margin = 70

        hdr_h = 210
        d.rectangle([0, 0, W, hdr_h], fill=EMBER)
        d.rectangle([0, hdr_h - 10, W, hdr_h], fill=EMBER_DARK)
        d.text(((W - d.textlength("DOODLE ALIVE!", font=title_f)) / 2, 14), "DOODLE ALIVE!", font=title_f, fill=(255, 255, 255))
        d.text(((W - d.textlength("Game-Making Party!", font=sub_f)) / 2, 136), "Game-Making Party!", font=sub_f, fill=ACCENT)

        y = hdr_h + 40
        badge = "TODAY  •  4 - 6 PM"
        bw = d.textlength(badge, font=badge_f)
        d.rounded_rectangle([margin, y, margin + bw + 60, y + 96], radius=48, fill=ACCENT, outline=(122, 77, 0), width=5)
        d.text((margin + 30, y + 14), badge, font=badge_f, fill=(74, 43, 0))
        y += 150

        y = draw_copy(d, margin, y, head_f, body_f, 28)

        qsize = 420
        qr = qr_image(qsize)
        qx = W - qsize - margin
        qy = H - qsize - 260
        d.rounded_rectangle([qx - 26, qy - 70, qx + qsize + 26, qy + qsize + 110], radius=24,
                            fill=(255, 255, 255), outline=EMBER, width=6)
        cap = "Scan to join the fun!"
        cw = d.textlength(cap, font=small_f)
        d.text((qx + (qsize - cw) / 2, qy - 58), cap, font=small_f, fill=EMBER_DARK)
        cv.paste(qr, (qx, qy))
        uw = d.textlength(SITE_URL, font=url_f)
        d.text((qx + (qsize - uw) / 2, qy + qsize + 38), SITE_URL, font=url_f, fill=EMBER_DARK)

        art = Image.open(art_path).convert("RGB")
        aw = min(art.width, qx - margin - 40)   # art may grow to the full left column width
        art = art.resize((aw, int(art.height * aw / art.width)), Image.LANCZOS)
        ay = max(y + 40, H - 130 - art.height)
        cv.paste(art, (margin, ay))

        fw = d.textlength(FOOT, font=small_f)
        d.text(((W - fw) / 2, H - 84), FOOT, font=small_f, fill=(110, 100, 140))
    else:
        # 7x5 landscape: two columns — copy + questions left, QR card + fox art right.
        title_f = F("DejaVuSans-Bold.ttf", 150)
        sub_f = F("DejaVuSans-Bold.ttf", 80)
        badge_f = F("DejaVuSans-Bold.ttf", 64)
        head_f = F("DejaVuSans-Bold.ttf", 60)
        body_f = F("DejaVuSans.ttf", 50)
        cap_f = F("DejaVuSans.ttf", 44)
        url_f = F("DejaVuSans-Bold.ttf", 56)
        foot_f = F("DejaVuSans.ttf", 44)

        hdr_h = 280
        d.rectangle([0, 0, W, hdr_h], fill=EMBER)
        d.rectangle([0, hdr_h - 14, W, hdr_h], fill=EMBER_DARK)
        d.text(((W - d.textlength("DOODLE ALIVE!", font=title_f)) / 2, 18), "DOODLE ALIVE!", font=title_f, fill=(255, 255, 255))
        d.text(((W - d.textlength("Game-Making Party!", font=sub_f)) / 2, hdr_h - 100), "Game-Making Party!", font=sub_f, fill=ACCENT)

        LEFT_X = 90
        RX0, RX1 = 1400, 1980   # right column (QR card + fox art)

        y = 340
        badge = "TODAY  •  4 - 6 PM"
        bw = d.textlength(badge, font=badge_f)
        d.rounded_rectangle([LEFT_X, y, LEFT_X + bw + 64, y + 110], radius=55, fill=ACCENT, outline=(122, 77, 0), width=6)
        d.text((LEFT_X + 32, y + 14), badge, font=badge_f, fill=(74, 43, 0))

        draw_copy(d, LEFT_X, 520, head_f, body_f, 20)

        d.text((LEFT_X, 1240), FOOT, font=foot_f, fill=(110, 100, 140))

        # right column: QR card with caption above and URL below (both inside the card)
        qsize = 440
        qr = qr_image(qsize)
        cx = RX0 + (RX1 - RX0 - qsize) // 2
        d.rounded_rectangle([RX0, 330, RX1, 1010], radius=28,
                            fill=(255, 255, 255), outline=EMBER, width=7)
        cap = "Scan to join the fun!"
        cw = d.textlength(cap, font=cap_f)
        d.text((RX0 + (RX1 - RX0 - cw) / 2, 366), cap, font=cap_f, fill=EMBER_DARK)
        cv.paste(qr, (cx, 440))
        uw = d.textlength(SITE_URL, font=url_f)
        d.text((RX0 + (RX1 - RX0 - uw) / 2, 920), SITE_URL, font=url_f, fill=EMBER_DARK)

        # fox art beneath the QR card
        art = Image.open(art_path).convert("RGB")
        band_h = 1400 - 1060
        aw = min(band_h, RX1 - RX0 - 40)
        art = art.resize((aw, int(art.height * aw / art.width)), Image.LANCZOS)
        ax = RX0 + (RX1 - RX0 - art.width) // 2
        cv.paste(art, (ax, 1400 - art.height))

    cv.save(out_png)
    cv.save(out_pdf, "PDF", resolution=DPI)
    img = cv2.imread(out_png)
    decoded, *_ = cv2.QRCodeDetector().detectAndDecode(img)
    print(orientation, "QR:", decoded == QR_URL, "pdf:", out_pdf)


ART_FOX = "/home/wing-rider/kinbondjoy-work/media/doodle-alive/fox.png"
compose("portrait", ART_FOX, "doodle-alive-5x7-portrait.png", "doodle-alive-5x7-portrait.pdf")
compose("landscape", ART_FOX, "doodle-alive-5x7-landscape.png", "doodle-alive-5x7-landscape.pdf")
