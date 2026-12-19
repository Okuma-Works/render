"""Outlines of the four countries, each fitted to a floor plate.  python3 shapes.py countries.geojson shapes.json"""
import json, math, sys
from shapely.geometry import shape, box
from shapely.affinity import scale, translate
F = {f["properties"]["ADM0_A3"]: shape(f["geometry"]) for f in json.load(open(sys.argv[1], encoding="utf-8"))["features"]}
out = {}
for name, iso, window in (("cabos", "MEX", (-118, 14, -86, 33)), ("lisbon", "PRT", (-10, 36.8, -6, 42.3)), ("sydney", "AUS", (112, -44, 154, -10)), ("usa", "USA", (-125, 24, -66, 50))):
    g = F[iso].intersection(box(*window)); x0, y0, x1, y1 = g.bounds
    g = scale(g, math.cos(math.radians((y0 + y1) / 2)), 1, origin=(0, 0)); x0, y0, x1, y1 = g.bounds
    k = min(19 / (x1 - x0), 21 / (y1 - y0)); g = scale(translate(g, -(x0 + x1) / 2, -(y0 + y1) / 2), k, k, origin=(0, 0)).simplify(.03)
    out[name] = [[[round(a, 3), round(b, 3)] for a, b in p.exterior.coords[:-1]] for p in (g.geoms if hasattr(g, "geoms") else [g]) if p.area > .15]
json.dump(out, open(sys.argv[2], "w")); print({k: len(v) for k, v in out.items()})
