"""X-ray 01, Mexico: two buyers, one title. Times are the voice's own (alignment.json), in seconds."""
import json, math, random
from kit import *

M = 60.0                                                    # one map unit (100 km) is 60 m of the model
UP = 18.6                                                   # the buyer with the title stands above the other
GAPP, TURN = (-6.6, -11.2, 3.6), math.radians(26)           # where a title hangs, in house metres
END = 57.2
S, MAP = {}, None

def build():
    global MAP
    MAP = json.load(open("strip.json")); ox, oy = MAP["vallarta"]
    S["A"], S["B"] = Group("A"), Group("B"); S["A"].put((0, 0, UP))
    S["hB"] = house("Bh", S["B"]); S["hA"] = {n: g.clone("Ah." + n, S["A"]) for n, g in S["hB"].items()}
    S["plotA"], S["plotB"], S["plotBm"] = plot("plotA", S["A"], True), plot("plotB", S["B"], False), plot("plotBm", S["B"], True)
    def titles(name, parent, kind):
        g = Group(name, parent); d = Pen(g); (deed if kind == "deed" else gap)(d, (0, 0, 0), 4.0); d.done(); return g.put(GAPP, 1, TURN)
    S["deedA"], S["gapB"] = titles("deedA", S["A"], "deed"), titles("gapB", S["B"], "gap")
    # rooms, and what the rooms earn
    S["rooms"] = []
    for i, (a, b) in enumerate((((-1.7, -3.8, .05), (5.7, 3.7, 2.95)), ((-5.7, -3.8, .05), (-2.0, 3.7, 2.95)), ((-5.7, -3.8, 3.35), (-2.3, 3.7, 6.15)), ((-2.0, -3.8, 3.35), (2.4, 3.7, 6.15)))):
        g = Group("room%d" % i, S["B"]); d = Pen(g); d.box(a, b, xray(DEEP, .26, .1, 2), line(DEEP, .95), .035); d.done(); S["rooms"].append(g)
    S["coins"] = []
    for i in range(12):
        if i == 0:
            g = Group("coin0", S["B"]); d = Pen(g); d.lathe([(.01, -.09), (.52, -.09), (.52, .09), (.01, .09)], (0, 0, 0), "z", xray(LAND, .96, 0, 1, .1), 40)
            for z in (-.09, .09): d.ring((0, 0, z), .52, .034, line(INK, .95, .3), "z", 40)
            for z in (-.11, .11):                               # a dollar sign on both faces
                d.path([(.17, .13, z), (.08, .21, z), (-.08, .21, z), (-.17, .13, z), (-.13, .03, z), (.13, -.03, z), (.17, -.13, z), (.08, -.21, z), (-.08, -.21, z), (-.17, -.13, z)], .030, line(RED, 1, .1)); d.path([(0, .31, z), (0, -.31, z)], .024, line(RED, 1, .1))
            d.done()
        else: g = S["coins"][0].clone("coin%d" % i, S["B"])
        S["coins"].append(g)
    S["key"] = key("key", S["B"])
    # the bank
    V = S["V"] = Group("V"); S["vault"], S["door"], S["wheel"] = vault("vault", V); V.put(GAPP, 1, TURN)
    S["deedV"] = Group("deedV", V); d = Pen(S["deedV"]); deed(d, (0, 0, 0), 2.5, .04); d.done()
    S["ticks"], S["ticks2"] = [], []
    for n, store in ((50, S["ticks"]), (50, S["ticks2"])):
        for i in range(n):
            g = Group(f"tick{len(S['ticks'])}.{len(S['ticks2'])}", V); d = Pen(g); a = math.pi / 2 - 2 * math.pi * (i + .5) / n; r0 = 4.05 if store is S["ticks"] else 4.75; r1 = r0 + (.55 if (i + 1) % 10 else .8) * (1 if store is S["ticks"] else .6)
            d.path([(r0 * math.cos(a), -.1, r0 * math.sin(a)), (r1 * math.cos(a), -.1, r1 * math.sin(a))], .055 if store is S["ticks"] else .03, line(RED if store is S["ticks"] else INK, .95, .2)); d.done(); store.append(g)
    # Mexico
    W = S["W"] = Group("W"); W.put((-ox * M, -oy * M, -3.4), M)
    def lay(name, polys, h, mat, ed, r, par=None):
        g = Group(name, par or W); d = Pen(g)
        for rings in polys: d.slab(rings, 0, h, mat, ed, r)
        d.done(); return g
    lay("others", MAP["others"], .02, xray(SHOAL, .20, 0, 1, .6), line(MUTED, .55, .6), .012)
    lay("inner", MAP["inner"], .12, xray(LAND, .80, 0, 1, .4), line(INK, .95, .5), .020)
    S["coast"], S["border"] = [lay(k, MAP[k], 1.0, xray(RED, .22, .35, 1.6, .5), line(RED, .95, .5), .020) for k in ("coast", "border")]
    S["shore"] = Group("shore", W); d = Pen(S["shore"])
    for k in ("coast", "border"):
        for rings in MAP[k]: d.path([(x, y, .02) for x, y in rings[0]], .016, line(INK, .95, .5), True)
    d.done()
    S["grid"] = Group("grid", W); d = Pen(S["grid"])
    for i in range(-30, 31): d.path([(i * 2, -60, -.02), (i * 2, 60, -.02)], .007, line(INK, .16)); d.path([(-60, i * 2, -.02), (60, i * 2, -.02)], .007, line(INK, .16))
    d.done()
    S["pin"] = Group("pin"); d = Pen(S["pin"]); d.path([(0, 0, 0), (0, 0, 190)], 1.6, line(INK, 1, .2))     # the survey mark over the beach house
    tri = [(math.sin(a) * 46, 0, 230 + math.cos(a) * 46) for a in (0, 2 * math.pi / 3, 4 * math.pi / 3)]; d.mesh(tri, [(0, 1, 2)], xray(LAND, .95, 0, 1, .1)); d.path(tri, 3.6, line(INK, 1, .1), True); d.ball((0, -2, 230), 8.5, line(RED, 1, .1)); d.done(); S["pin"].put(turn=math.radians(20))
    # the same house, small on the map and then close
    ix, iy = MAP["inland"]; S["there"] = ((ix - ox) * M, (iy - oy) * M)
    T = S["T"] = Group("T"); S["hT"] = house("Th", T, deep=False, pool=False, people=False, weight=3.4); S["pT"], S["pTr"] = plot("pT", T, True, weight=3.4), plot("pTr", T, False, weight=3.4)
    C = S["C"] = Group("C"); S["hC"] = {n: g.clone("Ch." + n, C) for n, g in S["hB"].items()}; S["plotC"], S["plotCr"] = S["plotA"].clone("plotC", C), S["plotB"].clone("plotCr", C)
    S["halves"] = []
    for s in (0, 1): g = Group("half%d" % s, C); d = Pen(g); half_deed(d, 5.2, s); d.done(); S["halves"].append(g)
    S["crack"] = Group("crack", C); d = Pen(S["crack"]); d.path([(5.2 * (u - .5), -.25, (v - .5) * 5.2 * 1.35) for u, v in TEAR], .07, line(RED, 1, .1)); d.done()
    D = S["dome"] = Group("dome", C); d = Pen(D); R = 11.5
    d.lathe([(R * math.cos(a), R * math.sin(a) * .92) for a in [i * math.pi / 2 / 14 for i in range(15)]], (0, -1.5, -.1), "z", xray(SHOAL, .05, .55, 2.2))
    for k in range(18): b = 2 * math.pi * k / 18; d.path([(R * math.cos(a) * math.cos(b), -1.5 + R * math.cos(a) * math.sin(b), -.1 + R * math.sin(a) * .92) for a in [i * math.pi / 2 / 16 for i in range(17)]], .03, line(DEEP, .75))
    for k in range(6): a = k * math.pi / 2 / 6; d.ring((0, -1.5, -.1 + R * math.sin(a) * .92), R * math.cos(a), .03, line(DEEP, .75), "z", 72)
    d.done()

def layers(h, gain, only=None):
    for k, g in h.items(): g.gain = gain if only is None else gain * only.get(k, 1)

def cams():
    X, Y = S["there"]; g = (GAPP[0], GAPP[1], GAPP[2])
    c = [(-.8, (-1.6, -3, 10.2), 126, 31, 20), (0, (-1.6, -3, 10.2), 126, 31.2, 20), (4.6, (-1.7, -3, 10.2), 119, 35, 20), (6.3, (-1.7, -3, 9.4), 116, 37, 20),
         (8.4, (150, 140, 0), 4400, 24, 46), (10.8, (230, 190, 0), 5700, 17, 49), (13.6, (230, 190, 0), 5500, 10, 47), (15.6, (200, 170, 0), 3900, 15, 42), (17.3, (170, 150, 0), 3300, 20, 38), (18.3, (10, 5, 10), 460, 29, 24),
         (19.2, (-1.4, -3, 2.4), 84, 33, 17), (20.9, (-3.6, -6, 3.2), 67, 29, 13), (22.4, (g[0] - .9, g[1], g[2] + .5), 39, 18, 8), (24.8, (g[0], g[1], g[2] - .35), 42, 12, 8), (27.4, (g[0], g[1], g[2] - .35), 42.5, 17, 7),
         (29.3, (0, -3.4, 2.8), 68, 31, 17), (32.2, (.2, -3.0, 2.8), 64, 37, 18), (34.6, (.6, -3.2, 2.8), 66, 43, 19),
         (36.1, (20, 8, 0), 640, 30, 34), (38.4, (X * .62, Y * .62, 0), 840, 22, 38), (40.2, (X, Y, 12), 520, 24, 30), (41.7, (X - 3, Y - 8, 14), 236, 27, 18), (44.2, (X - 1, Y - 8, 16), 238, 31, 16), (46.3, (X - 2, Y - 12, 14), 234, 33, 14), (48.75, (X - 1, Y - 10, 15), 232, 37, 15),
         (49.3, (X * .42, Y * .42, 6), 330, 34, 20), (49.95, (-1.6, -3, 10.0), 156, 29, 20), (51.2, (-1.6, -3, 10.0), 140, 28, 20), (53.6, (-1.6, -3, 9.6), 143, 31, 20), (56.2, (-1.6, -3, 9.6), 141, 34, 20), (END + .1, (-1.6, -3, 10.2), 126, 31, 20)]
    return Path(c)
CAM = None

def update(t):
    global CAM
    CAM = CAM or cams()
    X, Y = S["there"]
    # ---- the two houses
    ab = 1 - on(t, 6.9, .7, io); back = on(t, 49.25, .45, io)
    layers(S["hA"], max(ab, back)); S["plotA"].gain = max(ab, back)
    S["deedA"].gain = max(ab * on(t, 4.95, .3), back) if t > 4 else ab * (1 - on(t, .25, .5, io))
    S["deedA"].put(loc=(GAPP[0], GAPP[1], GAPP[2] + (1 - on(t, 4.95, .7)) * 5 * (1 if t > 4 else 0)))
    bank = span(t, 21.6, 28.9, .7, .8); inland = span(t, 35.1, 49.9, .6, .7); far = span(t, 8.0, 18.9, .5, .9)
    hb = (1 - bank) * (1 - inland) * (1 - far * .85)
    layers(S["hB"], hb)
    look = span(t, 28.6, 35.3, .6, .5)                      # what stays with you: the inside comes forward, the shell steps back
    S["hB"]["shell"].gain *= 1 - .35 * look; S["hB"]["garden"].gain *= 1 - .45 * look
    taken = max(on(t, 5.5, .35), 1 - on(t, .25, .5, io)) if t < 40 else 1      # frame one is the last frame: the answer, then the question
    S["plotB"].gain, S["plotBm"].gain = hb * taken * (1 - .65 * look), hb * (1 - taken)
    S["gapB"].gain = max(1 - on(t, .25, .5, io), span(t, 5.65, 8.0, .3, .5), span(t, 18.0, 22.3, .5, .5), back)
    S["gapB"].put(size=1 + .05 * math.sin(t * 5) * (1 if 18.5 < t < 22 else 0))
    for k, g in enumerate(S["rooms"]):
        a = 31.2 + .28 * k; g.gain = span(t, a, 35.2, .22, .5) * (.8 + .6 * math.exp(-5 * max(0, t - a)))
    S["key"].gain = span(t, 30.0, 32.0, .3, .5); q = on(t, 30.05, .9); S["key"].put((-3.2 + .2 * q, -13.5, 1.9 + .6 * q), 1.7, math.radians(34)); S["key"].pivot.rotation_euler = (math.radians(95) * io((t - 30.55) / .5), 0, math.radians(34))
    for i, g in enumerate(S["coins"]):
        a = 32.85 + i * .14; k = io((t - a) / .95); src = [(1, -4.2, 4.6), (4.2, -4.2, 1.6), (-3.8, -4.2, 4.8), (-3.8, -4.2, 1.4)][i % 4]; dst = (6.6, -8.4, .1 + .26 * i)
        g.gain = span(t, a, 35.5, .15, .4); g.put((mix(src[0], dst[0], k), mix(src[1], dst[1], k), mix(src[2], dst[2], k) + 3.2 * math.sin(math.pi * k)), mix(1.75, 1.35, k)); g.pivot.rotation_euler = (math.radians(78) * (1 - k ** 4), 0, math.radians(38) + (1 - k) * 2.6)
    # ---- the bank
    S["vault"].gain = bank; S["door"].gain = S["wheel"].gain = bank
    shut = io((t - 23.0) / 1.9) * (1 - io((t - 27.0) / 1.3)); S["door"].put((-3.1, -.75, 0), 1, math.radians(mix(-118, -30, shut)))
    S["wheel"].pivot.rotation_euler = (0, 3.2 * io((t - 23.4) / 2.2) - 3.2 * io((t - 26.6) / 1.3), 0)
    S["deedV"].gain = span(t, 22.0, 28.9, .35, .7); S["deedV"].put((0, mix(-3.5, 1.3, on(t, 22.05, 1.0)), .1), mix(1.5, 1, on(t, 22.05, 1.0)))
    for i, g in enumerate(S["ticks"]): a = 24.55 + i * .9 / 50; g.gain = span(t, a, 28.7, .12, .5) * mix(1, .35, on(t, 26.3 + i * .004, .4))
    for i, g in enumerate(S["ticks2"]): g.gain = span(t, 27.0 + i * .014, 28.9, .15, .5)
    # ---- Mexico
    w = max(span(t, 7.1, 18.35, .7, .75), span(t, 35.55, 41.5, .5, .9))
    for k in ("others", "inner", "grid", "shore"): Group.all[k].gain = w * (.6 if k == "others" else 1)
    rise = mix(0, 1.5, on(t, 8.15, 1.5)); riseb = mix(0, 1.5, on(t, 11.45, 1.1))
    if t > 30: rise = riseb = .30
    else: k = 1 + .35 * math.exp(-5 * abs(t - 16.9)); k *= mix(1, .12, io((t - 17.2) / .7)); rise, riseb = rise * k, riseb * k
    for g, r in ((S["coast"], rise), (S["border"], riseb)): g.gain = w * (1 if r > .01 else 0); g.put(size=(1, 1, max(.001, r)))
    S["pin"].gain = span(t, 8.6, 17.6, .4, .6)
    S["pin"].put(size=1.0)
    # ---- the same house, moved inland
    k = io((t - 35.75) / 2.5); over = clamp((k - .30) / .10)                # k .35 is the strip's edge
    z = mix(M * .30 - 3.4 + 3.2 * 3, M * .12 - 3.4 + 3.2 * 3, io(over)) + 26 * math.sin(math.pi * k) * .6
    S["T"].put((X * k, Y * k, z), 3.0 * (1 - .003 * io((t - 39.6) / .7)))      # a hair smaller before its copy takes over: two walls in the same place hide each other
    close = io((t - 40.4) / 1.1); tk = span(t, 35.5, 49.9, .4, .5)
    layers(S["hT"], tk * (1 - close)); S["pTr"].gain, S["pT"].gain = tk * (1 - over) * (1 - close), tk * over * (1 - close)
    S["C"].put((X, Y, M * .12 - 3.4 + 3.2 * 3), 3.0); cg = span(t, 40.4, 49.45, 1.1, .45); lost = on(t, 47.7, .5)
    layers(S["hC"], cg * (1 - .72 * lost)); S["plotC"].gain, S["plotCr"].gain = cg * (1 - lost), cg * lost
    # the title and its promise
    dg = span(t, 40.6, 49.3, .35, .7); torn = on(t, 46.95, .6); gone = io((t - 47.75) / 1.2)
    for s, g in enumerate(S["halves"]):
        side = -1 if s == 0 else 1; g.gain = dg * (1 - gone)
        g.put((GAPP[0] + 1.2 + side * torn * .75, GAPP[1], GAPP[2] + 1.0 + (1 - on(t, 40.6, .6)) * 4 + gone * 14)); g.pivot.rotation_euler = (0, side * torn * math.radians(9), TURN)
    S["crack"].gain = span(t, 46.3, 47.3, .1, .3); S["crack"].drawn = clamp((t - 46.35) / .5, .001, 1); S["crack"].put((GAPP[0] + 1.2, GAPP[1], GAPP[2] + 1.0), 1, TURN)
    S["dome"].gain = span(t, 42.5, 44.9, .5, .9); S["dome"].cut = None
    S["dome"].put((0, 0, 9 * io((t - 43.5) / 1.4)), 1 + .12 * io((t - 43.5) / 1.4))
    S["dome"].red = 0
    tgt, dist, az, el = CAM.at(t)
    far_ = {"top": (-9, -10, UP - 3.2), "bottom": (-9, -10, -3.2), "pin": (0, 0, 276), "vallarta": (0, 0, 0), "token": (X * k, Y * k, z + 30), "gap": (GAPP[0], GAPP[1], GAPP[2] + 2.7), "dome": tuple(S["C"].pivot.location[i] + 3 * v for i, v in enumerate((0, -1.5, 10.6))),
            "north": tuple((MAP["north"][i] - MAP["vallarta"][i]) * M for i in (0, 1)) + (riseb * M,), "cancun": tuple((MAP["cancun"][i] - MAP["vallarta"][i]) * M for i in (0, 1)) + (rise * M,), "coins": (7.0, -8.6, 3.0), "keyp": (-1, -13.5, 3.6)}
    return (tgt, dist, az + .5 * math.sin(t * .9), el), far_
