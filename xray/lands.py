"""Cuts the countries a film needs out of Natural Earth.  python3 lands.py <countries.geojson> <film.json>
A country shot: {"country": "MEX", "zone": {"coast_km": 50, "border_km": 100}} (zone only where a source states one), pins as
[{"do": "pin", "place": "Tulum", "lonlat": [-87.46, 20.21]}]. Writes "lands" into film.json: the widest side is 26 units."""
import json, math, sys
from shapely.geometry import Point, box, shape
from shapely.ops import transform, unary_union

film = json.load(open(sys.argv[2], encoding="utf-8"))
shots = [s for s in film["shots"] if s["set"] == "country"]
if shots:
    feats = {f["properties"]["ADM0_A3"]: shape(f["geometry"]).buffer(0) for f in json.load(open(sys.argv[1], encoding="utf-8"))["features"]}
film["lands"] = {}
for s in shots:
    code = s["country"]
    if code not in feats: raise SystemExit(f"no country {code} in Natural Earth (three letters, as in MEX, PRT, THA)")
    parts = sorted(getattr(feats[code], "geoms", [feats[code]]), key=lambda p: -p.area); pins = [a for a in s["acts"] if a["do"] == "pin"]
    keep = [p for p in parts if p.distance(parts[0]) < 4 + math.sqrt(parts[0].area) * .6 or any(p.distance(Point(a["lonlat"])) < .3 for a in pins)]    # far islands leave the rest too small to read
    land = unary_union(keep); x0, y0, x1, y1 = land.bounds; lon0, lat0 = math.radians((x0 + x1) / 2), math.radians((y0 + y1) / 2)
    def laea(x, y, z=None):
        X, Y = [], []
        for lo, la in zip(x, y):
            lo, la = math.radians(lo), math.radians(la); k = math.sqrt(2 / max(1e-9, 1 + math.sin(lat0) * math.sin(la) + math.cos(lat0) * math.cos(la) * math.cos(lo - lon0)))
            X.append(6371 * k * math.cos(la) * math.sin(lo - lon0)); Y.append(6371 * k * (math.cos(lat0) * math.sin(la) - math.sin(lat0) * math.cos(la) * math.cos(lo - lon0)))
        return X, Y
    w = max(x1 - x0, y1 - y0); near = box(x0 - w * 1.5, max(-84, y0 - w * 1.5), x1 + w * 1.5, min(84, y1 + w * 1.5))
    me = transform(laea, land.segmentize(.5)).buffer(0)
    around = [g.intersection(near) for k, g in feats.items() if k != code and g.intersects(near)]
    others = unary_union([transform(laea, g.segmentize(.5)).buffer(0) for g in around if not g.is_empty]) if around else Point(0, 0).buffer(0)
    a0, b0, a1, b1 = me.bounds; size = max(a1 - a0, (b1 - b0) * .86); u = 26 / size; cx, cy = (a0 + a1) / 2, (b0 + b1) / 2
    zone = None; z = s.get("zone") or {}
    if z:
        near_border = others.buffer(size * .002); border = me.boundary.intersection(near_border); coast = me.boundary.difference(near_border)
        zone = me.intersection(unary_union([coast.buffer(z.get("coast_km", 0) or .001), border.buffer(z.get("border_km", 0) or .001)]))
    elif any(a["do"] == "zone" for a in s["acts"]): raise SystemExit("a zone act needs the shot's zone: {coast_km, border_km}")
    def polys(g, tol, least):
        out = []
        for p in getattr(g.simplify(tol / u), "geoms", [g.simplify(tol / u)]):
            if p.geom_type == "Polygon" and p.area * u * u > least:
                out.append([[[round((x - cx) * u, 3), round((y - cy) * u, 3)] for x, y in r.coords[:-1]] for r in [p.exterior, *[i for i in p.interiors if i.length * u > .8]]])
        return out
    P = {}
    for a in pins: X, Y = laea([a["lonlat"][0]], [a["lonlat"][1]]); P[a["place"]] = [round((X[0] - cx) * u, 3), round((Y[0] - cy) * u, 3)]
    film["lands"][code] = {"inner": polys(me.difference(zone) if zone else me, .05, .03), "zone": polys(zone, .05, .03) if zone else [], "others": polys(others, .12, .4), "pins": P}
    print(code, "pieces", len(film["lands"][code]["inner"]), "neighbours", len(film["lands"][code]["others"]), "pins", P)
json.dump(film, open(sys.argv[2], "w", encoding="utf-8"))
