"""Mexico, split into the restricted strip (50 km from the beaches, 100 km from the land borders) and the rest. Units: 100 km."""
import json, math, sys
from shapely.geometry import shape
from shapely.ops import transform, unary_union
LON0, LAT0, R = math.radians(-102), math.radians(23.5), 6371.0
def laea(x, y, z=None):
    X, Y = [], []
    for lo, la in zip(x, y):
        lo, la = math.radians(lo), math.radians(la)
        k = math.sqrt(2 / (1 + math.sin(LAT0) * math.sin(la) + math.cos(LAT0) * math.cos(la) * math.cos(lo - LON0)))
        X.append(R * k * math.cos(la) * math.sin(lo - LON0))
        Y.append(R * k * (math.cos(LAT0) * math.sin(la) - math.sin(LAT0) * math.cos(la) * math.cos(lo - LON0)))
    return X, Y
c = {f["properties"]["ADM0_A3"]: shape(f["geometry"]) for f in json.load(open(sys.argv[1], encoding="utf-8"))["features"] if f["properties"]["ADM0_A3"] in ("MEX", "USA", "GTM", "BLZ")}
from shapely.geometry import box
near = box(-150, 0, -50, 62)
c = {k: transform(laea, g.intersection(near)).buffer(0) for k, g in c.items()}
mex = c["MEX"]
others = unary_union([g for k, g in c.items() if k != "MEX"])
near_border = others.buffer(4)
border = mex.boundary.intersection(near_border)
coast = mex.boundary.difference(near_border)
strip = mex.intersection(unary_union([coast.buffer(50), border.buffer(100)]))
inner = mex.difference(strip)
def polys(g, tol, least):
    g = g.simplify(tol)
    out = []
    for p in (g.geoms if hasattr(g, "geoms") else [g]):
        if p.geom_type == "Polygon" and p.area > least:
            out.append([[[round(x / 100, 4), round(y / 100, 4)] for x, y in r.coords[:-1]] for r in [p.exterior, *[i for i in p.interiors if i.length > 60]]])
    return out
bord = mex.intersection(border.buffer(100)); shore = mex.intersection(coast.buffer(50)).difference(bord)
place = lambda lon, lat: [round(v[0] / 100, 4) for v in laea([lon], [lat])]
json.dump({"coast": polys(shore, 2, 400), "border": polys(bord, 2, 400), "vallarta": place(-105.245, 20.6771), "inland": place(-102.55, 21.35), "cancun": place(-86.83, 21.17), "north": place(-106.4, 30.9),
           "strip": polys(strip, 2, 400), "inner": polys(inner, 2, 400), "others": polys(others, 6, 2000)}, open(sys.argv[2], "w"))
print("strip share of Mexico: %.0f%%" % (100 * strip.area / mex.area))
