"""What if 01: the same US$500,000 house in four countries. One block is US$5,000: a hundred of them are the price, the red ones are
what the country takes. Times are the voice's own (alignment.json), in seconds."""
import json, math
from kit import *

END = 57.0
BX, BY, BZ = 2.3, 1.9, 1.2                                  # one block
TOP = 4 * BZ                                                # the price: five by five, four high
TW = (8.9, -2.6)                                            # where the tower of taxes stands
NAMES = ["cabos", "lisbon", "sydney", "usa"]
AT = [(-9.4, 0, 0), (9.4, 0, 0), (-9.4, 0, -21.0), (9.4, 0, -21.0)]
# (from second, seconds it takes, blocks after it). Portugal 7.5% and 0.8%; Sydney 9% + duty 3.74 + fee 2.03
GROW = [[(11.35, .75, 3.0)], [(16.0, 1.0, 7.5), (17.75, .4, 8.3)], [(21.7, 1.0, 9.0), (23.75, .6, 12.74), (25.45, .6, 14.77)], []]
S = {}

def block(d, z=0.0, red=False):
    d.box((-BX / 2 + .06, -BY / 2 + .06, z + .05), (BX / 2 - .06, BY / 2 - .06, z + BZ - .05), xray(SHOAL if not red else RED, .20 if not red else .34, .25, 1.6), line(INK if not red else RED, .85 if not red else 1), .026)

def cottage(name, parent):
    """An existing home: gabled, with a chimney and a verandah."""
    g = Group(name, parent); d = Pen(g); wall, ed, th = xray(SHOAL, .16, .2, 2), line(INK, .95), line(INK, .45)
    d.box((-5, -3.4, 0), (5, 3.4, 3.1), wall, ed, .03)
    r = [(-5.5, -3.9, 3.0), (5.5, -3.9, 3.0), (5.5, 3.9, 3.0), (-5.5, 3.9, 3.0), (-5.5, 0, 6.0), (5.5, 0, 6.0)]
    d.mesh(r, [(0, 1, 5, 4), (3, 2, 5, 4), (0, 4, 3), (1, 2, 5)], xray(STEEL, .16, .2, 2)); d.path([r[0], r[1], r[2], r[3]], .03, ed, True); d.path([r[4], r[5]], .03, ed)
    for a, b in ((0, 4), (3, 4), (1, 5), (2, 5)): d.path([r[a], r[b]], .03, ed)
    for i in range(1, 22): x = -5.5 + 11 * i / 22; d.path([(x, -3.9, 3.0), (x, 0, 6.0)], .010, th)
    d.box((2.6, .6, 4.4), (3.7, 1.7, 7.3), xray(STEEL, .2, .2, 2), ed, .025)
    for x in (-3.9, 2.3): 
        d.box((x, -3.46, .9), (x + 1.6, -3.4, 2.4), xray(INK, .16, 0, 1), ed, .02); d.path([(x + .8, -3.48, .9), (x + .8, -3.48, 2.4)], .014, ed); d.path([(x, -3.48, 1.65), (x + 1.6, -3.48, 1.65)], .014, ed)
    d.box((-.6, -3.46, 0), (.6, -3.4, 2.3), xray(INK, .3, 0, 1), ed, .02)
    for x in (-5, -2.5, 0, 2.5, 5): d.path([(x, -5.0, 0), (x, -5.0, 2.5)], .05, xray(STEEL, .2, .7, 1.5))
    d.mesh([(-5.4, -5.2, 2.5), (5.4, -5.2, 2.5), (5.4, -3.4, 3.0), (-5.4, -3.4, 3.0)], [(0, 1, 2, 3)], xray(STEEL, .16, 0, 1)); d.path([(-5.4, -5.2, 2.5), (5.4, -5.2, 2.5), (5.4, -3.4, 3.0), (-5.4, -3.4, 3.0)], .026, ed, True)
    d.done(); return g

def build():
    S["u"] = [Group("U%d" % i) for i in range(4)]
    S["floor"], S["slots"], S["pal"], S["base"], S["house"], S["tower"] = [], [], [], [], [], []
    for i, n in enumerate(NAMES):
        u = S["u"][i].put(AT[i])
        g = Group("floor" + n, u); d = Pen(g); x0, y0, x1, y1 = -9.6, -6.6, 10.8, 6.0                  # a survey pad, ticked every block
        d.mesh([(x0, y0, -.06), (x1, y0, -.06), (x1, y1, -.06), (x0, y1, -.06)], [(0, 1, 2, 3)], xray(LAND, .7, 0, 1)); d.path([(x0, y0, -.05), (x1, y0, -.05), (x1, y1, -.05), (x0, y1, -.05)], .03, line(INK, .7), True)
        for k in range(1, 9): d.path([(x0 + k * BX, y0, -.04), (x0 + k * BX, y0 + .5, -.04)], .02, line(INK, .6)); d.path([(x0 + k * BX, y1, -.04), (x0 + k * BX, y1 - .5, -.04)], .02, line(INK, .4))
        d.done(); S["floor"].append(g)
        if i == 0:
            p = Group("pal0", u); d = Pen(p); palm(d, -8.3, -4.5, 0, 6.4, .7, 4); palm(d, -7.6, 2.5, 0, 5.0, -.5, 5); d.done()
            s = Group("slot0", u); d = Pen(s); x, y = TW
            for a, b in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                for z, n_ in ((.04, 5), (15 * BZ, 5)): d.dash((x + a[0] * BX / 2, y + a[1] * BY / 2, z), (x + b[0] * BX / 2, y + b[1] * BY / 2, z), n_, .030, line(INK, .8))
                d.dash((x + a[0] * BX / 2, y + a[1] * BY / 2, 0), (x + a[0] * BX / 2, y + a[1] * BY / 2, 15 * BZ), 26, .026, line(INK, .75))
            for k in range(1, 15): d.path([(x - BX / 2, y - BY / 2, k * BZ), (x - BX / 2 + (.75 if k % 5 == 0 else .34), y - BY / 2, k * BZ)], .022, line(INK, .75))
            d.done()
        else: p, s = S["pal"][0].clone(f"pal{i}", u), S["slots"][0].clone(f"slot{i}", u)
        S["pal"].append(p); S["slots"].append(s)
        # the price. The fifteen that the United States holds back are pieces of their own
        mine = [(c, 0, l) for l in (3, 2, 1) for c in range(5)]
        g = Group("base" + n, u); d = Pen(g)
        for l in range(4):
            for c in range(5):
                for r in range(5):
                    if i == 3 and (c, r, l) in mine: continue
                    x, y = (c - 2) * BX, (r - 2) * BY
                    e = Pen(g, d.p(x, y, l * BZ)); e.lines = d.lines
                    if r == 0 or c == 4 or l == 3 or (i == 3 and r == 1): block(e)
                    else: e.box((-BX / 2 + .06, -BY / 2 + .06, .05), (BX / 2 - .06, BY / 2 - .06, BZ - .05), None, line(INK, .22), .014)
        d.done(); S["base"].append(g)
        if i == 0: S["house"].append(house("H0", u, deep=False, pool=False, palms=False, people=False))
        else: S["house"].append({k: v.clone(f"H{i}.{k}", u) for k, v in S["house"][0].items()})
        for v in S["house"][i].values(): v.put((0, .4, TOP + .3), .93)
        if i == 0: pr = Group("proto"); d = Pen(pr); block(d, 0, True); d.done()
        S["tower"].append([pr.clone(f"tax{i}.{j}", u) for j in range(15)])
    S["held"] = []
    pk = Group("protoink"); d = Pen(pk); block(d); d.done()
    for j, (c, r, l) in enumerate(mine):
        g = pk.clone(f"held{j}", S["u"][3]); S["held"].append((g, ((c - 2) * BX, (r - 2) * BY, l * BZ)))
    S["old"] = cottage("old", S["u"][2]); S["old"].put((0, .5, TOP + .05), .98)
    S["bar"] = Group("bar", S["u"][2]); d = Pen(S["bar"])
    for a, b in (((-5.2, -.5, TOP + .2), (5.2, -.5, TOP + 6.6)), ((5.2, -.5, TOP + .2), (-5.2, -.5, TOP + 6.6))): d.path([a, b], .13, line(RED, 1, .2))
    d.done()
    S["holes"] = Group("holes", S["u"][3]); d = Pen(S["holes"])       # where the fifteen were
    for c, r, l in mine:
        x, z = (c - 2) * BX, l * BZ; y = -2.5 * BY + .06; a, b = BX / 2 - .1, BZ - .1
        for p0, p1 in (((x - a, z + .1), (x + a, z + .1)), ((x + a, z + .1), (x + a, z + b)), ((x + a, z + b), (x - a, z + b)), ((x - a, z + b), (x - a, z + .1))): d.dash((p0[0], y, p0[1]), (p1[0], y, p1[1]), 4 if p0[1] == p1[1] else 3, .035, line(RED, 1, .2))
    d.done()
    S["price"] = Group("price", S["u"][3]); d = Pen(S["price"]); x, y = 2.5 * BX + .12, 2.5 * BY + .12; d.box((-x, -y, 0), (x, y, TOP + .1), None, line(RED, 1, .2), .075); d.done()

def height(i, t):
    h = 0.0
    for a, dur, to in GROW[i]:
        if t <= a: break
        h = mix(h, to, clamp((t - a) / dur))
    return h
def arrival(i, j):
    h = 0.0
    for a, dur, to in GROW[i]:
        if to > j: return a + dur * max(0, (j - h)) / (to - h)
        h = to
    return None

def cams():
    def at(i, dist, az, el, dx=.6, z=8.6): return ((AT[i][0] + dx, -1, AT[i][2] + z - 1.5), dist + 3.5, az, el)
    all_ = (0.8, 0, -3.4)
    k = [(-.5, all_, 147, 15, 13), (0, all_, 147, 15, 13), (3.0, all_, 144, 18, 13), (6.2, all_, 143, 21, 13), (8.3, *at(0, 79, 24, 13)), (11.0, *at(0, 73, 27, 12)), (12.9, *at(0, 71, 30, 12)),
         (14.3, *at(1, 78, 22, 13)), (18.3, *at(1, 72, 28, 12)), (20.2, *at(1, 72, 30, 12)), (21.6, *at(2, 78, 20, 13)), (25.5, *at(2, 72, 25, 12)), (28.6, *at(2, 70, 28, 12)), (30.8, *at(2, 69, 24, 11, 0, 8.4)), (34.7, *at(2, 67, 30, 11, 0, 8.4)),
         (36.3, *at(3, 80, 18, 13, .6, 9.2)), (40.5, *at(3, 70, 24, 13)), (44.0, *at(3, 71, 29, 14)), (46.6, *at(3, 70, 31, 14, .2, 8.8)), (49.9, *at(3, 72, 33, 12)), (51.7, all_, 147, 22, 13), (55.0, all_, 149, 18, 13), (END + .1, all_, 147, 15, 13)]
    return Path(k)
CAM = None

def update(t):
    global CAM
    CAM = CAM or cams()
    wide = max(1 - on(t, 7.3, .9, io), on(t, 50.3, .9, io))
    edges = [(7.3, 13.9), (13.1, 21.3), (20.5, 36.0), (34.9, 51.6)]
    reset = io((t - (END - .75)) / .6)                      # the towers empty, and the first frame is back
    for i in range(4):
        f = max(wide, span(t, *edges[i], .7, .7)); f = mix(0, 1, f)
        S["floor"][i].gain = S["pal"][i].gain = S["base"][i].gain = f
        pop = 1 + .05 * sum(math.exp(-((t - a) / .16) ** 2) for a in [2.75 + .42 * i])     # the same house, one, two, three, four
        S["base"][i].put(size=pop)
        for g in S["house"][i].values(): g.gain = f
        S["slots"][i].gain = f * (mix(.6, .95, wide) + .3 * math.exp(-((t - 6.3 - .12 * i) / .3) ** 2))
        for j, g in enumerate(S["tower"][i]):
            a = arrival(i, j)
            if a is None: g.gain = 0; continue
            h = clamp(height(i, t) - j); q = on(t, a - .22, .30, lambda x: clamp(x) ** 2)
            g.gain = f * (1 if t > a - .22 else 0) * clamp((t - a + .22) / .1) * (1 - reset)
            g.put((TW[0], TW[1], j * BZ + (1 - q) * 5 + reset * 2), (1, 1, max(.02, h if t > a else min(1, (GROW[i][-1][2] - j)))))
    # Sydney: an existing home instead, and it is barred
    o = span(t, 30.1, 35.0, .5, .5); S["old"].gain = o * mix(0, 1, span(t, *edges[2], .7, .7))
    for g in [*S["house"][2].values(), *S["tower"][2], S["slots"][2]]: g.gain *= 1 - o * 1
    S["bar"].gain = span(t, 31.65, 35.0, .1, .4); S["bar"].drawn = clamp((t - 31.65) / .35, .001, 1)
    # the United States: the blocks come out of the price itself
    f = mix(0, 1, max(wide, span(t, *edges[3], .7, .7)))
    for j, (g, (x, y, z)) in enumerate(S["held"]):
        a = 40.85 + j * .085; k = io((t - a) / .75) * (1 - reset); g.gain = f; g.red = on(t, a - .15, .3) * (1 - reset)
        g.put((mix(x, TW[0], k), mix(y, TW[1], k) - 3.0 * math.sin(math.pi * k), mix(z, j * BZ, k) + 2.0 * math.sin(math.pi * k)))
    S["price"].gain = span(t, 45.75, 47.6, .15, .5) * (.65 + .35 * math.cos((t - 45.9) * 9))
    S["holes"].gain = span(t, 41.9, END - .7, .8, .4) * max(wide, span(t, *edges[3], .7, .7))
    tgt, dist, az, el = CAM.at(t)
    tr = {}
    for i in range(4):
        x, y, z = AT[i]; h = height(i, t) if i < 3 else 15 * io((t - 41.3) / 1.4)
        tr[f"top{i}"] = (x + TW[0], y + TW[1] - BY / 2, z + max(h, 0) * BZ); tr[f"cap{i}"] = (x + TW[0], y + TW[1], z + 15 * BZ); tr[f"name{i}"] = (x - 5.75, y - 4.75, z - .5); tr[f"foot{i}"] = (x + TW[0], y + TW[1] - BY / 2, z)
    for n, h in (("s0", 4.5), ("s1", 10.9), ("s2", 13.8)): tr[n] = (AT[2][0] + TW[0] - BX / 2, TW[1] - BY / 2, AT[2][2] + h * BZ)
    tr["s3"] = (AT[3][0] + TW[0] - BX / 2, TW[1] - BY / 2, AT[3][2] + 10.5 * BZ)
    for i in range(4): tr[f"pod{i}"] = (AT[i][0], -4.75, AT[i][2] + TOP * .42)
    tr["base0"] = (AT[0][0] - 4.5, -4.75, 4.2)
    tr["price"] = (AT[3][0], -4.75, AT[3][2] + TOP * .5); tr["old"] = (AT[2][0], -5.6, AT[2][2] + TOP + 7.6)
    return (tgt, dist, az + .4 * math.sin(t * .8), el), tr
