"""Any X-ray film, told as a shot list. STORY=<film.json> (made by foreign-yield/tools/reel/xray.py from a reel's story.json).

film.json: {end, pct, cases, lands, shots: [{set, from, to, case, acts: [{do, at, ...}]}]}, times in seconds.
Sets  row      the same house in 2 to 4 places, each on its price (25 to 100 blocks) with an empty tower beside it. Opens and closes.
      bill     one of those houses close up.   acts: add {blocks}, take {blocks} (they come out of the price), bar {old}, price
      pair     two houses, one above the other. acts: same (both pulse), deed (the top one has the title), none (the other has not). Opens and closes.
      balloons a small gabled house on a bunch of balloons. Opens and closes, and may have one shot in between.
                                       acts: fill {n} (balloons come), one (one of them beside a person), rise, away, bare (the land as it was), pop (they all burst, it falls)
      house    one house close up.             acts: red, gap, deed, rooms, key, rent, shield, lift, tear, lose
      vault    the bank.                       acts: in, close, years {n}, open, again
      term     a title inside a ring of years. acts: years {n}, cut {n} (only n are left), out (they run out), again {n} (a second ring, n years long)
      country  a country's outline.            acts: zone, all, pin
Every set draws itself from these acts alone, so a writer never touches a coordinate."""
import json, math, os
from kit import *

ST = json.load(open(os.environ.get("STORY", "film.json"), encoding="utf-8"))
END, SHOTS, N, PCT = ST["end"], ST["shots"], ST.get("cases", 0), ST.get("pct", 1)
HOME = SHOTS[0]["set"]
BX, BY, BZ, TW, CAP = 2.3, 1.9, 1.2, (8.9, -2.6), 15
L = 4 // PCT; TOP = L * BZ                                  # 1% a block: a hundred blocks; 2%: fifty; 4%: twenty-five
AT = {0: [], 2: [(0, 0, 0), (0, 0, -21.0)], 3: [(-9.4, 0, 0), (9.4, 0, 0), (0, 0, -21.0)], 4: [(-9.4, 0, 0), (9.4, 0, 0), (-9.4, 0, -21.0), (9.4, 0, -21.0)]}[N]
UP = 18.6; GAPP, TURN = (-6.6, -11.2, 3.6), math.radians(26)
PLACES = [(44, 0, 0), (76, 0, 0)]                           # where the close-ups stand, in turn: side by side, so nothing crosses the headline and no cut is empty
S = {"shot": {}}

def act(k, do): return next((a for a in SHOTS[k]["acts"] if a["do"] == do), None)
def when(k, do, never=1e9): a = act(k, do); return a["at"] if a else never

# ---------- what things are made of ----------
def block(d, red=False):
    d.box((-BX / 2 + .06, -BY / 2 + .06, .05), (BX / 2 - .06, BY / 2 - .06, BZ - .05), xray(RED if red else SHOAL, .34 if red else .20, .25, 1.6), line(RED if red else INK, 1 if red else .85), .026)

def cottage(name, parent):
    """An existing home: gabled, with a chimney and a verandah."""
    g = Group(name, parent); d = Pen(g); wall, ed, th = xray(SHOAL, .16, .2, 2), line(INK, .95), line(INK, .45)
    d.box((-5, -3.4, 0), (5, 3.4, 3.1), wall, ed, .03)
    r = [(-5.5, -3.9, 3.0), (5.5, -3.9, 3.0), (5.5, 3.9, 3.0), (-5.5, 3.9, 3.0), (-5.5, 0, 6.0), (5.5, 0, 6.0)]
    d.mesh(r, [(0, 1, 5, 4), (3, 2, 5, 4), (0, 4, 3), (1, 2, 5)], xray(STEEL, .16, .2, 2)); d.path(r[:4], .03, ed, True); d.path(r[4:], .03, ed)
    for a, b in ((0, 4), (3, 4), (1, 5), (2, 5)): d.path([r[a], r[b]], .03, ed)
    for i in range(1, 22): x = -5.5 + 11 * i / 22; d.path([(x, -3.9, 3.0), (x, 0, 6.0)], .010, th)
    d.box((2.6, .6, 4.4), (3.7, 1.7, 7.3), xray(STEEL, .2, .2, 2), ed, .025)
    for x in (-3.9, 2.3): d.box((x, -3.46, .9), (x + 1.6, -3.4, 2.4), xray(INK, .16, 0, 1), ed, .02); d.path([(x + .8, -3.48, .9), (x + .8, -3.48, 2.4)], .014, ed); d.path([(x, -3.48, 1.65), (x + 1.6, -3.48, 1.65)], .014, ed)
    d.box((-.6, -3.46, 0), (.6, -3.4, 2.3), xray(INK, .3, 0, 1), ed, .02)
    for x in (-5, -2.5, 0, 2.5, 5): d.path([(x, -5.0, 0), (x, -5.0, 2.5)], .05, xray(STEEL, .2, .7, 1.5))
    v = [(-5.4, -5.2, 2.5), (5.4, -5.2, 2.5), (5.4, -3.4, 3.0), (-5.4, -3.4, 3.0)]; d.mesh(v, [(0, 1, 2, 3)], xray(STEEL, .16, 0, 1)); d.path(v, .026, ed, True)
    d.done(); return g

def make(name, parent, draw):
    g = Group(name, parent); d = Pen(g); draw(d); d.done(); return g

def a_house(name, parent, **kw):
    """The villa once; every other one shares its shapes."""
    k = tuple(sorted(kw.items())); first = S.setdefault("proto", {}).get(k)
    if first: return {n: g.clone(f"{name}.{n}", parent) for n, g in first.items()}
    S["proto"][k] = house(name, parent, **kw); return S["proto"][k]
def layers(h, gain):
    for g in h.values(): g.gain = gain

# ---------- the rows of bills ----------
def build_row():
    kind = {s["case"]: k for k, s in enumerate(SHOTS) if s["set"] == "bill"}
    S["u"] = [Group("U%d" % i).put(AT[i]) for i in range(N)]
    for n in ("floor", "slots", "pal", "base", "house", "tower", "held", "holes", "old", "bar", "price"): S[n] = []
    tax, ink = make("prototax", None, lambda d: block(d, True)), make("protoink", None, block)
    for i, u in enumerate(S["u"]):
        x0, y0, x1, y1 = -9.6, -6.6, 10.8, 6.0              # a survey pad, ticked every block
        def floor(d):
            d.mesh([(x0, y0, -.06), (x1, y0, -.06), (x1, y1, -.06), (x0, y1, -.06)], [(0, 1, 2, 3)], xray(LAND, .7, 0, 1)); d.path([(x0, y0, -.05), (x1, y0, -.05), (x1, y1, -.05), (x0, y1, -.05)], .03, line(INK, .7), True)
            for k in range(1, 9): d.path([(x0 + k * BX, y0, -.04), (x0 + k * BX, y0 + .5, -.04)], .02, line(INK, .6)); d.path([(x0 + k * BX, y1, -.04), (x0 + k * BX, y1 - .5, -.04)], .02, line(INK, .4))
        def slot(d):
            x, y = TW
            for a, b in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                for z in (.04, CAP * BZ): d.dash((x + a[0] * BX / 2, y + a[1] * BY / 2, z), (x + b[0] * BX / 2, y + b[1] * BY / 2, z), 5, .030, line(INK, .8))
                d.dash((x + a[0] * BX / 2, y + a[1] * BY / 2, 0), (x + a[0] * BX / 2, y + a[1] * BY / 2, CAP * BZ), 26, .026, line(INK, .75))
            for k in range(1, CAP): d.path([(x - BX / 2, y - BY / 2, k * BZ), (x - BX / 2 + (.75 if k % 5 == 0 else .34), y - BY / 2, k * BZ)], .022, line(INK, .75))
        def palms(d): palm(d, -8.3, -4.5, 0, 6.4, .7, 4); palm(d, -7.6, 2.5, 0, 5.0, -.5, 5)
        for n, f in (("floor", floor), ("slots", slot), ("pal", palms)): S[n].append(S[n][0].clone(f"{n}{i}", u) if i else make(f"{n}0", u, f))
        # the price. The blocks a country takes out of it are pieces of their own
        a = act(kind[i], "take") if i in kind else None; n = math.ceil(a["blocks"] - 1e-6) if a else 0
        mine = [(c, r, l) for r in range(5) for l in reversed(range(L)) for c in range(5)][:n]; gone = set(mine)
        g = Group("base%d" % i, u); d = Pen(g)
        for l in range(L):
            for c in range(5):
                for r in range(5):
                    if (c, r, l) in gone: continue
                    e = Pen(g, d.p((c - 2) * BX, (r - 2) * BY, l * BZ)); e.lines = d.lines
                    if r == 0 or c == 4 or l == L - 1 or {(c, r - 1, l), (c + 1, r, l), (c, r, l + 1)} & gone: block(e)
                    else: e.box((-BX / 2 + .06, -BY / 2 + .06, .05), (BX / 2 - .06, BY / 2 - .06, BZ - .05), None, line(INK, .22), .014)
        d.done(); S["base"].append(g)
        S["house"].append(a_house(f"H{i}", u, deep=False, pool=False, palms=False, people=False))
        for v in S["house"][i].values(): v.put((0, .4, TOP + .3), .93)
        S["tower"].append([tax.clone(f"tax{i}.{j}", u) for j in range(CAP)] if i in kind and act(kind[i], "add") else [])
        S["held"].append([(ink.clone(f"held{i}.{j}", u), ((c - 2) * BX, (r - 2) * BY, l * BZ)) for j, (c, r, l) in enumerate(mine)])
        def holes(d):
            for c, r, l in mine:
                if r: continue
                x, z = (c - 2) * BX, l * BZ; y = -2.5 * BY + .06; p, q = BX / 2 - .1, BZ - .1
                for p0, p1 in (((x - p, z + .1), (x + p, z + .1)), ((x + p, z + .1), (x + p, z + q)), ((x + p, z + q), (x - p, z + q)), ((x - p, z + q), (x - p, z + .1))): d.dash((p0[0], y, p0[1]), (p1[0], y, p1[1]), 4 if p0[1] == p1[1] else 3, .035, line(RED, 1, .2))
        S["holes"].append(make(f"holes{i}", u, holes) if mine else None)
        b = act(kind[i], "bar") if i in kind else None
        S["old"].append(cottage(f"old{i}", u).put((0, .5, TOP + .05), .98) if b and b.get("old") else None)
        def bar(d):
            for p, q in (((-5.2, -.5, TOP + .2), (5.2, -.5, TOP + 6.6)), ((5.2, -.5, TOP + .2), (-5.2, -.5, TOP + 6.6))): d.path([p, q], .13, line(RED, 1, .2))
        S["bar"].append(make(f"bar{i}", u, bar) if b else None)
        x, y = 2.5 * BX + .12, 2.5 * BY + .12
        S["price"].append(make(f"price{i}", u, lambda d: d.box((-x, -y, 0), (x, y, TOP + .1), None, line(RED, 1, .2), .075)) if i in kind and act(kind[i], "price") else None)
    S["kind"] = kind

def growth(i):
    k, h, o = S["kind"].get(i), 0.0, []
    for a in SHOTS[k]["acts"] if k is not None else []:
        if a["do"] == "add": h += a["blocks"]; o.append((a["at"], clamp(a["blocks"] * .12, .4, 1.0), h))
    return o
def height(g, t):
    h = 0.0
    for a, dur, to in g:
        if t <= a: break
        h = mix(h, to, clamp((t - a) / dur))
    return h
def arrival(g, j):
    h = 0.0
    for a, dur, to in g:
        if to > j: return a + dur * max(0, j - h) / (to - h)
        h = to

def update_row(t, home, win, reset, tr):
    asks = min([a["at"] for a in SHOTS[0]["acts"] if a["do"] == "ask"], default=1e9); names = [a["at"] for a in SHOTS[0]["acts"] if a["do"] == "name"]
    pre = 1 - on(t, SHOTS[0]["to"] - .1, .6, io); reset = 0      # every bill stands from the first frame, as in the last one, and lifts away when the first is counted: towers of different heights are the reason to stay (2026-12-28)
    for i in range(N):
        k = S["kind"].get(i); f = max(home, win(k)) if k is not None else home; g = growth(i); x, y, z = AT[i]
        S["floor"][i].gain = S["pal"][i].gain = S["base"][i].gain = f
        S["base"][i].put(size=1 + .05 * sum(math.exp(-((t - a) / .16) ** 2) for a in names[i:i + 1])); layers(S["house"][i], f)
        S["slots"][i].gain = f * (mix(.6, .95, home) + .3 * math.exp(-((t - asks - .12 * i) / .3) ** 2))
        hop = .55 * math.exp(-((t - .3 - .14 * i) / .13) ** 2)      # in the first second each bill hops once, one after the other
        for j, b in enumerate(S["tower"][i]):
            a = arrival(g, j)
            if a is None: b.gain = 0; continue
            q = on(t, a - .22, .30, lambda v: clamp(v) ** 2); b.gain = f * (1 if t > a - .22 else 0) * clamp((t - a + .22) / .1) * (1 - reset)
            b.put((TW[0], TW[1], j * BZ + (1 - q) * 5 + reset * 2), (1, 1, max(.02, clamp(height(g, t) - j) if t > a else min(1, g[-1][2] - j))))
            if pre > 0 and t < a - .22: b.gain = f * pre; b.put((TW[0], TW[1], j * BZ + (1 - pre) * 2 + hop), (1, 1, max(.02, min(1, g[-1][2] - j))))
        top = height(g, t); m = S["held"][i]
        if m:                                               # out of the price itself, one by one
            at, n = when(k, "take"), act(k, "take")["blocks"]; step = min(.085, 1.3 / len(m)); top = n * io((t - at - .35) / (.2 + step * len(m)))
            for j, (b, (px, py, pz)) in enumerate(m):
                a = at + j * step; q = max(pre, io((t - a) / .75)); b.gain = f; b.red = max(pre, on(t, a - .15, .3))
                b.put((mix(px, TW[0], q), mix(py, TW[1], q) - 3.0 * math.sin(math.pi * q), mix(pz, j * BZ, q) + 2.0 * math.sin(math.pi * q) + hop * pre))
            S["holes"][i].gain = max(pre, on(t, at + 1.05, .8)) * f
        if S["bar"][i]:
            a = when(k, "bar"); e = SHOTS[k]["to"]; o = span(t, a - 1.4, e + .1, .5, .5) if S["old"][i] else 0
            if S["old"][i]:
                S["old"][i].gain = o * win(k)
                for b in [*S["house"][i].values(), *S["tower"][i], S["slots"][i]]: b.gain *= 1 - o
            S["bar"][i].gain = span(t, a, e + .1, .1, .4); S["bar"][i].drawn = clamp((t - a) / .35, .001, 1)
        if S["price"][i]: a = when(k, "price"); S["price"][i].gain = span(t, a, a + 1.9, .15, .5) * (.65 + .35 * math.cos((t - a - .15) * 9))
        tr.update({f"top{i}": (x + TW[0], y + TW[1] - BY / 2, z + max(top, 0) * BZ), f"cap{i}": (x + TW[0], y + TW[1], z + CAP * BZ), f"pod{i}": (x, -4.75, z + TOP * .42), f"base{i}": (x - 4.5, -4.75, z + TOP * .88), f"price{i}": (x, -4.75, z + TOP * .5)})
        h = 0.0
        for j, (_, _, to) in enumerate(g): tr[f"seg{i}.{j}"] = (x + TW[0] - BX / 2, TW[1] - BY / 2, z + (h + to) / 2 * BZ); h = to
        if m: tr[f"seg{i}.0"] = (x + TW[0] - BX / 2, TW[1] - BY / 2, z + act(k, "take")["blocks"] * .7 * BZ)

# ---------- the two buyers ----------
def build_pair():
    A, B = S["A"], S["B"] = Group("A").put((0, 0, UP)), Group("B")
    S["hB"], S["hA"] = a_house("Bh", B), a_house("Ah", A); S["plotA"], S["plotB"], S["plotBm"] = plot("plotA", A, True), plot("plotB", B, False).put(size=1.003), plot("plotBm", B, True)      # never two walls in exactly the same place: they hide each other
    S["deedA"], S["gapB"] = make("deedA", A, lambda d: deed(d, (0, 0, 0), 4.0)), make("gapB", B, lambda d: gap(d, (0, 0, 0), 4.0)); S["gapB"].put(GAPP, 1, TURN)
    if act(len(SHOTS) - 1, "both"): S["plotAr"], S["gapA"] = plot("plotAr", A, False).put(size=1.003), make("gapA", A, lambda d: gap(d, (0, 0, 0), 4.0)).put(GAPP, 1, TURN)
def update_pair(t, home, win, reset, tr):
    for h in (S["hA"], S["hB"]): layers(h, home)
    S["plotA"].gain = home; d, n = when(0, "deed"), when(0, "none"); late = t > SHOTS[0]["to"]
    # The answer is on screen from the first frame and stays there. Until 2026-12-28 it faded after a quarter of a second and came back on the
    # voice, so for the first three to five seconds the two houses looked the same: nothing to stay for. Now each part beats once in the first
    # second (the title, then the empty place) and again on its word.
    beat = lambda *at: sum(math.exp(-((t - a) / .13) ** 2) for a in at)
    S["deedA"].gain = home; S["deedA"].put(GAPP, 1 + .30 * beat(.32, *([] if late else [d])), TURN)
    S["plotB"].gain, S["plotBm"].gain, S["gapB"].gain = home, 0, home; S["gapB"].put(GAPP, 1 + .30 * beat(.62, *([] if late else [n])), TURN)
    if "plotAr" in S:                                        # the last question is between two things the second buyer can have: neither house is owned
        m = (1 - reset) if late else 0; paper = act(len(SHOTS) - 1, "both").get("paper"); S["plotA"].gain *= 1 - m; S["plotAr"].gain = home * m      # paper: nobody owns the land, but the upper one's paper counts (a registered lease)
        S["deedA"].gain *= 1 if paper else 1 - m; S["gapA"].gain = 0 if paper else home * m
    q = 1 + .04 * sum(math.exp(-((t - a["at"]) / .16) ** 2) for a in SHOTS[0]["acts"] if a["do"] == "same"); S["A"].put((0, 0, UP), q); S["B"].put(size=q)      # "the same house", "the same street"
    tr.update(upper=(-9, -10, UP - 3.2), lower=(-9, -10, -3.2))

# ---------- the house on balloons ----------
BALL, MANY = 2.6, 300                                       # a 4.8 m house and 2.5 m balloons, all drawn 2.08 times their size
ONE = (6.2, -8.6)                                           # where one of them comes down beside a person
def build_balloons():
    rnd = __import__("random").Random(4); p = []
    for i in range(MANY):                                   # the first n always make a round bunch of their own
        z = 1 - 2 * ((i * .7548776662 + .5) % 1); q = math.sqrt(1 - z * z); a = 2 * math.pi * ((i * .5698402910) % 1) + rnd.uniform(-.2, .2); m = 2.95 * (i + .6) ** (1 / 3); p.append([m * q * math.cos(a), m * q * math.sin(a), 1.12 * m * z])
    for _ in range(70):                                     # pushed apart until they only just touch
        for i in range(MANY):
            for j in range(i):
                d = [p[i][c] - p[j][c] for c in range(3)]; l = math.sqrt(sum(x * x for x in d)) + 1e-6
                if l < 2 * BALL * .93: w = (2 * BALL * .93 - l) / l * .25; p[i] = [p[i][c] + d[c] * w for c in range(3)]; p[j] = [p[j][c] - d[c] * w for c in range(3)]
    S["at"], S["low"] = p, [0]
    for i in range(MANY): S["low"].append(max(S["low"][-1], -p[i][2]))
    R = S["bh"] = Group("bh"); S["cot"] = cottage("cot", R)
    def balloon(mat, red=False):
        def draw(d):
            k = 18; prof = [(max(.001, BALL * math.sin(math.pi * i / k) * (1 - .10 * max(0, math.cos(math.pi * i / k)) ** 2)), -BALL * 1.08 * math.cos(math.pi * i / k) if i > k / 2 else -BALL * 1.16 * math.cos(math.pi * i / k)) for i in range(k + 1)]
            d.lathe(prof, (0, 0, 0), "z", mat, 36); d.lathe([(.02, -BALL * 1.14), (.26, -BALL * 1.26), (.02, -BALL * 1.27)], (0, 0, 0), "z", mat, 14)
            d.path([(-.95, -2.05, 1.15), (-1.25, -2.08, .55), (-1.32, -2.05, -.1)], .045, line(LAND, .9, .4))
        return draw
    kinds = [make("ball.%d" % i, None, balloon(m)) for i, m in enumerate((xray(STEEL, .20, .62, 1.7, .5), xray(DEEP, .20, .62, 1.7, .5), xray(SHOAL, .42, .55, 1.7, .5), xray(INK, .13, .60, 1.7, .5), xray(RED, .24, .62, 1.7, .3)))]
    S["balls"] = [kinds[4 if i % 11 == 3 else i % 4].clone(f"b{i}") for i in range(MANY)]
    rope = make("rope", None, lambda d: d.path([(0, 0, 0), (0, 0, 1)], .026, line(INK, .62, .6))); S["ropes"] = [rope.clone(f"rp{i}") for i in range(MANY)]
    S["red"], S["own"] = plot("bred", None, False), plot("bown", None, True).put(size=1.003)
    S["foot"] = make("foot", None, lambda d: [d.dash(a, b, 9, .07, line(RED, 1, .2)) for a, b in (((-5, -3.4, .02), (5, -3.4, .02)), ((5, -3.4, .02), (5, 3.4, .02)), ((5, 3.4, .02), (-5, 3.4, .02)), ((-5, 3.4, .02), (-5, -3.4, .02)))])
    def grass(d):
        g = __import__("random").Random(9)
        for _ in range(230):
            x, y, h, w = clamp(g.gauss(0, 4.2), -8.4, 8.4), clamp(g.gauss(-1, 3.4), -9, 5.4), g.uniform(.35, .95), g.uniform(-.3, .3); d.path([(x, y, 0), (x + w * .4, y, h * .6), (x + w, y, h)], .035, line(DEEP, .95, .3))
    S["grass"] = make("grass", None, grass)
    def scale(d):
        d.path([(0, 0, 0), (0, 0, 180)], .10, line(INK, .9, .3))
        for i in range(61): d.path([(0, 0, i * 3), (-3.4 if i % 10 == 0 else -2.3 if i % 5 == 0 else -1.4, 0, i * 3)], .12 if i % 10 == 0 else .07, line(INK, .9, .3))
    S["scale"] = make("scale", None, scale).put((13.5, 0, 0)); S["clouds"] = []
    def cloud(d):
        for x, z, q in ((-4.6, 0, 2.3), (-1.6, 1.5, 3.2), (2.2, .9, 2.8), (5.0, -.1, 2.0)): d.ball((x, 0, z), q, xray(SHOAL, .10, .75, 1.6, .4))
    c0 = make("cloud", None, cloud)
    for i, q in enumerate(((-19, 9, 62, 1.2), (17, 12, 84, 1.0), (-15, -6, 108, .9), (20, 7, 132, 1.3), (-20, 8, 152, 1.1))): S["clouds"].append(c0.clone(f"cl{i}").put(q[:3], q[3]))
    d = Pen(Group("pers")); person(d, 0, 0, 0, .2, 1.75 * 2.08); d.done(); S["pers"] = Group.all["pers"].put((ONE[0] - 4.4, ONE[1] + .4, 0))
    S["tall"] = make("tall", None, lambda d: [d.path([(0, 0, 0), (0, 0, 5.2)], .05, line(INK, .95, .2))] + [d.path([(-.5, 0, z), (.5, 0, z)], .05, line(INK, .95, .2)) for z in (0, 5.2)]).put((ONE[0] + 3.5, ONE[1], .12))
    S["burst"] = make("burst", None, lambda d: [d.path([(a * math.cos(q), 0, a * math.sin(q)) for a in (2.2, 3.6)], .10, line(RED, 1, .2)) for q in [2 * math.pi * i / 12 for i in range(12)]]); S["burst"] = [S["burst"].clone(f"bu{i}") for i in range(6)]
    # everything that happens, in order: (time, what, number)
    ev = []
    for k, s in enumerate(SHOTS):
        if s["set"] != "balloons": continue
        if k: ev.append((s["from"], "go" if SHOTS[k - 1]["set"] == "balloons" else "none", 0))
        ev += [(a["at"], a["do"], a.get("n", 0)) for a in s["acts"]]
    if SHOTS[0]["to"] > 2: ev.append((.35, "fill", 54))      # more of them tie on while the question is asked
    S["ev"] = sorted(ev)

def balloon_state(t):
    """When each balloon came and went, and how high the house hangs."""
    came, left, n, h = [(-9.0, 30)], 1e9, 30, 2.6; bare = foot = 0.0; how = None; low = S["low"][30]
    for a, do, m in S["ev"]:
        if a > t: break
        if do in ("go", "none"): left, how = (a, do); h = h * (1 - on(t, a + .05, .55, lambda v: clamp(v) ** 2)) if do == "go" else 0; bare = foot = 0
        elif do == "pop": left, how = a, do; h = h * (1 - on(t, a + .45, .75, lambda v: clamp(v) ** 2)); foot *= 1 - on(t, a, .3); bare *= 1 - on(t, a + .95, .25)      # the house lands on the grass: the end is the beginning again
        elif do == "fill": came, left, n, how = (came if how is None else []) + [(a, m)], 1e9, m, None; low = mix(low if len(came) > 1 else S["low"][m], S["low"][m], io((t - a) / .9)); h = mix(h, 2.6 if 20 < m < 200 else 0, io((t - a - .55) / 1.1))       # a few are not enough
        elif do == "rise": h = mix(h, 118, clamp((t - a) / 3.4) ** 2 * (3 - 2 * clamp((t - a) / 3.4)))
        elif do == "away": h = mix(h, 12, io((t - a) / 1.9)); foot = on(t, a + .5, .5)
        elif do == "bare": foot *= 1 - on(t, a + .2, .5); bare = on(t, a, .9)
    return came, left, n, h, foot, bare, how, low
def update_balloons(t, home, win, reset, tr):
    came, left, n, h, foot, bare, how, low = balloon_state(t); first = t < SHOTS[0]["to"]; red = home if first or t > SHOTS[-1]["from"] else 0
    turned = on(t, SHOTS[1]["from"], .5) if SHOTS[1]["set"] == "balloons" and t < SHOTS[-1]["from"] - .1 else 0
    S["red"].gain, S["own"].gain = home * (1 - turned if turned else 1 if red else 0), home * turned
    hang = clamp(h / 2.2); wob = hang * (.55 * math.sin(2 * math.pi * round(END / 3.2) * t / END)); tilt = hang * .06 * math.sin(2 * math.pi * round(END / 5) * t / END + 1)
    S["bh"].put((0, 0, h + wob), None, 0); S["bh"].pivot.rotation_euler = (0, tilt, 0); S["cot"].gain = home
    top = (0.0, 0.0, h + wob + 6.0); ones = [a for a, do, _ in S["ev"] if do == "one"]; o = ones[0] if ones else 1e9; back = next((a for a, do, _ in S["ev"] if do == "rise"), 1e9)
    lift = top[2] + 3.2 + low + BALL * 1.3; pick = 3       # the red one nearest the middle comes down to be measured
    for i, (b, rp) in enumerate(zip(S["balls"], S["ropes"])):
        x, y, z = S["at"][i]; P = [x + .25 * math.sin(t * 1.1 + i), y, lift + z + .2 * math.sin(t * 1.4 + i * 2)]; g = 0.0; q = 1
        a = next((a for a, m in came if i < m), None)
        if a is not None:
            late = a + (1.5 * (i - 30) / 24 if a == .35 else .75 * i / n * (1.6 if n > 100 else 1)); q = on(t, late, .55); g = clamp((t - late) / .12)
            if t < late: g = 0
            P = [P[0] * mix(.55, 1, q), P[1] * mix(.55, 1, q), P[2] - (1 - q) * 13]
        cord = g * q
        if how and t >= left and g:
            if how == "pop": w = left + .5 * ((i * 7) % n) / n; g *= 0 if t > w else 1; cord = g
            else: w = clamp((t - left) / 1.3); P[2] += 70 * w * w; P[0] += 14 * w * math.sin(i); g *= 1 - clamp((t - left - .55) / .5); cord = 0
        if how == "none": g = cord = 0
        if i == pick and o < t:
            m = io((t - o + .1) / .8) * (1 - io((t - back) / .9)); P = [mix(P[0], ONE[0], m), mix(P[1], ONE[1], m), mix(P[2], BALL * 1.2 + .1, m)]; cord *= 1 - clamp(m * 4)
        b.gain = home * g; b.put(P, max(.02, mix(.25, 1, q)))
        d = [P[0] - top[0], P[1] - top[1], P[2] - BALL * 1.2 - top[2]]; l = math.sqrt(sum(v * v for v in d)); rp.gain = home * cord * clamp(30 / n, .16, 1) ** .6
        if rp.gain: rp.put(top, (1, 1, l)); rp.pivot.rotation_euler = (math.acos(clamp(d[2] / l, -1, 1)), 0, math.atan2(d[0], -d[1]))
        if i == pick: tr["one"] = (P[0], P[1] - .4, P[2] - BALL * 1.3)
    for j, u in enumerate(S["burst"]):
        w = left + .085 * j; u.gain = home * span(t, w, w + .32, .04, .2) if how == "pop" else 0; i = (j * 7 + 2) % max(1, n); x, y, z = S["at"][i]; u.put((x, y - 3, lift + z), .8 + 1.2 * clamp((t - w) / .3))
    S["pers"].gain = home * span(t, o - .1, back + .8, .5, .5); S["tall"].gain = home * span(t, o + .7, back + .1, .3, .3)
    S["scale"].gain = home * span(t, back, SHOTS[1]["to"] + 1, .6, .5) if ones or back < 1e8 else 0
    for c in S["clouds"]: c.gain = home * clamp((t - back) / .4) if t < SHOTS[1]["to"] + 1 else 0
    S["foot"].gain = home * foot; S["grass"].gain = home * bare; S["grass"].put(size=(1, 1, max(.02, bare)))
    for k, s in enumerate(SHOTS):
        if s["set"] == "balloons": tr[f"{k}.balloon"] = tr["one"]; tr[f"{k}.roof"] = (-1.5, 0, h + 6.4); tr[f"{k}.land"] = (-9, -10, -3.2)
NEAR = ((0, 0, 12.5), 144, 27, 9)
def balloon_keys(k):
    s, at = SHOTS[k], {a["do"]: a["at"] for a in reversed(SHOTS[k]["acts"])}; a, b = s["from"], s["to"]
    if k == 0: return [(-.5, *NEAR), (0, *NEAR), (b - .1, (0, 0, 12.8), 140, 37, 10)]
    if k < len(SHOTS) - 1:
        o, r = at.get("one", b - 3), at.get("rise", b - 2); c = (ONE[0] - .9, ONE[1], 3.0)
        return [(at.get("fill", a + 1) + .1, (0, 0, 12), 138, 30, 9), (o - .4, (0, 0, 21), 226, 26, 8), (o + .65, c, 37, 18, 5), (r - .1, c, 34, 12, 5), (r + 1.2, (0, 0, 46), 226, 22, 6), (r + 3.4, (0, 0, 139), 228, 14, 4), (b + .6, (0, 0, 140), 222, 12, 4)]
    w, p, q = at.get("away", a + 2), at.get("pop", b - 5), s["acts"][-1]["at"]
    return [(a + 1.0, (0, 0, 13), 148, 18, 11), (w + .2, (0, 0, 13.5), 150, 20, 11), (w + 2.0, (0, 0, 17), 186, 24, 14), (p - .1, (0, 0, 17), 176, 33, 20), (p + 1.3, (0, 0, 8.6), 114, 35, 13), (max(q - .1, p + 1.9), (0, 0, 9.4), 120, 30, 11), (END - .1, *NEAR), (END + .1, *NEAR)]

# ---------- close-ups ----------
class House:
    POSE = ((-1.4, -3.4, 2.8), 70, 30, 17), ((-.4, -3.2, 2.8), 65, 39, 18)
    def __init__(s, k, o):
        s.k = k; R = s.root = Group(f"h{k}").put(o); s.h = {"shell": cottage(f"h{k}h", R)} if HOME == "balloons" else a_house(f"h{k}h", R); has = lambda *q: any(act(k, a) for a in q); n = f"h{k}."
        s.red0 = SHOTS[k].get("ground") == "red"; s.mine, s.red = plot(n + "mine", R, True), plot(n + "red", R, False).put(size=1.003) if s.red0 or has("red", "lose") else None
        s.gap = make(n + "gap", R, lambda d: gap(d, (0, 0, 0), 4.0)).put(GAPP, 1, TURN) if has("gap") else None
        s.halves, s.crack = [], None
        if has("deed", "tear"):
            for i in (0, 1): s.halves.append(make(f"{n}half{i}", R, lambda d: half_deed(d, 5.0, i)))
            if has("tear"): s.crack = make(n + "crack", R, lambda d: d.path([(5.0 * (u - .5), -.25, (v - .5) * 5.0 * 1.35) for u, v in TEAR], .07, line(RED, 1, .1)))
        s.rooms = [make(f"{n}room{i}", R, lambda d: d.box(a, b, xray(DEEP, .26, .1, 2), line(DEEP, .95), .035)) for i, (a, b) in enumerate((((-1.7, -3.8, .05), (5.7, 3.7, 2.95)), ((-5.7, -3.8, .05), (-2.0, 3.7, 2.95)), ((-5.7, -3.8, 3.35), (-2.3, 3.7, 6.15)), ((-2.0, -3.8, 3.35), (2.4, 3.7, 6.15))))] if has("rooms") else []
        if s.rooms and HOME == "balloons":                  # the small house is one piece: it is yours from floor to roof
            def whole(d):
                v = [(-4.9, -3.3, .05), (4.9, -3.3, .05), (4.9, 3.3, .05), (-4.9, 3.3, .05), (-5.4, -3.8, 3.05), (5.4, -3.8, 3.05), (5.4, 3.8, 3.05), (-5.4, 3.8, 3.05), (-5.4, 0, 5.95), (5.4, 0, 5.95)]
                d.mesh(v, [(0, 3, 2, 1), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 9, 8), (7, 6, 9, 8), (4, 7, 8), (5, 6, 9)], xray(DEEP, .42, .15, 2))
                for q in ((0, 1, 2, 3), (4, 5, 6, 7)): d.path([v[i] for i in q], .07, line(DEEP, 1), True)
                d.path([v[8], v[9]], .07, line(DEEP, 1)); [d.path([v[i], v[j]], .07, line(DEEP, 1)) for i, j in ((4, 8), (7, 8), (5, 9), (6, 9), (0, 4), (1, 5), (2, 6), (3, 7))]
            s.rooms = [make(n + "whole", R, whole)]
        s.key = key(n + "key", R) if has("key") else None
        def coin(d):
            d.lathe([(.01, -.09), (.52, -.09), (.52, .09), (.01, .09)], (0, 0, 0), "z", xray(LAND, .96, 0, 1, .1), 40)
            for z in (-.09, .09): d.ring((0, 0, z), .52, .034, line(INK, .95, .3), "z", 40); d.ring((0, 0, z * 1.2), .34, .022, line(RED, 1, .1), "z", 32)
        s.coins = [make(n + "coin0", R, coin)] if has("rent") else []
        s.coins += [s.coins[0].clone(f"{n}coin{i}", R) for i in range(1, 12)] if s.coins else []
        def dome(d):
            r = 11.5; arc = lambda m: [i * math.pi / 2 / m for i in range(m + 1)]
            d.lathe([(r * math.cos(a), r * math.sin(a) * .92) for a in arc(14)], (0, -1.5, -.1), "z", xray(SHOAL, .05, .55, 2.2))
            for q in range(18): b = 2 * math.pi * q / 18; d.path([(r * math.cos(a) * math.cos(b), -1.5 + r * math.cos(a) * math.sin(b), -.1 + r * math.sin(a) * .92) for a in arc(16)], .03, line(DEEP, .75))
            for q in range(6): a = q * math.pi / 2 / 6; d.ring((0, -1.5, -.1 + r * math.sin(a) * .92), r * math.cos(a), .03, line(DEEP, .75), "z", 72)
        s.dome = make(n + "dome", R, dome) if has("shield") else None
        if s.dome or s.halves or s.gap: s.POSE = ((-1.6, -3.6, 4.2), 84, 28, 17), ((-1.2, -3.4, 4.0), 79, 36, 16)
    def update(s, t, f, tr):
        k = s.k; end = SHOTS[k]["to"] + .9; lose = on(t, when(k, "lose"), .6); look = on(t, min(when(k, "rooms"), when(k, "rent")) - .4, .6)
        layers(s.h, f * (1 - .72 * lose)); s.h["shell"].gain *= 1 - .35 * look
        if "garden" in s.h: s.h["garden"].gain *= 1 - .45 * look
        bad = 1 if s.red0 else max(on(t, when(k, "red"), .35), lose); s.mine.gain = f * (1 - bad)
        if s.red: s.red.gain = f * bad * (1 - .65 * look)
        if s.gap: a, b = when(k, "gap"), when(k, "deed"); s.gap.gain = span(t, a, min(end, b + .75 if b > a else end), .3, .5) * f; s.gap.put(size=1 + .05 * math.sin((t - a) * 5))
        if s.halves:
            a, b = min(when(k, "deed"), when(k, "tear") - 1.2), when(k, "tear"); torn, gone = on(t, b + .55, .6), io((t - b - 1.4) / 1.2)
            for i, g in enumerate(s.halves):
                side = 2 * i - 1; g.gain = span(t, a, end, .35, .5) * (1 - gone) * f; g.put((GAPP[0] + side * torn * .75, GAPP[1], GAPP[2] + .7 + (1 - on(t, a, .6)) * 4 + gone * 14)); g.pivot.rotation_euler = (0, side * torn * math.radians(9), TURN)
            if s.crack: s.crack.gain = span(t, b, b + 1.0, .1, .3) * f; s.crack.drawn = clamp((t - b - .05) / .5, .001, 1); s.crack.put((GAPP[0], GAPP[1], GAPP[2] + .7), 1, TURN)
        for i, g in enumerate(s.rooms): a = when(k, "rooms") + .28 * i; g.gain = span(t, a, end, .22, .5) * (.8 + .6 * math.exp(-5 * max(0, t - a))) * f
        if s.key: a = when(k, "key"); q = on(t, a, .9); s.key.gain = span(t, a, min(end, a + 2.4), .3, .5) * f; s.key.put((-3.2 + .2 * q, -13.5, 1.9 + .6 * q), 1.7); s.key.pivot.rotation_euler = (math.radians(95) * io((t - a - .5) / .5), 0, math.radians(34))
        for i, g in enumerate(s.coins):
            a = when(k, "rent") + i * .14; q = io((t - a) / .95); p = [(1, -4.2, 4.6), (4.2, -4.2, 1.6), (-3.8, -4.2, 4.8), (-3.8, -4.2, 1.4)][i % 4]; e = (6.6, -8.4, .1 + .26 * i)
            g.gain = span(t, a, end, .15, .4) * f; g.put((mix(p[0], e[0], q), mix(p[1], e[1], q), mix(p[2], e[2], q) + 3.2 * math.sin(math.pi * q)), mix(1.75, 1.35, q)); g.pivot.rotation_euler = (math.radians(78) * (1 - q ** 4), 0, math.radians(38) + (1 - q) * 2.6)
        if s.dome: a, b = when(k, "shield"), when(k, "lift"); q = io((t - b) / 1.4); s.dome.gain = span(t, a, min(end, b + 1.1), .5, .8) * f; s.dome.put((0, 0, 6 * q), 1 + .06 * q)
        o = s.root.pivot.location; at = lambda x, y, z: (o[0] + x, o[1] + y, o[2] + z)
        tr.update({f"{k}.gap": at(GAPP[0], GAPP[1], GAPP[2] + 2.7), f"{k}.deed": at(GAPP[0], GAPP[1], GAPP[2] + 4.1), f"{k}.dome": at(0, -1.5, 10.6), f"{k}.coins": at(7.0, -8.6, 3.0), f"{k}.key": at(-1, -13.5, 3.6), f"{k}.land": at(-9, -10, -3.2), f"{k}.roof": at(-1.5, 0, 6.5)})

class Vault:
    POSE = ((-.9, 0, .5), 39.5, 17, 8), ((0, 0, -.35), 43, 13, 8)
    def __init__(s, k, o):
        s.k = k; V = s.root = Group(f"v{k}").put(o, 1, math.radians(26)); s.body, s.door, s.wheel = vault(f"v{k}b", V); s.deed = make(f"v{k}deed", V, lambda d: deed(d, (0, 0, 0), 2.5, .04)); a = act(k, "years"); s.n = a["n"] if a else 0; s.ticks = [[], []]
        s.POSE = [(*[(p[0][0], p[0][1], p[0][2])], p[1], p[2], p[3]) for p in Vault.POSE]
        for r in range(2 if act(k, "again") else 1):
            for i in range(s.n):
                a = math.pi / 2 - 2 * math.pi * (i + .5) / s.n; r0 = 4.75 if r else 4.05; r1 = r0 + (.55 if (i + 1) % 10 else .8) * (.6 if r else 1)
                s.ticks[r].append(make(f"v{k}t{r}.{i}", V, lambda d: d.path([(r0 * math.cos(a), -.1, r0 * math.sin(a)), (r1 * math.cos(a), -.1, r1 * math.sin(a))], .03 if r else .055, line(INK if r else RED, .95, .2))))
    def update(s, t, f, tr):
        k = s.k; end = SHOTS[k]["to"] + .9; s.body.gain = s.door.gain = s.wheel.gain = f; a, c, o, y, g = (when(k, x) for x in ("in", "close", "open", "years", "again"))
        shut = io((t - c) / 1.7) * (1 - io((t - o) / 1.3)); s.door.put((-3.1, -.75, 0), 1, math.radians(mix(-118, -30, shut))); s.wheel.pivot.rotation_euler = (0, 3.2 * io((t - c - .4) / 2.0) - 3.2 * io((t - o + .4) / 1.3), 0)
        s.deed.gain = span(t, a, end, .35, .7) * f; q = on(t, a, 1.0); s.deed.put((0, mix(-3.5, 1.3, q), .1), mix(1.5, 1, q))
        for i, b in enumerate(s.ticks[0]): z = y + i * .9 / s.n; b.gain = span(t, z, end, .12, .5) * mix(1, .35, on(t, o - .7 + i * .004, .4)) * f
        for i, b in enumerate(s.ticks[1]): b.gain = span(t, g + i * .7 / s.n, end, .15, .5) * f
        p = s.root.pivot.location; tr.update({f"{k}.door": (p[0] - 3, p[1], p[2] + 3.4), f"{k}.deed": (p[0], p[1], p[2] + 1.6)})

class Term:
    """A title and its years: one tick a year. They fill, get cut short, run out, or start again as a second ring."""
    POSE = ((0, 0, .2), 47, 16, 9), ((0, 0, 0), 42, 9, 8)
    def __init__(s, k, o):
        s.k = k; V = s.root = Group(f"t{k}").put(o, 1, math.radians(13)); s.n = act(k, "years")["n"]; s.m = (act(k, "again") or {}).get("n") or s.n; s.POSE = (((0, 0, .9), 60, 16, 9), ((0, 0, .7), 56, 9, 8)) if act(k, "again") else Term.POSE      # two rings need more room under the headline
        s.deed = make(f"t{k}deed", V, lambda d: deed(d, (0, 0, 0), 3.5, .04)); s.ticks = [[], []]
        s.rings = [make(f"t{k}ring{i}", V, lambda d: d.ring((0, 0, 0), r, .022, line(INK, .5, .3), "y", 96)) for i, r in enumerate((3.72, 4.98))]
        for r in range(2 if act(k, "again") else 1):
            for i in range(s.m if r else s.n):                       # a year takes the same room in both rings
                a = math.pi / 2 - 2 * math.pi * (i + .5) / (max(s.n, s.m) if r else s.n); r0 = 5.08 if r else 3.86; r1 = r0 + (.62 if (i + 1) % 10 else .95) * (.7 if r else 1)
                s.ticks[r].append((make(f"t{k}t{r}.{i}", V, lambda d: d.path([(r0 * math.cos(a), -.1, r0 * math.sin(a)), (r1 * math.cos(a), -.1, r1 * math.sin(a))], .07 if s.n < 60 else .045, line(DEEP, .98, .2))), a))
    def update(s, t, f, tr):
        k = s.k; end = SHOTS[k]["to"] + .9; y, c, o, g = (when(k, x) for x in ("years", "cut", "out", "again")); keep = act(k, "cut")["n"] if act(k, "cut") else s.n
        s.deed.gain = f * (1 - .55 * on(t, o + .9, .5) * (1 - on(t, g, .5))); s.rings[0].gain = f; s.rings[1].gain = f * on(t, g, .4)
        for i, (b, a) in enumerate(s.ticks[0]):
            z = y + i * 1.0 / s.n; gain = span(t, z, end, .12, .5); b.red = 0; far = 0
            if i >= keep: q = on(t, c + (i - keep) * .6 / max(1, s.n - keep) + .35, .6); b.red = on(t, c, .25); gain *= 1 - q; far = q * 1.6       # what the law does not leave
            else: w = o + i * .9 / keep; b.red = on(t, w - .1, .15); gain *= 1 - .8 * on(t, w + .05, .25)                             # one year after the other is used up
            b.gain = gain * f; b.put((far * math.cos(a), 0, far * math.sin(a)))
        for i, (b, a) in enumerate(s.ticks[1]): b.gain = span(t, g + i * .9 / s.m, end, .15, .5) * f
        p = s.root.pivot.location; tr.update({f"{k}.deed": (p[0], p[1], p[2] + 2.4), f"{k}.ring": (p[0], p[1], p[2] + 5.0)})

class Country:
    """lands.py has cut it: inner (the rest), zone (the part a rule covers, may be empty), others (the neighbours), pins by name."""
    POSE = ((0, 0, 0), 98, 10, 50), ((0, 0, 0), 91, 17, 43)
    def __init__(s, k, o):
        s.k, s.o = k, o; m = ST["lands"][SHOTS[k]["country"]]; R = s.root = Group(f"c{k}").put(o); n = f"c{k}."
        def lay(name, polys, h, mat, ed, r):
            def draw(d):
                for rings in polys: d.slab(rings, 0, h, mat, ed, r)
            return make(n + name, R, draw)
        s.others = lay("others", m["others"], .05, xray(SHOAL, .20, 0, 1, .6), line(MUTED, .55, .6), .03); s.inner = lay("inner", m["inner"] + m["zone"], .3, xray(LAND, .80, 0, 1, .4), line(INK, .95, .4), .05)
        s.zone = lay("zone", m["zone"], 1.0, xray(RED, .22, .35, 1.6, .5), line(RED, .95, .4), .05) if act(k, "zone") else None
        s.all = lay("all", m["inner"] + m["zone"], 1.0, xray(RED, .20, .35, 1.6, .5), line(RED, .95, .4), .05) if act(k, "all") else None
        def grid(d):
            for i in range(-14, 15): d.path([(i * 5, -70, -.05), (i * 5, 70, -.05)], .016, line(INK, .18)); d.path([(-70, i * 5, -.05), (70, i * 5, -.05)], .016, line(INK, .18))
        s.grid = make(n + "grid", R, grid); s.pins = []
        for a in SHOTS[k]["acts"]:
            if a["do"] != "pin": continue
            def pin(d):
                tri = [(math.sin(q) * 1.0, 0, 3.1 + math.cos(q) * 1.0) for q in (0, 2 * math.pi / 3, 4 * math.pi / 3)]; d.path([(0, 0, 0), (0, 0, 2.5)], .05, line(INK, 1, .2)); d.mesh(tri, [(0, 1, 2)], xray(LAND, .95, 0, 1, .1)); d.path(tri, .10, line(INK, 1, .1), True); d.ball((0, -.1, 3.1), .20, line(RED, 1, .1))
            x, y = m["pins"][a["place"]]; s.pins.append((make(f"{n}pin{len(s.pins)}", R, pin).put((x, y, .3)), a["at"], (x, y)))
    def update(s, t, f, tr):
        k = s.k; s.others.gain = .6 * f; s.grid.gain = s.inner.gain = f
        for g, a in ((s.zone, when(k, "zone")), (s.all, when(k, "all"))):
            if g: r = 1.9 * on(t, a, 1.4); g.gain = f if r > .01 else 0; g.put(size=(1, 1, max(.001, r)))
        for j, (g, a, (x, y)) in enumerate(s.pins):
            q = on(t, a, .5); g.gain = f * on(t, a, .25); g.put((x, y, .3 + (1 - q) * 6)); tr[f"{k}.pin{j}"] = (s.o[0] + x, s.o[1] + y, s.o[2] + 4.2)
        tr[f"{k}.country"] = (s.o[0], s.o[1], s.o[2] + 2)

KINDS = {"house": House, "vault": Vault, "term": Term, "country": Country}

def build():
    if HOME == "row": build_row()
    elif HOME == "pair": build_pair()
    elif HOME == "balloons": build_balloons()
    j = 0
    for k, s in enumerate(SHOTS):
        if s["set"] in KINDS: S["shot"][k] = KINDS[s["set"]](k, PLACES[j % 2]); j += 1

def home_poses():
    if HOME == "balloons": return NEAR, NEAR, NEAR
    if HOME == "pair": c = (-1.6, -3, 10.2); return [(c, 126, 31, 20), ((-1.7, -3, 9.6), 117, 36.5, 20), ((-1.6, -3, 9.6), 143, 31, 20)]
    c = (.6 if N < 4 else .8, 0, -3.4); d = 147 if N > 2 else 138; return [(c, d, 15, 13), (c, d - 4, 21, 13), (c, d, 22, 13)]
def poses(k):
    """Where the camera stands when the shot begins and when it ends."""
    s = SHOTS[k]; h0, h1, h2 = home_poses()
    if s["set"] == HOME: return (h0, h1) if k == 0 else (h2, h0)
    if s["set"] == "bill":
        x, y, z = AT[s["case"]]; lift = 1.2 if act(k, "take") else .6; zz = z + 7.1 - (4 - L) * .55; return ((x + .6, -1, zz + lift * .3), 82, 21, 13), ((x + .6, -1, zz), 75, 30, 12)
    o, (a, b) = PLACES[[q for q in S["shot"]].index(k) % 2], S["shot"][k].POSE; m = lambda p: (tuple(u + v for u, v in zip(p[0], o)), *p[1:]); return m(a), m(b)

def push(a, b, k=.62):
    """A pose most of the way from a to b: where the camera is after the first second."""
    return tuple(mix(u, v, k) for u, v in zip(a[0], b[0])), math.exp(mix(math.log(a[1]), math.log(b[1]), k)), mix(a[2], b[2], k), mix(a[3], b[3], k)

def cams():
    keys = []
    for k, s in enumerate(SHOTS):
        if s["set"] == "balloons": keys += balloon_keys(k); continue
        a, b = poses(k); last = k == len(SHOTS) - 1; t0 = s["from"] + (1.0 if k else -.5); t1 = END + .1 if last else s["to"] - .05
        if k == 0: keys += [(-.5, *a), (0, *a)]; t0 = 0
        else: keys.append((t0, *a))
        if k == 0 and t1 > 2.4: keys.append((.85, *push(a, b)))       # the first second moves: most of the way in at once, then the slow drift
        if t1 - t0 > .4: keys.append((t1, *b))
    return Path(keys)

def update(t):
    S["cam"] = S.get("cam") or cams(); last = len(SHOTS) - 1
    def win(k): return span(t, -5 if k == 0 else SHOTS[k]["from"], 1e9 if k == last else SHOTS[k]["to"] + .8, .7, .7)
    home = max(win(0), win(last)); tr = {}
    if HOME == "balloons" and SHOTS[1]["set"] == HOME: home = max(home, 1 if t < SHOTS[1]["from"] + 1 else win(1))       # the first two shots are one take
    {"row": update_row, "pair": update_pair, "balloons": update_balloons}[HOME](t, home, win, io((t - (END - .75)) / .6), tr)
    for k, s in S["shot"].items(): s.update(t, win(k), tr)
    tgt, dist, az, el = S["cam"].at(t); sway = .4 * math.sin(2 * math.pi * round(END / 7.8) * t / END)     # whole turns, so the last frame meets the first
    return (tgt, dist, az + sway, el), tr
