"""The sound of a reel: voice (if any), music bed, and recorded effects on the kit's own cues.
usage: python3 tools/reel/sound.py --master <in.mp4> <out.mp4>      (loudness only)
       python3 tools/reel/sound.py <reel folder> <silent or finished video> <out.mp4> [--no-fx]

reel.cues.json says when each line starts to draw, a crosshair locks, a counter lands, a stamp falls. PALETTE maps those
moments to sounds in brand/trig/sound/, which is git-ignored: the effects come from Matteo's Sonniss library, whose
licence lets us use them in our videos but not pass the files on, so they live only on his PC and the server and are never
copied to a repo. tools/reel/sound-setup.py makes that folder. Without it a reel simply has no effects.
Effects stay under the voice: they are felt more than heard. A reel without a voice carries them louder.
"""
import json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIR = os.path.join(ROOT, "brand", "trig", "sound")
# event pattern -> (sounds, used in turn; level in dB; longest use in seconds; "hit" lines the sound's peak up with the cue)
PALETTE = [
    (r"stamp", (["stamp"], -5, 1.0, "hit")),
    (r"slice|cut", (["slice"], -8, 0.7, "hit")),
    (r"lift", (["lift"], -12, 0.9, "start")),
    (r"counter-(landing|land)|^land", (["land-1", "land-2"], -8, 0.7, "hit")),
    (r"counter-roll", (["roll"], -17, 1.1, "start")),
    (r"verdict-row|rule-row|flip", (["row-1", "row-2"], -10, 0.5, "hit")),
    (r"lock", (["lock-1", "lock-2"], -14, 0.4, "hit")),
    (r"tick", (["tick"], -15, 0.4, "hit")),
    (r"zone|line-draw|draw", (["draw-1", "draw-2", "draw-3"], -15, 1.3, "start")),
    (r"scene-move|camera", (["move-1", "move-2"], -17, 0.7, "hit")),
]
GAP = {"lock": 250, "tick": 90, "draw": 350, "row": 150}       # ms: the same kind of sound never crowds itself


def seconds(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True)
    return float(r.stdout.strip())


def effects(folder, total, voiced):
    """[(file, start seconds, level dB, length)] for this reel's cues."""
    try:
        cues = json.load(open(os.path.join(folder, "reel.cues.json"), encoding="utf-8"))
        peaks = json.load(open(os.path.join(DIR, "peaks.json"), encoding="utf-8"))
    except OSError:
        return []
    cues = cues if isinstance(cues, list) else cues.get("cues", [])
    out, last, turn = [], {}, {}
    for c in sorted(cues, key=lambda c: c["t_ms"]):
        for pattern, (names, db, longest, how) in PALETTE:
            if not re.search(pattern, (c.get("type") or c["event"]).split(" ")[0]):     # "scene-move 1 -> 2 (stamp)" is a move
                continue
            kind = names[0].split("-")[0]
            if c["t_ms"] - last.get(kind, -9999) < GAP.get(kind, 200):
                break
            last[kind] = c["t_ms"]
            name = names[turn.get(kind, 0) % len(names)]
            turn[kind] = turn.get(kind, 0) + 1
            at = c["t_ms"] / 1000 - (peaks[name] if how == "hit" else 0)
            if at < total - 0.15:
                out.append((os.path.join(DIR, name + ".wav"), max(0, at), db - (7 if voiced else 0), longest))
            break
    return out


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode:
        raise RuntimeError("sound mix failed: " + r.stderr[-400:])
    return r.stderr


def loudness(path):
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", run(["ffmpeg", "-hide_banner", "-i", path, "-vn", "-af", "ebur128", "-f", "null", "-"]))[-1])


def master(video, audio, out, target=-14.0):
    """The picture untouched, the sound brought to the level other reels play at (-14 LUFS, peaks under -1 dB)."""
    gain = max(-12.0, min(18.0, target - loudness(audio)))
    run(["ffmpeg", "-loglevel", "error", "-y", "-i", video, "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "copy",
         "-af", f"volume={gain:.2f}dB,aresample=176400,alimiter=limit=0.85:attack=3:release=60:level=0,aresample=44100", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out])


def mix(folder, video, out, fx=True):
    spec = json.load(open(os.path.join(folder, "reel.json"), encoding="utf-8"))
    sec, voice = seconds(video), os.path.join(folder, "voice.mp3")
    voiced = os.path.exists(voice) and (not spec.get("voiceless") or bool(spec.get("vo")))     # a reach reel with a voice-over counts as voiced
    inputs, parts, names = ["-i", video], [], []

    def add(args, chain, label):
        n = sum(1 for a in inputs if a == "-i")
        inputs.extend(args)
        parts.append(f"[{n}:a]aresample=44100,aformat=channel_layouts=stereo,{chain}[{label}]")
        names.append(f"[{label}]")
    if voiced:
        add(["-i", voice], f"apad=whole_dur={sec:.3f}", "v")
    if spec.get("bed"):
        level = spec.get("voBedVolume", 0.2) if voiced and spec.get("vo") else spec.get("bedVolume", 0.16 if voiced else 0.5)
        add(["-stream_loop", "-1", "-i", os.path.normpath(os.path.join(folder, spec["bed"]))],
            f"volume={level},afade=t=in:st=0:d={0.6 if voiced else 0.15},afade=t=out:st={max(0, sec - (1 if voiced else 0.25)):.3f}:d={1 if voiced else 0.25},atrim=0:{sec:.3f}", "b")
    used = effects(folder, sec, voiced) if fx else []
    for i, (f, at, db, longest) in enumerate(used):
        add(["-i", f], f"atrim=0:{longest},afade=t=out:st={longest - 0.12:.2f}:d=0.12,volume={db}dB,adelay={int(at * 1000)}:all=1", f"e{i}")
    graph = ";".join(parts) + ";" + "".join(names) + f"amix=inputs={len(names)}:duration=longest:normalize=0,atrim=0:{sec:.3f}[a]"
    raw = out + ".wav"
    try:
        run(["ffmpeg", "-loglevel", "error", "-y", *inputs, "-filter_complex", graph, "-map", "[a]", "-c:a", "pcm_f32le", raw])
        master(video, raw, out)
    finally:
        if os.path.exists(raw):
            os.remove(raw)
    return len(used)


if __name__ == "__main__":
    if sys.argv[1] == "--master":                     # only the loudness of a finished reel: --master <in.mp4> <out.mp4>
        master(sys.argv[2], sys.argv[2], sys.argv[3])
        sys.exit()
    folder, video, out = sys.argv[1:4]
    print(mix(folder, video, out, "--no-fx" not in sys.argv), "effects placed")
