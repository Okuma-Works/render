"""Glow, navy ground, grain and type over the raw frame.  python3 finish.py <shot> <out>"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SHOT, OUT = sys.argv[1:3]
W, H = 1080, 1920
raw = np.asarray(Image.open(f"{OUT}/raw.png").convert("RGB")).astype(np.float32) / 255
A = json.load(open(f"{OUT}/anchors.json"))

def blur(a, r):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
rad = np.sqrt(((xx - W / 2) / (W * .75)) ** 2 + ((yy - H * .52) / (H * .56)) ** 2)
t = np.clip(1 - rad, 0, 1)[..., None] ** 1.3
ground = np.array([7, 12, 21], np.float32) / 255 * (1 - t) + np.array([24, 40, 66], np.float32) / 255 * t
hot = np.clip(raw - .35, 0, 1) / .65
glow = .40 * blur(hot, 5) + .30 * blur(hot, 20) + .22 * blur(raw, 70)
img = 1 - (1 - ground) * (1 - np.clip(raw * 1.06, 0, 1)) * (1 - np.clip(glow, 0, 1))
top = np.clip(1 - yy / 420, 0, 1)[..., None] * .55                       # keeps the headline readable
img *= 1 - top
img += np.random.default_rng(3).normal(0, .009, (H, W, 1))
im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
d = ImageDraw.Draw(im)

CREAM, RED, SOFT = "#F6EFE0", "#FF6A3C", "#9DB3CC"
def face(size, wdth=62, wght=850):
    f = ImageFont.truetype("Archivo.ttf", size)
    axes = f.get_variation_axes()
    vals = [wdth if a["maximum"] <= 200 else wght for a in axes]
    f.set_variation_by_axes(vals); return f
def mono(size):
    f = ImageFont.truetype("Mono.ttf", size); f.set_variation_by_axes([500]); return f
def words(parts, y, size, x=None, anchor="center"):
    f = face(size); w = sum(d.textlength(s, font=f) for s, _ in parts)
    x = (W - w) / 2 if anchor == "center" else x
    for s, c in parts: d.text((x, y), s, font=f, fill=c, anchor="ls"); x += d.textlength(s, font=f)
def tag(s, x, y, c=SOFT, size=24, anchor="ls"):
    f = mono(size); gap = 2.5
    w = sum(d.textlength(ch, font=f) + gap for ch in s)
    x = x - w / 2 if anchor == "ms" else x - w if anchor == "rs" else x
    for ch in s: d.text((x, y), ch, font=f, fill=c, anchor="ls"); x += d.textlength(ch, font=f) + gap
def frame(src): tag(src, 84, 206, SOFT, 20); tag("@FOREIGNYIELD", W - 84, 206, SOFT, 20, "rs")

if SHOT == "hook":
    frame("CONSTITUTION ART. 27")
    words([("ONLY ONE ", CREAM), ("GETS THE TITLE", RED)], 316, 104)
    tag("MEXICAN BUYER", 84, A["top"][1] + 112, CREAM, 28); tag("FOREIGN BUYER", 84, A["bottom"][1] + 112, RED, 28)
elif SHOT == "house":
    frame("FOREIGN INVESTMENT LAW ART. 12")
    words([("THE RENT ", CREAM), ("IS YOURS", RED)], 316, 112)
    tag("THE TITLE IS NOT", W / 2, 1700, RED, 32, "ms")
elif SHOT == "strip":
    frame("CONSTITUTION ART. 27")
    words([("50 KM ", RED), ("FROM THE BEACH", CREAM)], 316, 104)
    words([("100", RED), (" KM", RED)], A["border"][1] - 88, 84, A["border"][0] - 70, "l"); tag("FROM THE BORDER", A["border"][0] - 68, A["border"][1] - 50, SOFT, 22)
    tag("INLAND: YOU CAN HOLD TITLE, WITH A PERMIT", W / 2, 1600, CREAM, 26, "ms"); tag("IN THE RED STRIP: NEVER DIRECTLY", W / 2, 1650, RED, 26, "ms")
    tag("STRIP DRAWN FROM THE COASTLINE, INDICATIVE", W / 2, 1712, SOFT, 18, "ms")
elif SHOT == "vault":
    frame("FOREIGN INVESTMENT LAW ART. 11-13")
    words([("THE BANK ", RED), ("HOLDS THE TITLE", CREAM)], 316, 104)
    words([("50", CREAM)], 1690, 190, 96, "l"); tag("YEARS AT MOST,", 300, 1642, SOFT, 24); tag("THEN YOU CAN ASK AGAIN", 300, 1682, SOFT, 24)
elif SHOT == "whatif":
    frame("ONE BLOCK = US$5,000")
    words([("SAME ", CREAM), ("$500,000", RED), (" HOUSE", CREAM)], 316, 108)
    for k, name, amt, note, c in (("cabos", "LOS CABOS", "ABOUT $15,000", "TO BUY", CREAM), ("lisbon", "PORTUGAL", "$41,500", "TO BUY", CREAM), ("sydney", "SYDNEY, NEW BUILD", "ABOUT $73,900", "TO BUY", CREAM), ("usa", "UNITED STATES", "$75,000", "HELD BACK WHEN YOU SELL", RED)):
        x, y = A[k]; words([(amt, c)], y - 26, 74, x, "l"); tag(note, x, y - 104, SOFT, 20)
        tag(name, A[k + "_h"][0], A[k + "_h"][1] + 40, SOFT, 22)
im.save(f"{OUT}/{SHOT}.jpg", quality=93)
print("finished", SHOT)
