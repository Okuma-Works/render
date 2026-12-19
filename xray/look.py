"""Contact sheets of the drawn frames on chart paper.  python3 look.py <parts> <out>"""
import glob, os, sys
from PIL import Image, ImageDraw
os.makedirs(sys.argv[2], exist_ok=True); films = {}
for f in glob.glob(sys.argv[1] + "/*/*.webp"): films.setdefault(os.path.basename(os.path.dirname(f)).rsplit("-", 1)[0], []).append(f)
for film, fs in films.items():
    fs.sort(key=os.path.basename)
    for s in range(0, len(fs), 24):
        part = fs[s:s + 24]; w, h = 360, 640; im = Image.new("RGB", (6 * (w + 6), ((len(part) + 5) // 6) * (h + 6)), "#1c1c1c")
        for i, f in enumerate(part):
            a = Image.open(f).convert("RGBA"); p = Image.new("RGBA", a.size, "#EEEBE3"); p.alpha_composite(a); p = p.convert("RGB")
            if a.width == 1080 and len(fs) < 40: p.save(f"{sys.argv[2]}/{film}-{os.path.basename(f)[:-5]}.jpg", quality=92)
            q = p.resize((w, h), Image.LANCZOS); d = ImageDraw.Draw(q); n = int(os.path.basename(f)[:-5]); d.text((8, 8), f"{n / 30:.2f}s", fill="#C8401E"); d.line([(0, h * 1396 / 1920), (w, h * 1396 / 1920)], fill="#C8401E")
            im.paste(q, ((i % 6) * (w + 6), (i // 6) * (h + 6)))
        im.save(f"{sys.argv[2]}/{film}-sheet{s // 24}.jpg", quality=86)
