"""Finds drawn frames that are missing, or wrong on their own: something gone or coloured differently for one frame.
python3 check.py <frames dir> <total> [every] [--show]     prints the frame numbers, comma separated; details on stderr.
Works on the film before any type is laid on it, in blocks, so a small part that blinks counts as much as a large one."""
import os, sys
import numpy as np
from PIL import Image
d, n = sys.argv[1], int(sys.argv[2]); E = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3].isdigit() else 1; n = (n + E - 1) // E; W, H, B, LIMIT = 270, 480, 15, 1.5
bl = lambda a: a.reshape(H // B, B, W // B, B, 3).mean((1, 3))      # the colour of each block: lines that only move leave it nearly as it was
def small(f):
    try: a = Image.open(os.path.join(d, f"{f * E:05d}.webp")).convert("RGBA").resize((W, H), Image.BOX)
    except Exception: return None
    w = Image.new("RGBA", a.size, "#EEEBE3"); w.alpha_composite(a); return bl(np.asarray(w.convert("RGB"), np.float32))
A = [small(f) for f in range(min(n, 2))]; bad = {f for f, a in enumerate(A) if a is None}; score = np.zeros(n)
for f in range(1, n - 1):
    A.append(small(f + 1)); a, b, c = A[f - 1:f + 2]; A[f - 1] = None if f > 1 else A[f - 1]
    if c is None: bad.add(f + 1)
    if a is not None and b is not None and c is not None: score[f] = float((np.abs(b - (a + c) / 2) - .75 * np.abs(c - a)).mean(2).max())      # motion: large step, small offset. A blink: the reverse
missing = len(bad); at = lambda f: score[f] if 0 <= f < n else 0
far = lambda f: max(at(f - 3), at(f - 2), at(f + 2), at(f + 3))       # in a fast move the frames around score high as well; a blink stands alone
wrong = [] if E > 1 else [f for f in range(1, n - 1) if score[f] > LIMIT + 2.0 * far(f) and score[f] >= max(at(f - 1), at(f + 1))]
if "--show" in sys.argv: print(" ".join(f"{f}:{score[f]:.2f}/{far(f):.2f}" for f in sorted(range(n), key=lambda f: 2 * far(f) - score[f])[:40]), file=sys.stderr)
print(",".join(str(f * E) for f in sorted(bad | set(wrong)))); print(f"{missing} missing, {len(wrong)} out of line: " + " ".join(f"{f}({score[f]:.1f})" for f in wrong[:60]), file=sys.stderr)
