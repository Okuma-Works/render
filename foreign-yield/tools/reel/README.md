# tools/reel: the reel kit

Code-made motion graphics in the Trig Point look (`brand/trig-point-brief.md`), 1080x1920, 30 fps, with an AI voiceover, a music bed, word-by-word captions and a grid cover. Scenes live in `brand/trig/motion/`; the composer is `build.js`. Every scene is a pure `render(t)`, so export is frame-exact. The older `brand/motion/` kit is untouched.

## One sheet, one camera

All scenes of a reel are laid out as panels on one large survey sheet (paper grain, a faint grid with plus marks). A camera pans and zooms between them in about 450 ms (ease in and out, a small zoom-out in the middle), so there are no hard cuts. A traverse line is drawn from station to station as the camera travels, with a red pen dot at its head. Every scene keeps a slow push and drift for its whole length. A measuring tape runs along the foot of the content, so the frame is never still. Captions live on their own fixed ink band at y 1396-1600; content stays above y 1340.

## Make a reel in five steps

1. Check every figure is in `research/<country>.md` with its source. Write the script as short lines.
2. Copy `content/reels/2026-12-15-portugal-flat-tax/` (a series episode) or `content/reels/2026-12-14-thailand-test/` to `content/reels/<date>-<slug>/` and edit `reel.json`.
3. Preview: `node tools/reel/build.js content/reels/<slug>/reel.json --preview` (540x960, 15 fps). Open `contact-sheet.png`, read `reel.lint.txt`, fix what it flags. `--still 4200,9000` writes full-size single frames; `--sheet 3` three frames per scene.
4. Voice: generate the voiceover with timestamps, save `voice.mp3` and `alignment.json` in the reel folder, run again. Scenes follow the voice through `startAt` and `at` phrase anchors. Without a voice the build times the script from `lines` at `wpm` words a minute.
5. Full render: `node tools/reel/build.js content/reels/<slug>/reel.json` writes `reel.mp4`, `contact-sheet.png`, `reel.cues.json` and, if the spec has `cover`, `cover.jpg` and `cover-grid.jpg`. Both owners approve before anything is posted. Run ONE build at a time: two builds write the same `reel.mp4` and corrupt it.

Needs Playwright (`PLAYWRIGHT=<path>` or the Sitehuus copy) and `ffmpeg`/`ffprobe` on PATH. Map data needs `node tools/geo/fetch-countries.js --all` once (Natural Earth, public domain; see `tools/geo/README.md`). Fonts (Archivo, Azeret Mono, OFL) are bundled in `brand/trig/motion/fonts/`.

## reel.json

```json
{
  "series": "Can a foreigner own it?", "episode": 1, "place": "Portugal",
  "lines": [ { "text": "Script line." } ], "wpm": 165,
  "voice": "voice.mp3", "alignment": "alignment.json",
  "bed": "../_soundtrack-candidates/bed-a-felt-piano.mp3", "bedVolume": 0.16,
  "display": [ ["seven and a half percent", "7.5%"] ],
  "coverStyle": "ink", "cover": { "iso": "PRT", "verdict": "YES, BUT", "figure": "€45,000" },
  "scenes": [ { "type": "hook", "startAt": "Can a foreigner", "data": { } } ]
}
```

- **Head line:** with `series`, the head reads `SERIES · EP 01 · PLACE` on every scene. Without it, `station` is used and a rolling sheet counter (`02 / 07`) sits on the right.
- **Timing:** `lines` is the spoken script, used when there is no `alignment.json` (`wpm` sets the pace; default 165). A line may pin `start`/`end` in ms. A scene has `start`/`end` in ms or `startAt`/`endAt` as a phrase found in the voiced words (searched in order, punctuation ignored). A scene ends where the next starts; keep scenes longer than 1 s, since the camera move takes 0.5 s of the cut.
- **`at` anchors:** in a scene's `data`, any `at` (also `smallAt`, `noteAt`, `stepsAt`, `sourceAt`, `ctaAt`...) is ms from the scene start or a phrase from the voice. Use the spoken words ("twenty twenty-three", not "2023").
- **`display`:** `[spoken phrase, shown text]` pairs applied to the captions only: "six hundred thousand euro" shows as "€600,000". Longest phrase wins; trailing punctuation is kept.
- **`bed`:** a music file (path relative to the reel folder) mixed under the voice at `bedVolume`, 0.6 s fade in, 1 s fade out at the end; it loops if shorter than the reel.
- **`cover` / `coverStyle`:** writes `cover.jpg` (1080x1920) and `cover-grid.jpg` (the 3:4 centre crop Instagram shows on the grid). Styles `ink` (paper type on survey ink), `paper` (ink type on paper, red figure), `map` (the outline large with a crosshair; needs `cover.iso`, `cover.point`).
- **Text markup** in scene data: `\n` breaks a line, `*word*` turns it datum red and draws a ruled pen underline under it. Use it once per frame. Words rise from behind a baseline mask on their spoken time.
- **Outputs** next to the spec: `reel.mp4` (or `reel.preview.mp4`), `contact-sheet.png`, `reel.cues.json` (`{t_ms, event}` for line-draw starts, crosshair locks, counter landings, stamp, scene moves: lay sound effects on these), `reel.timeline.json`, `reel.lint.txt`, `reel.render-time.txt`.

## Scenes and the data they need

| type | what it is | data |
|---|---|---|
| `hook` | Frame one. Headline mode: `text` set from t = 0, accent underlined as spoken, survey mark with a bearing sweep. Hero mode: a rolling `figure`, a muted `card`, a `small` line that lands on a word, and a map `backdrop`, all on screen at t = 0 and already moving. | headline: `text`, `kicker`; hero: `figure {text, locks[], size}`, `card`, `small`, `smallAt`, `backdrop {iso, points, view, wideShift, zoom, tilt}` |
| `locator` | A real zoom: wide on a graticule, push in as the outline inks in (pen dot), tilt into perspective (CSS 3D), crosshairs lock on named points while coordinates tick. Names, pins and readouts are flat overlays. Natural Earth borders, rivers and the 200 m and 1000 m depth lines. | `iso`, `name`, `points [{name, lat, lon, at, side}]`, `sources`, optional `zoom`, `tilt`, `map`, `zone` (below) |
| `world` | A Mercator survey chart for the recurring format "Can a foreigner own the land here?". Countries are plotted one by one when their name is spoken: outline inked, fill swept in (ink = yes, red hatch = limits, solid datum red = no; a flat plate says the word too), a survey triangle on each label point. A camera of stops pushes in to a region and pulls back. Countries not listed stay plain paper ("not yet surveyed"). | `title`, `kicker`, `countries [{iso, name, verdict: yes/limits/no/pending, label, at, side, dx, dy, lat, lon}]`, `legend {yes, limits, no, none}`, `view {lon, lat, span, cy}`, `stops [{lon, lat, span, at, ms}]`, `labelSpan`, `note`, `sources`, `locked` |
| `figure` | One huge figure that rolls like a mechanical counter (per-digit strips; decimals, currency, units), a label, a ruler with a cap marker and an optional dashed ghost, the numbered source rail. | `value`, `decimals`, `prefix`, `unit`, `sep`, `label`, `scale {min, max, major, labelEvery, unit, mark, ghost}`, `sources`, `at`, `countMs` |
| `compare` | A measured chart on a ruled axis: a staircase of steps rises one by one, then a flat red level line is swept across at a value. | `title`, `steps [{v, label}]`, `stepsAt`, `stepMs`, `level {value, text, note, at, ms}`, `axis {max, major, every, unit}`, `axisNote`, `sources` |
| `sum` | A worked line that writes itself like an adding-machine tape; each term rolls in on its word, a rule is measured out, the result rolls in large. | `terms [{label, text, at}]`, `result {label, text, at, ms}`, `sources` |
| `stamp` | The series question set large, then the verdict lands like a survey stamp (YES / YES, BUT / LEASE ONLY / NO) with a small source line. | `question`, `verdict`, `verdictAt`, `small`, `smallAt` |
| `statement` | A plain sentence, a pen-drawn datum rule with a survey triangle riding it, an optional small line and rail. | `lines [{text, at}]` or `text`, `small`, `smallAt`, `sources` |
| `verdict` | Two to four rows (thing, verdict) landing one per beat; one row struck in ink; small print under it. | `title`, `rows [{k, v, at, on}]`, `note`, `noteAt`, `sources` |
| `closing` | Plain: lockup, headline, follow line. Return mode (give it `figure`, `card`, `backdrop`): the first frame again, with the small lockup and a call to action. | plain: `headline`, `follow`, `followAt`, `note`; return: `figure`, `card`, `backdrop {locked: true}`, `cta` (larger line, `\n` allowed), `ctaSmall`, `ctaAt` |

Source rail items are `{ "n": 1, "text": "IMT Code art. 17 n.º 10 · DL 97/2026" }`, kept under about 42 characters so each stays on one line. Point coordinates must come from a source you can cite (Natural Earth populated places, via `tools/reel/geo.js place()`).

### Restricted strip: `zone`

On a `locator` (`data.zone`) or a `hook` backdrop (`backdrop.zone`): `{ coastKm: 50, borderKm: 100, at: ms or phrase, ms: 1200, style: "hatch"|"flat" }`. The real strip is plotted inside the outline in datum red (hatch over a light tint), growing inward from the coast and the land borders to its full width over `ms`. It is built from two stroked lines (twice the width, clipped to the country polygon): Natural Earth 1:50m coastline for the coast, 1:50m land boundary lines for the borders (`node tools/geo/fetch-countries.js --all`). Km are converted at the latitude scale of the map (exact at the mid latitude, within about 8 per cent across Mexico). A note, "strip drawn from the coastline, indicative", is printed on the map. The law does not say where the 50 km is measured from.

### World chart: `world`, world backdrop, world closing

- `world` scene: see the table. `view.span` is degrees of longitude across the map window; `stops` move the camera (`at` ms from scene start or a phrase, `ms` duration, default 1100). Plates show while the span is at most `labelSpan` degrees (default 150) and fade out when the camera is pulled right back. `note` is a small line under the map. Mercator, Antarctica left out, not wrapped at the antimeridian.
- `hook` backdrop: give `backdrop.countries` (and `view`, `stops`, `labelSpan`) instead of `iso` and the world chart sits behind the figure at t = 0. Use `verdict: "pending"` to show a country outlined but not yet filled.
- `closing` with `world: true`: the pulled-back chart with every country filled, the legend, `note`, then the lockup, `cta` and `ctaSmall`.
- Cover: `coverStyle: "map"` with `cover.countries [{iso, verdict, lat, lon}]`, `figure`, `line`, `kicker` draws the world cover.
- Closing, return mode: the map window now ends on the rule above the lockup (`backdrop.clipH`), so no map lines run behind the call to action.

## Lint

The build checks several moments of every scene (text outside the safe zone x 80-920 / y 250-1600, text overlapping text, content reaching the caption band), frame one (the hook's figure or headline at full opacity, no logo), and stillness: no frame may be pixel-identical to the frame 400 ms earlier outside the closing hold; with the camera frozen it also reports "calm" spans where the content itself stands nearly still.
