"""Shortens the pauses of a recorded voice by a given number of seconds, and moves its word times along.

usage: python3 tools/reel/tighten.py content/reels/<slug> <seconds>

For a reel that came out a second or two over the limit: no word changes and nothing is voiced again. Only the longest
pauses are shortened, all down to the same length, and never below FLOOR; if that is not enough it changes nothing and
exits 1. The first recording stays beside it as voice-raw.mp3 and alignment-raw.json, and is always what gets cut.
"""
import json, os, re, shutil, subprocess, sys

FLOOR = .30                                                 # seconds of silence that always stay
QUIET = "silencedetect=noise=-42dB:d=0.3"


def pauses(mp3):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", mp3, "-af", QUIET, "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    a = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", r.stderr)]
    b = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r.stderr)]
    return [(s, e) for s, e in zip(a, b) if s > .2]


def cuts(found, need):
    """[(from, to)] to take out, from the middle of each pause, or None when the pauses can't give that much."""
    give = lambda cap: sum(max(0, e - s - cap) for s, e in found)
    if give(FLOOR) < need:
        return None
    lo, hi = FLOOR, max(e - s for s, e in found)
    for _ in range(40):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if give(mid) >= need else (lo, mid)
    return [((s + e) / 2 - (e - s - lo) / 2, (s + e) / 2 + (e - s - lo) / 2) for s, e in found if e - s - lo > .005]


def tighten(folder, need):
    mp3, al = os.path.join(folder, "voice.mp3"), os.path.join(folder, "alignment.json")
    raw, raw_al = os.path.join(folder, "voice-raw.mp3"), os.path.join(folder, "alignment-raw.json")
    if os.path.exists(raw):
        return False                                        # shortened once already
    gone = cuts(pauses(mp3), need)
    if not gone:
        return False
    shutil.copy(mp3, raw); shutil.copy(al, raw_al)
    edges = [0.0] + [x for c in gone for x in c]
    keep = [(edges[i], edges[i + 1] if i + 1 < len(edges) else None) for i in range(0, len(edges), 2)]
    graph = "".join(f"[0:a]atrim=start={a:.4f}" + (f":end={b:.4f}" if b else "") + f",asetpts=PTS-STARTPTS[p{i}];" for i, (a, b) in enumerate(keep))
    graph += "".join(f"[p{i}]" for i in range(len(keep))) + f"concat=n={len(keep)}:v=0:a=1[a]"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", raw, "-filter_complex", graph, "-map", "[a]", "-c:a", "libmp3lame", "-b:a", "192k", mp3], check=True)
    d = json.load(open(raw_al, encoding="utf-8"))
    moved = lambda t: round(t - sum(min(max(t - a, 0), b - a) for a, b in gone), 3)
    for k in ("character_start_times_seconds", "character_end_times_seconds"):
        d[k] = [moved(t) for t in d[k]]
    json.dump(d, open(al, "w", encoding="utf-8"))
    print(f"{len(gone)} pauses shortened, {sum(b - a for a, b in gone):.2f} s in all", flush=True)
    return True


if __name__ == "__main__":
    sys.exit(0 if tighten(sys.argv[1], float(sys.argv[2])) else "the pauses can't give that much")
