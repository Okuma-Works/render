#!/bin/bash
# draw.sh <film.json> <first> <step> <percent> <frames or ->: draws this machine's share of a story film into out/
set -eo pipefail
D="$HOME/.cache/okuma-blender"; mkdir -p "$D" out; cp "$1" film-now.json; export STORY="$PWD/film-now.json"
if [ ! -x "$D/blender-$VER-linux-x64/blender" ]; then
  curl -fsSL --retry 5 --retry-all-errors -o "$D/b.tar.xz" "https://download.blender.org/release/Blender5.2/blender-$VER-linux-x64.tar.xz"
  tar -xJf "$D/b.tar.xz" -C "$D" && rm "$D/b.tar.xz"
fi
sudo apt-get update -qq || true
sudo apt-get install -y -qq xvfb libegl1 libgl1 libxi6 libxkbcommon0 libxxf86vm1 libxfixes3 libxrender1 libsm6 > /dev/null
pip install -q pillow shapely
if grep -q '"country"' film-now.json; then curl -fsSL --retry 5 --retry-all-errors -o countries.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson; python3 xray/lands.py countries.geojson film-now.json; fi
xvfb-run -a "$D/blender-$VER-linux-x64/blender" -b --factory-startup --python-exit-code 1 --python xray/film.py -- story out "$2" "$3" "$4" 12 "$5" | grep -v "^Fra:\|Saved\|^$\| Time:"
python3 - <<'PY'
import glob, os
from PIL import Image
for f in glob.glob("out/*.png"): Image.open(f).save(f[:-3] + "webp", quality=88, alpha_quality=92, method=4); os.remove(f)
PY
du -sh out
