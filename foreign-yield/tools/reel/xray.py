"""Turns a shot list into an X-ray reel: story.json + the voice's word times -> reel.json (the type) and film.json (the 3D film).

usage: python3 tools/reel/xray.py content/reels/<slug>            writes both files; exit 1 and a list of problems if the story can't work
       python3 tools/reel/xray.py content/reels/<slug> --check    before there is a voice: the same checks, times guessed from the words
The format of story.json is in tools/producer/WRITE-XRAY.md. A story never holds a second or a coordinate: every moment is a
phrase of voice.txt, every place on screen is worked out here. The film is drawn by Okuma-Works/render, xray/story.py.
"""
import json, math, os, re, sys

ACTS = {"row": {"names", "ask"}, "pair": {"same", "deed", "none", "both"}, "bill": {"add", "take", "bar", "price"}, "house": {"red", "gap", "deed", "rooms", "key", "rent", "shield", "lift", "tear", "lose"},
        "vault": {"in", "close", "years", "open", "again"}, "term": {"years", "cut", "out", "again"}, "country": {"zone", "all", "pin"},
        "balloons": {"fill", "one", "rise", "away", "bare", "pop"}}
SOUND = {"add": "land", "take": "lift", "bar": "slice", "price": "line-draw", "red": "zone", "gap": "line-draw", "deed": "land", "none": "land", "same": "lock", "rooms": "verdict-row", "key": "lock", "rent": "tick", "shield": "lift", "lift": "lift",
         "cut": "slice", "out": "tick", "tear": "slice", "lose": "zone", "in": "land", "close": "lock", "open": "lock", "again": "tick", "zone": "zone", "all": "zone", "pin": "lock",
         "fill": "lift", "one": "lock", "rise": "lift", "away": "lift", "bare": "line-draw", "pop": "stamp"}
# where a name sits beside the part it belongs to: dx, dy, side
SPOT = {"gap": (0, -44, "mid"), "deed": (0, -40, "mid"), "dome": (0, -46, "mid"), "coins": (30, -60, "left"), "key": (0, -70, "mid"), "land": (26, 62, "right"), "roof": (0, -70, "mid"), "door": (0, -60, "mid"), "country": (0, 0, "mid"), "price": (-40, -40, "mid"), "top": (-40, -60, "left"), "ring": (0, -50, "mid"), "balloon": (0, 46, "mid")}
LEAVES = {"balloon": "rise", "dome": "lift", "deed": "tear", "gap": "deed"}                   # a name goes with the part it belongs to
LIMIT = 59.5                                                # seconds a reel may last
PACE = 1.19                                                 # the voice (Michael, eleven_v4) against the times guessed from the words; measured on nine reels
CALM = 3.2                                                  # longest stretch, in seconds, with nothing new on screen
ms = lambda s: round(s * 1000)
plain = lambda s: re.sub(r"[^a-z0-9 ]", "", s.lower().replace("-", " ").replace("’", "'")).split()


def words(folder, guess):
    """[(word, start, end)] on the voice's clock."""
    text = " ".join(open(os.path.join(folder, "voice.txt"), encoding="utf-8").read().split())
    if guess:
        out, t = [], 0.0
        for w in text.split():
            d = PACE * (.05 + .042 * len(w))
            out += [(p, t, t + d) for p in plain(w)]; t += d + PACE * (.42 if w[-1] in ".?!" else .16 if w[-1] in ",:;" else .02)
        return out
    a = json.load(open(os.path.join(folder, "alignment.json"), encoding="utf-8")); c, s, e = a["characters"], a["character_start_times_seconds"], a["character_end_times_seconds"]
    out, i = [], 0
    while i < len(c):
        if c[i].isspace(): i += 1; continue
        j = i
        while j < len(c) and not c[j].isspace() and c[j] != "-": j += 1
        j = max(j, i + 1); out += [(p, s[i], e[j - 1]) for p in plain("".join(c[i:j]))]; i = j
    return out


class Story:
    def __init__(s, folder, guess=False):
        s.folder, s.bad, s.W, s.least = folder, [], words(folder, guess), .6 if guess else .95; s.d = json.load(open(os.path.join(folder, "story.json"), encoding="utf-8"))
        s.H, s.F, s.L, s.ST, s.R, s.C, s.src = [], [], [], [], [], [], []
        if re.search(r"[ÂÃ][\u0080-\u00bf]|â€", json.dumps(s.d, ensure_ascii=False)): s.bad.append("story.json holds broken characters (such as Â·); write it again as UTF-8")
        if s.d.get("shots"): s.build(guess)
        else: s.bad.append("story.json has no shots")

    def find(s, phrase, lo=0, hi=None):
        p, hi = plain(phrase or ""), len(s.W) if hi is None else hi
        for i in range(lo, hi - len(p) + 1):
            if p and [w[0] for w in s.W[i:i + len(p)]] == p: return i, i + len(p)
        return None

    def time(s, item, k, need=True):
        """The moment of an act or a line: {"say": phrase} starts with the phrase, {"after": phrase} when it has been said; "plus" seconds."""
        key = "after" if "after" in item else "say"; f = s.find(item.get(key), *s.span[k])
        if not f:
            if need: s.bad.append(f"shot {k + 1}: \"{item.get(key)}\" is not in the words spoken during this shot")
            return s.start[k] + .5
        return max((s.W[f[1] - 1][2] if key == "after" else s.W[f[0]][1] - .08) + item.get("plus", 0), 0)

    def head(s, t0, t1, text, **k):
        text = re.sub(r"\*([^*\n]+)\*([.,:;?!]+)", r"*\1\2*", text) if text else text      # a stop outside the stars would stand apart from its word
        s.H.append(dict(text=text, at=[ms(x) for x in t0] if isinstance(t0, list) else ms(t0), out=ms(t1) if t1 else None, **k))
    def label(s, t0, t1, text, track, **k): s.L.append(dict(text=text, track=track, at=ms(t0), out=ms(t1) if t1 else None, **k))
    def cue(s, t, e): s.C.append({"t": ms(t), "event": e})

    def build(s, guess):
        d, sh = s.d, s.d["shots"]; home, cases = sh[0].get("set"), d.get("cases") or []
        if home not in ("row", "pair", "balloons") or sh[-1].get("set") != home: return s.bad.append("the first and the last shot are the same set, \"row\", \"pair\" or \"balloons\": that is how the reel loops")
        if any(x.get("set") in ("row", "pair") for x in sh[1:-1]): s.bad.append("\"row\" and \"pair\" only open and close the reel")
        if home == "row" and not 2 <= len(cases) <= 4: return s.bad.append("\"row\" needs 2 to 4 cases")
        if home == "pair" and len(d.get("buyers") or []) != 2: return s.bad.append("\"pair\" needs two buyers")
        if not 4 <= len(sh) <= 9: s.bad.append(f"{len(sh)} shots; 4 to 9 is the range")
        # when each shot begins
        s.span, s.start, i = [], [], 0
        for k, x in enumerate(sh):
            f = (0, 0) if k == 0 else s.find(x.get("say"), i)
            if not f: return s.bad.append(f"shot {k + 1} starts on \"{x.get('say')}\", which voice.txt does not say after shot {k}")
            i = f[0] + 1; s.span.append([f[0], None]); s.start.append(0.0 if k == 0 else max(0, s.W[f[0]][1] - .5))
        for k in range(len(sh)): s.span[k][1] = s.span[k + 1][0] if k + 1 < len(sh) else len(s.W)
        said = s.W[-1][2]; ask = d.get("ask") or {}
        q = s.time({"say": ask.get("question", "")}, len(sh) - 1, False) if s.find(ask.get("question", ""), *s.span[-1]) else said - 1.6
        s.ask = q; s.end = round(math.ceil((max(said + 2.1, q + 3.9)) * 10) / 10, 2); s.stop = s.start[1:] + [s.end]
        if s.end > LIMIT: s.bad.append(f"the reel would last {s.end:.0f} seconds; 59 is the limit, so cut words")
        price, cur = 0, ""
        if home == "row":
            m = re.fullmatch(r"(\D*)([\d,]+)(\D*)", str(d.get("price", "")).strip())
            if not m: return s.bad.append("\"price\" must be the price they all pay, such as \"US$500,000\"")
            cur, price = m[1], int(m[2].replace(",", ""))
        tops = [sum(a.get("percent", 0) for a in x.get("acts", []) if a.get("do") in ("add", "take")) for x in sh]
        s.pct = next((p for p in (1, 2, 4) if max(tops) / p <= 15), None)
        if not s.pct: return s.bad.append("a bill above 60% of the price does not fit its tower")
        film = []
        for k, x in enumerate(sh):
            kind, a0, a1 = x.get("set"), s.start[k], s.stop[k]; last = k == len(sh) - 1; out = a1 - .12 if not last else s.end - .6
            if kind not in ACTS: s.bad.append(f"shot {k + 1}: no set called \"{kind}\" (there are {', '.join(ACTS)})"); continue
            if a1 - a0 < 1.9: s.bad.append(f"shot {k + 1} lasts {a1 - a0:.1f} s; the camera needs at least 2")
            f = {"set": kind, "from": round(a0, 3), "to": round(a1, 3), "acts": []}
            if kind == "bill":
                f["case"] = int(x.get("case", 0)) - 1
                if not 0 <= f["case"] < len(cases): s.bad.append(f"shot {k + 1}: \"case\" is the number of one of the cases"); continue
                if any(y.get("case") == f["case"] for y in film): s.bad.append(f"shot {k + 1}: case {f['case'] + 1} already had its shot")
            if kind == "country": f["country"] = x.get("country", ""); f["zone"] = x.get("zone")
            if x.get("ground"): f["ground"] = x["ground"]
            if x.get("kicker"): s.head(a0 + .25, out, None, kicker=x["kicker"])
            elif kind == "bill": s.head(a0 + .25, out, None, kicker=f"{f['case'] + 1} · {cases[f['case']]['name']}")
            adds, sums, pins = [], 0, 0
            for a in x.get("acts", []):
                do = a.get("do")
                if do not in ACTS[kind]: s.bad.append(f"shot {k + 1}: \"{kind}\" can't do \"{do}\" (it can {', '.join(sorted(ACTS[kind]))})"); continue
                t = s.start[k] if do == "both" else s.time(a, k); b = {"do": do, "at": round(t, 3), **({"paper": True} if do == "both" and a.get("paper") else {})}
                if do in ("add", "take"):
                    if not a.get("percent"): s.bad.append(f"shot {k + 1}: \"{do}\" needs its percent of the price"); continue
                    b["blocks"] = round(a["percent"] / s.pct, 4); lo, sums = sums, sums + a["percent"]; seg = f"seg{f['case']}.{len(adds)}"
                    if a.get("label"): adds.append((t + (.75 if do == "add" else 1.4), a["label"], a.get("sub"), seg, sums / s.pct))
                    else: adds.append(None)
                    for j in range(min(4, math.ceil(b["blocks"]))): s.cue(t + .05 + j * .3, "land" if do == "add" else "land")
                if do in ("years", "cut") or do == "again" and a.get("n"): b["n"] = int(a.get("n", 0)); s.bad += [] if 1 <= b["n"] <= 100 else [f"shot {k + 1}: \"{do}\" needs n, from 1 to 100"]
                if do == "fill": b["n"] = int(a.get("n", 60)); s.bad += [] if 1 <= b["n"] <= 300 else [f"shot {k + 1}: \"fill\" draws 1 to 300 balloons"]
                if do == "bar": b["old"] = bool(a.get("old"))
                if do == "pin":
                    b["place"], b["lonlat"] = a.get("place", "?"), a.get("lonlat"); s.bad += [] if b["lonlat"] else [f"shot {k + 1}: a pin needs lonlat"]
                    s.label(t + .35, out, b["place"].upper(), f"{k}.pin{pins}", dx=34, dy=-30); pins += 1
                if do == "names" and home == "row":
                    for j, c in enumerate(cases): u = t + .42 * j; f["acts"].append({"do": "name", "at": round(u, 3)}); s.label(u, out, f"{j + 1} {c['name']}", f"pod{j}", side="mid", leader=False, size=23, maxY=1388); s.cue(u, "tick")
                    if t > 2.4: s.label(.7, t - .1, f"ONE BLOCK = {cur}{price * s.pct / 100:,.0f}", "base0", dx=-40, dy=70, side="right")
                    continue
                if do == "ask":
                    for j in range(len(cases)): s.label(t + .16 * j, out, "?", f"cap{j}", dx=0, dy=72, side="mid", leader=False, plate=False, red=True, size=72, figure=True)
                f["acts"].append(b); s.cue(t, SOUND.get(do, "lock"))
            if kind == "term" and not any(b["do"] == "years" for b in f["acts"]): s.bad.append(f"shot {k + 1}: \"term\" needs the act \"years\"")
            if kind == "house": s.lively(k, f, film)
            if kind == "pair" and k == 0: s.buyers(f, out)
            s.show(x, k, kind, a0, out, f, adds, sums, price)
            if x.get("source") or kind not in ("row", "pair") and not (kind == home and k == 0):
                src = x.get("source") or []
                if not src: s.bad.append(f"shot {k + 1} shows no source; give the law or the office in capitals")
                rows = []
                for n in ([src] if isinstance(src, str) else src)[:2]:
                    note = n.startswith("note:"); n = n[5:].strip() if note else n
                    if not note and n not in s.src: s.src.append(n)
                    if len(n) > 46: s.bad.append(f"shot {k + 1}: the source line \"{n}\" is {len(n)} letters and would be cut off; 46 fit")
                    rows.append({"n": None if note else s.src.index(n) + 1, "text": n})
                if rows: s.R.append(dict(sources=rows, at=ms(min(a0 + 1.3, a1 - 1)), out=ms(min(out, s.ask - .25) if last else out), **({"y": 1278} if len(rows) > 1 else {})))
            if k: s.cue(a0 + .1, "camera-move")
            film.append(f)
        s.film_last = film[-1] if film else {"acts": []}
        if not s.bad: s.closing(home, cases, sh, ask)
        s.film = {"end": s.end, "pct": s.pct, "cases": len(cases) if home == "row" else 0, "shots": film}
        s.calm(CALM + (.5 if guess else 0))

    def lively(s, k, f, film):
        """The same house again and again is a slide show: every house shot brings two things of its own."""
        mine = {a["do"] for a in f["acts"]}; before = [x for x in film if x["set"] == "house"]
        if before and len(mine) < 2: s.bad.append(f"shot {k + 1}: every \"house\" shot after the first needs at least two different acts; with fewer, use another set (\"term\" for years, \"vault\", \"country\") or join it to the shot before")
        if len(before) >= 3: s.bad.append(f"shot {k + 1}: the fourth \"house\" shot; three are the most, so show this with another set")
        if before and film[-1] is before[-1] and mine <= {a["do"] for a in before[-1]["acts"]}: s.bad.append(f"shot {k + 1} shows the house doing what shot {k} already showed")

    def buyers(s, f, out):
        at = {a["do"]: a["at"] for a in f["acts"]};
        if set(at) - {"same"} != {"deed", "none"}: return s.bad.append("the opening \"pair\" needs both acts: \"deed\" (the top buyer has the title) and \"none\" (the other has not)")
        for b, track, t, red in ((s.d["buyers"][0], "upper", at["deed"], False), (s.d["buyers"][1], "lower", at["none"], True)):
            s.label(.2, t, b["name"], track, dx=26, dy=62, leader=False, quiet=True); s.label(t, out, b["name"], track, sub=b["is"], dx=26, dy=76, leader=False, red=red)

    def show(s, x, k, kind, a0, out, f, adds, sums, price):
        """The headline slot holds one thing at a time, so each line leaves when the next one comes."""
        slot = sorted(((s.time(i, k), n, i) for n, i in enumerate(x.get("show", [])) if "head" in i or "figure" in i), key=lambda q: q[0]); fig = None
        kick = bool(x.get("kicker") or kind == "bill")
        for n, (t, _, i) in enumerate(slot):
            end = min(out, slot[n + 1][0] - .15) if n + 1 < len(slot) else out
            if "leadSay" in (slot[n + 1][2] if n + 1 < len(slot) else {}): end = min(end, s.time({"say": slot[n + 1][2]["leadSay"]}, k) - .15)
            if end - t < s.least: s.bad.append(f"shot {k + 1}: \"{i.get('head') or i.get('figure')}\" is on screen for {max(0, end - t):.1f} s; it needs 1")
            if "head" in i:
                lines = i["head"].split("\n")
                if len(lines) > 2 or any(len(l.replace("*", "")) > 23 for l in lines): s.bad.append(f"shot {k + 1}: \"{i['head']}\" is too long; two lines of at most 23 characters")
                t2 = s.time({"say": i["say2"]}, k) if i.get("say2") and len(lines) == 2 else None; s.head([t, t2] if t2 and t2 > t else t, end, i["head"], **({"top": 366} if kick else {}))
            else:
                fig = t; top = 446 if i.get("lead") or kick else 372
                g = dict(text=i["figure"], at=ms(t), out=ms(end), top=top, size=160)
                if i.get("unit"): g["unit"] = " " + i["unit"].strip()
                if i.get("lead"): g.update(lead=re.sub(r"\*([^*\n]+)\*([.,:;?!]+)", r"*\1\2*", i["lead"]), leadAt=ms(s.time({"say": i["leadSay"]}, k) if i.get("leadSay") else max(a0 + .5, t - 1.2)))
                if kind == "term" and i.get("lead") and len(i.get("small", "")) > 16: s.bad.append(f"shot {k + 1}: \"{i['small']}\" runs into the ring; under a figure with a \"lead\" the small line has at most 16 characters here")
                if i.get("small"): g["small"] = [dict(text=i["small"], at=ms(t + .6))]
                s.F.append(g); n_ = re.sub(r"[^\d.]", "", i["figure"])
                if kind == "bill" and sums and n_:
                    want = price * sums / 100; f["figure"] = i["figure"]
                    if abs(float(n_) - want) > .012 * want: s.bad.append(f"shot {k + 1}: the tower shows {sums:g}% of the price, which is {want:,.0f}, but the figure says {i['figure']}")
        swap = min([a["at"] - 1.4 for a in f["acts"] if a["do"] == "bar" and a["old"]], default=out)      # the tower leaves with the house it belonged to
        out_ = out; out = min(out, swap)
        for a in adds:
            if a: s.label(a[0], fig - .25 if fig and a[4] > 12.5 and fig - .25 > a[0] + .9 else out, a[1], a[3], dx=-52, side="left", red=True, **({"sub": a[2]} if a[2] else {}))
        out = out_
        for i in x.get("show", []):
            if "stamp" in i:
                t = s.time(i, k); size = 92 if len(i["stamp"]) < 7 else 56 if "\n" in i["stamp"] else 52; w = max(map(len, i["stamp"].split("\n"))) * size * .80 + 70
                s.ST.append(dict(text=i["stamp"], at=ms(t), out=ms(min(out, t + 2.4)), left=round(max(80, min(920 - w, 455 - w / 2))), top=860 if kind != "bill" or size > 60 else 1110, size=size))
            if "label" in i:
                on = i.get("on", ""); t = s.time(i, k)
                if on not in SPOT: s.bad.append(f"shot {k + 1}: a label can sit on {', '.join(SPOT)}, not on \"{on}\""); continue
                dx, dy, side = SPOT[on]; gone = min([a["at"] + .2 for a in f["acts"] if a["do"] == LEAVES.get(on) and a["at"] > t], default=out); s.label(t, min(out, gone), i["label"], f"{on}{f['case']}" if kind == "bill" else f"{k}.{on}", dx=dx, dy=dy, side=side, maxY=1225 if x.get("source") and not isinstance(x["source"], str) and len(x["source"]) > 1 else 1270, **({"red": True} if i.get("red") else {}), **({"sub": i["sub"]} if i.get("sub") else {}))

    def closing(s, home, cases, sh, ask):
        d, last, e = s.d, len(sh) - 1, s.end
        if not (ask.get("question") and ask.get("comment")): return s.bad.append("\"ask\" needs a question and a comment line")
        for h in s.H:                                       # the last headline makes room for the question
            t = h["at"][0] if isinstance(h["at"], list) else h["at"]
            if t >= ms(s.start[-1]) and h.get("out") and h["out"] > ms(s.ask - .15): h["out"] = ms(s.ask - .15)
        s.head(s.ask, e - .6, ask["question"]); s.head(s.ask + 1.0, e - .6, ask["comment"], top=412)
        if home == "row":
            figs = {f["case"]: f["figure"] for f in s.shots_with_figures(sh)}; num = {c: float(re.sub(r"[^\d.]", "", v)) for c, v in figs.items()}
            for n, (c, v) in enumerate(sorted(figs.items())): big = num[c] == max(num.values()); s.label(s.start[-1] + .9 + .1 * n, e - .6, v, f"top{c}", dx=0, dy=-30, side="mid", leader=False, plate="soft", red=big, size=52 if big else 44, figure=True, quiet=n > 0)
            for j, c in enumerate(cases): s.label(s.start[-1] + .9, e - .5, f"{j + 1} {c['name']}", f"pod{j}", side="mid", leader=False, size=23, maxY=1288, quiet=True)
        elif home == "pair":
            named = plain(" ".join(b.get(q, "") for b in d["buyers"] for q in ("endName", "endIs")))
            if not all(b.get("endName") for b in d["buyers"]): s.bad.append("both buyers need \"endName\" (and \"endIs\" if it helps): in the last shot the two houses are the two answers to the question")
            else: s.bad += [f"the viewer is asked to comment \"{w}\", but neither house is called that at the end (endName, endIs)" for w in re.findall(r"\*([^*]+)\*", ask["comment"]) if not all(any(n.startswith(q) for n in named) for q in plain(w))]
            for b, track, red in ((d["buyers"][0], "upper", any(a["do"] == "both" and not a.get("paper") for a in s.film_last["acts"])), (d["buyers"][1], "lower", True)): s.label(s.start[-1] + .9, e - .6, b.get("endName", b["name"]), track, sub=b.get("endIs", b["is"]), dx=26, dy=76, leader=False, red=red, maxY=1288)
        H = [h for h in s.H if h["text"]]; hook = d.get("hook", ""); lines = hook.split("\n")
        if len(lines) > 2 or any(len(l.replace("*", "")) > 23 for l in lines) or not hook: s.bad.append("\"hook\" is two lines of at most 23 characters, the words that matter in *stars*")
        s.H.insert(0, dict(text=hook, at=0, out=ms(s.stop[0] - .12), present=True, ulAt=ms(min(s.stop[0] - 1.2, 4.6)))); s.head(e - .55, None, hook, ulAt=99000)

    def shots_with_figures(s, sh):
        for k, x in enumerate(sh):
            if x.get("set") == "bill":
                f = next((i["figure"] for i in x.get("show", []) if "figure" in i), None)
                if f: yield {"case": int(x["case"]) - 1, "figure": f}

    def calm(s, limit):
        """No stretch where only the voice carries on."""
        t = sorted({0.0, s.end, s.ask, s.ask + 1, *(f.get("leadAt", 0) / 1000 for f in s.F), *(f["at"] / 1000 + .9 for f in s.F), *(q["at"] / 1000 for f in s.F for q in f.get("small", [])), *(r["at"] / 1000 for r in s.R), *(c["t"] / 1000 for c in s.C), *(x["at"] / 1000 for x in s.F + s.L + s.ST), *(x / 1000 for h in s.H if h["text"] for x in (h["at"] if isinstance(h["at"], list) else [h["at"]]))})
        for a, b in zip(t, t[1:]):
            if b - a > limit:
                said = " ".join(w[0] for w in s.W if a <= w[1] < b); s.bad.append(f"nothing new happens for {b - a:.1f} s, while the voice says \"{said}\"; add an act or a line there")

    def spec(s):
        d = s.d
        return {"title": d["title"], "station": d["station"], "sheet": False, **({"place": d["place"]} if d.get("place") else {}), "status": "made from story.json by tools/reel/xray.py; change that file, not this one",
                "bed": d.get("bed", "../_soundtrack-candidates/bed-a-felt-piano.mp3"), "bedVolume": .16, "tail": ms(s.end - s.W[-1][2]), "coverAt": ms(max(1, s.stop[0] - .75)), "display": d.get("display", []), "loop": True,
                "scenes": [{"type": "xray", "data": {"film": {"dir": "film"}, "heads": s.H, "figures": s.F, "labels": s.L, "chips": [], "stamps": s.ST, "rails": s.R,
                            "end": {"follow": (d.get("ask") or {}).get("follow", "Follow @foreignyield before you buy"), "at": ms(s.ask + .1), "out": ms(s.end - .6)}, "cues": sorted(s.C, key=lambda c: c["t"])}}]}


def texts(folder):
    """Every word a viewer reads, for the fact gate."""
    d = json.load(open(os.path.join(folder, "story.json"), encoding="utf-8")); out = [d.get("hook", ""), d.get("station", ""), str(d.get("price", "")), *[str(v) for b in (d.get("buyers") or []) + (d.get("cases") or []) for v in b.values()], *[str(v) for v in (d.get("ask") or {}).values()], *[p[1] for p in d.get("display", [])]]
    for x in d.get("shots", []):
        out += [x.get("kicker", ""), *[str(a[k]) for a in x.get("acts", []) for k in ("percent", "label", "sub", "n", "place") if a.get(k)], *[str(i[k]) for i in x.get("show", []) for k in ("head", "figure", "unit", "lead", "small", "stamp", "label", "sub") if i.get(k)]]
    return "\n".join(o for o in out if o)


if __name__ == "__main__":
    folder, guess = sys.argv[1], "--check" in sys.argv
    try: s = Story(folder, guess)
    except (OSError, ValueError, KeyError, TypeError) as e: sys.exit(f"story.json can't be read: {type(e).__name__} {e}")
    if s.bad: print("\n".join(s.bad)); sys.exit(1)
    if not guess:
        for n, v in (("reel.json", s.spec()), ("film.json", s.film)): json.dump(v, open(os.path.join(folder, n), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"story: passed, {len(s.film['shots'])} shots, {s.end:.1f} s")
