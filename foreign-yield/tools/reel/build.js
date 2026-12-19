// Reel composer: reel.json (+ optional voice.mp3, alignment.json, music bed) -> reel.mp4, contact sheet,
// reel.cues.json, and (when the spec has a "cover") cover.jpg + cover-grid.jpg.
//
//   node tools/reel/build.js content/reels/<slug>/reel.json [--preview] [--sheet N]
//                            [--still 1200,5400] [--sheet-only] [--no-lint] [--cover-only]
//
//   --preview     540x960 at 15 fps (full size is 1080x1920 at 30 fps)
//   --still       write full-frame PNGs at those reel times (ms) next to the spec, then stop
//   --sheet N     N contact-sheet frames per scene (default 1)
//   --sheet-only  contact sheet + lint, no video
//   --cover-only  just the cover files
// Run ONE build at a time: two builds write the same reel.mp4 and corrupt it.
// Needs Playwright (PLAYWRIGHT=<path> or the Sitehuus copy) and ffmpeg/ffprobe on PATH.
// Docs: tools/reel/README.md
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn, spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const { wordsFromAlignment, wordsFromLines, applyDisplay, captionGroups, groupAt } = require('./captions');
const { chartFor } = require('./geo');
const { decodeGray, changedFraction } = require('./png');

const ROOT = path.resolve(__dirname, '..', '..');
const PLAYER = path.join(ROOT, 'brand', 'trig', 'motion', 'player.html');
const COVER = path.join(ROOT, 'brand', 'trig', 'motion', 'cover.html');
const TYPES = ['hook', 'locator', 'figure', 'verdict', 'statement', 'closing', 'stamp', 'compare', 'sum', 'world', 'overlay', 'guess', 'choice', 'rules', 'oneIn', 'zonemap', 'pick', 'xray'];
const NEEDS_WORLD = ['world', 'overlay', 'guess', 'choice', 'rules', 'oneIn', 'zonemap', 'pick'];   // scenes that draw countries from the world data

function loadPlaywright() {
  const tries = [process.env.PLAYWRIGHT, 'playwright',
    'C:/Users/matte/Documents/Claude/Projects/Sitehuus/node_modules/playwright'].filter(Boolean);
  for (const t of tries) { try { return require(t); } catch (e) {} }
  throw new Error('Playwright not found. Set PLAYWRIGHT=<path to node_modules/playwright>.');
}
function need(cmd) {
  const r = spawnSync(cmd, ['-version'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) throw new Error(`${cmd} is not on PATH. Install ffmpeg, or stop at the frames with --still.`);
}
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
function findPhrase(words, phrase, from = 0) {
  const toks = phrase.split(/\s+/).map(norm).filter(Boolean);
  const v = words.map(w => norm(w.w));
  for (let i = from; i + toks.length <= v.length; i++) if (toks.every((t, j) => v[i + j] === t)) return i;
  return -1;
}
const worldCache = {};
// simplification tolerance for the world rings: about 0.8 px at the tightest camera stop
function worldOpts(d) {
  const spans = [(d.view || {}).span || 360].concat((d.stops || []).map(s => s.span || 360));
  return { eps: Math.max(0.008, Math.min(0.1, Math.min(...spans) * 0.0009)) };
}
// farthest pair of vertices (great-circle) of a shape, from the full 50 m rings, for measure lines set to "auto"
function diameters(d) {
  const geo = require('./geo'), out = {};
  if (d.shape) out.shape = geo.diameter(geo.shapeRings(d.shape));
  if (d.over && d.over.measure) out.over = geo.diameter(geo.shapeRings(d.over));
  return out;
}
function worldFor(opts) { const k = JSON.stringify(opts); return worldCache[k] || (worldCache[k] = require('./geo').worldFor(opts)); }
const geoCache = {};
function geoFor(iso, opts) { const k = iso + JSON.stringify(opts || {}); return geoCache[k] || (geoCache[k] = chartFor(iso, opts || {})); }

async function main() {
  const args = process.argv.slice(2);
  const specPath = args.find(a => a.endsWith('.json'));
  if (!specPath) { console.error('usage: node tools/reel/build.js content/reels/<slug>/reel.json [--preview]'); process.exit(1); }
  const flag = n => args.includes(n);
  const val = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  const preview = flag('--preview');
  const sheetN = +(val('--sheet') || 1);
  const stills = val('--still') ? val('--still').split(',').map(Number) : null;
  const sheetOnly = flag('--sheet-only');
  const fps = preview ? 15 : 30, scale = preview ? 0.5 : 1;

  const abs = path.resolve(specPath), dir = path.dirname(abs);
  const spec = JSON.parse(fs.readFileSync(abs, 'utf8'));
  const scenes = spec.scenes || [];
  if (!scenes.length) throw new Error('reel.json has no scenes');
  scenes.forEach((s, i) => { if (!TYPES.includes(s.type)) throw new Error(`scene ${i + 1}: unknown type "${s.type}" (${TYPES.join(', ')})`); });
  const wantVideo = !stills && !sheetOnly && !flag('--cover-only');
  if (wantVideo || flag('--cover-only')) need('ffmpeg');

  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();

  // ---------- cover ----------
  async function makeCover() {
    if (!spec.cover) return;
    const c = Object.assign({ series: spec.series, ep: 'EP ' + String(spec.episode || 1).padStart(2, '0'), place: spec.place }, spec.cover);
    c.style = spec.coverStyle || c.style || 'ink';
    if (c.scene != null) {               // a reach-reel cover is drawn from one of the reel's own scenes
      const sc = scenes[c.scene];
      c.type = sc.type; c.data = JSON.parse(JSON.stringify(sc.data || {})); c.world = worldFor({ eps: 0.03 });
      if (sc.type === 'overlay') c.data.__diam = diameters(c.data);
    } else if (c.style === 'map' && c.countries) c.world = worldFor({ eps: 0.04 });
    else if (c.style === 'map') c.geo = geoFor(c.iso, {});
    c.series = String(c.series || '').toUpperCase(); c.place = String(c.place || '').toUpperCase();
    const pg = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    await pg.goto(pathToFileURL(COVER).href, { waitUntil: 'load' });
    await pg.evaluate(d => window.__cover(d), c);
    const full = path.join(dir, 'cover.jpg'), grid = path.join(dir, 'cover-grid.jpg');
    await pg.screenshot({ path: full, type: 'jpeg', quality: 93 });
    await pg.close();
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', full, '-vf', 'crop=1080:1440:0:240', '-q:v', '2', grid], { encoding: 'utf8' });
    if (r.status !== 0) console.warn('cover-grid failed:', r.stderr);
    console.log('wrote', path.relative(process.cwd(), full), 'and', path.relative(process.cwd(), grid), `(style ${c.style})`);
  }
  if (flag('--cover-only')) { await makeCover(); await browser.close(); return; }

  // ---------- 1. the voiced words ----------
  const voiceFile = spec.voice ? path.resolve(dir, spec.voice) : (fs.existsSync(path.join(dir, 'voice.mp3')) ? path.join(dir, 'voice.mp3') : null);
  const alignFile = spec.alignment ? path.resolve(dir, spec.alignment) : (fs.existsSync(path.join(dir, 'alignment.json')) ? path.join(dir, 'alignment.json') : null);
  const bedFile = spec.bed ? path.resolve(dir, spec.bed) : null;
  const voiceless = !!spec.voiceless;          // a reach reel: no voice, no captions, bed and effects only; the scenes time themselves
  const hasVoice = !voiceless && !!(voiceFile && fs.existsSync(voiceFile));
  const hasBed = !!(bedFile && fs.existsSync(bedFile));
  if (spec.bed && !hasBed) console.warn('bed not found:', bedFile);
  let words, timing;
  if (voiceless) { words = []; timing = 'scene start/end (voiceless)'; }
  else if (alignFile && fs.existsSync(alignFile)) { words = wordsFromAlignment(JSON.parse(fs.readFileSync(alignFile, 'utf8'))); timing = 'alignment.json'; }
  else {
    if (hasVoice) console.warn('voice.mp3 found but no alignment.json: captions use the estimated line timings and will drift from the audio.');
    words = wordsFromLines(spec.lines || [], spec.leadIn != null ? spec.leadIn : 250, spec.wpm || 165); timing = `estimated from lines (${spec.wpm || 165} wpm)`;
  }
  let audioMs = 0;
  if (hasVoice) {
    const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', voiceFile], { encoding: 'utf8' });
    audioMs = (parseFloat(r.stdout) || 0) * 1000;
  }
  const lastWord = words.length ? words[words.length - 1].e : 0;

  // ---------- 2. scene timing ----------
  let from = 0;
  const T = scenes.map((s, i) => {
    let start = s.start != null ? s.start : 0;
    if (s.startAt) {
      const k = findPhrase(words, s.startAt, from);
      if (k >= 0) { start = words[k].s; from = k; } else console.warn(`scene ${i + 1}: startAt "${s.startAt}" not found in the script; using ${start} ms`);
    }
    if (i === 0) start = 0;
    return { type: s.type, start, end: s.end != null ? s.end : null, endAt: s.endAt };
  });
  const tail = spec.tail != null ? spec.tail : 800;
  const total = voiceless ? (spec.duration != null ? spec.duration : (scenes[scenes.length - 1].end != null ? scenes[scenes.length - 1].end : 0)) : Math.max(audioMs, lastWord + tail, T[T.length - 1].start + 1500);
  if (voiceless && !(total >= 7000 && total <= 24000)) throw new Error(`voiceless reel: the last scene must end between 7 s and 24 s (got ${(total / 1000).toFixed(1)} s)`);
  // a voiced reach reel plays its scenes on a stretched clock (reel.json "warp" from tools/reel/voiceover.py):
  // [[scene ms, reel ms], ...], straight lines between the points, one to one after the last
  const warp = voiceless && Array.isArray(spec.warp) && spec.warp.length > 1 ? spec.warp : null;
  const toOut = s => {
    if (!warp) return s;
    for (let i = 1; i < warp.length; i++) { const [a0, o0] = warp[i - 1], [a1, o1] = warp[i]; if (s <= a1) return o0 + (s - a0) * (o1 - o0) / Math.max(1, a1 - a0); }
    const [a, o] = warp[warp.length - 1]; return o + (s - a);
  };
  const toScene = o => {
    if (!warp) return o;
    for (let i = 1; i < warp.length; i++) { const [a0, o0] = warp[i - 1], [a1, o1] = warp[i]; if (o <= o1) return a0 + (o - o0) * (a1 - a0) / Math.max(1, o1 - o0); }
    const [a, oo] = warp[warp.length - 1]; return a + (o - oo);
  };
  const totalOut = warp ? Math.round(toOut(total)) : total;
  if (warp && totalOut > 40000) throw new Error(`voiced reach reel: ${(totalOut / 1000).toFixed(1)} s is too long`);
  T.forEach((t, i) => {
    if (t.endAt) { const k = findPhrase(words, t.endAt, 0); if (k >= 0) t.end = words[k].e; }
    if (t.end == null) t.end = i < T.length - 1 ? T[i + 1].start : total;
    if (i < T.length - 1 && T[i + 1].start - t.start < 1000) console.warn(`scene ${i + 1} is shorter than 1 s: the camera move needs about 0.5 s of it`);
  });
  T[T.length - 1].end = Math.max(T[T.length - 1].end, total);

  // ---------- 3. per-scene data ----------
  const sceneData = scenes.map((s, i) => {
    const d = JSON.parse(JSON.stringify(s.data || {}));
    if (s.type === 'xray') {             // the Blender film next to the spec: film/00000.webp ..., film.json, tracks.json
      const fd = path.join(dir, d.film.dir || 'film'), info = JSON.parse(fs.readFileSync(path.join(fd, 'film.json'), 'utf8')), tr = JSON.parse(fs.readFileSync(path.join(fd, 'tracks.json'), 'utf8'));
      d.tracks = Array.from({ length: info.frames }, (_, k) => tr[k]);
      d.film = Object.assign({ fps: 30, every: 1 }, d.film, { base: pathToFileURL(fd).href, frames: info.frames });
    }
    if (s.captions != null) d.captions = s.captions;
    d.__voice = words.filter(w => w.s >= T[i].start - 40 && w.s < T[i].end).map(w => ({ w: w.w, s: Math.max(0, w.s - T[i].start), e: Math.max(0, w.e - T[i].start) }));
    d.__dur = T[i].end - T[i].start;
    if (s.type === 'zonemap' && !d.__geo) d.__geo = geoFor(d.iso, { zone: true });
    if (s.type === 'locator' && !d.__geo) d.__geo = geoFor(d.iso, Object.assign({}, d.geo, d.zone ? { zone: true } : {}));
    if (d.backdrop && d.backdrop.iso && !d.backdrop.__geo) d.backdrop.__geo = geoFor(d.backdrop.iso, Object.assign({}, d.backdrop.geo, d.backdrop.zone ? { zone: true } : {}));
    if ((NEEDS_WORLD.includes(s.type) || d.world) && !d.__world) d.__world = worldFor(s.type === 'world' ? worldOpts(d) : { eps: d.eps || 0.03 });
    if (s.type === 'overlay' || s.type === 'zonemap') d.__diam = diameters(d);
    if (d.backdrop && d.backdrop.countries && !d.backdrop.__world) d.backdrop.__world = worldFor(worldOpts(d.backdrop));
    return d;
  });
  const pad = n => String(n).padStart(2, '0');
  const series = spec.series ? String(spec.series).toUpperCase() : null;
  const head = series ? `${series} · EP ${pad(spec.episode || 1)}${spec.place ? ' · ' + String(spec.place).toUpperCase() : ''}` : (spec.station || '');
  const meta = { head: voiceless ? (spec.head || spec.station || '') : head, sheet: voiceless ? false : (spec.sheet != null ? !!spec.sheet : !series), voiceless, loop: !!spec.loop };

  const capWords = applyDisplay(words, spec.display);
  const groups = spec.captions === false ? [] : captionGroups(capWords);
  const sceneAt = ms => { for (let i = T.length - 1; i >= 0; i--) if (ms >= T[i].start) return i; return 0; };

  // ---------- 4. browser ----------
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: scale });
  page.on('pageerror', e => console.error('page error:', e.message));
  page.on('console', m => { if (m.type() === 'error') console.error('page console:', m.text()); });
  await page.goto(pathToFileURL(PLAYER).href, { waitUntil: 'load' });
  const init = await page.evaluate(([sc, m]) => window.__init(sc, m), [scenes.map((s, i) => ({ type: s.type, data: sceneData[i], start: T[i].start, end: T[i].end })), meta]);
  const issues = [];
  init.warnings.forEach(w => issues.push('build: ' + w));
  const cues = init.cues.map(c => Object.assign({}, c, { t: Math.max(0, c.t) }));
  if (voiceless) cues.forEach(c => { c.t = Math.min(c.t, Math.round(total - 1)); });
  T.forEach((t, i) => { if (i) cues.push({ t: Math.round(t.start - 300), event: `scene-move ${i} -> ${i + 1} (${t.type})`, scene: i }); });
  if (warp) cues.forEach(c => { c.t = Math.min(Math.round(toOut(c.t)), totalOut - 1); });     // effects land where the stretched picture shows them
  cues.sort((a, b) => a.t - b.t);
  fs.writeFileSync(path.join(dir, 'reel.cues.json'), JSON.stringify(cues.map(c => (c.type ? { t_ms: c.t, type: c.type, event: c.event } : { t_ms: c.t, event: c.event })), null, 1));
  fs.writeFileSync(path.join(dir, 'reel.timeline.json'), JSON.stringify({
    timing: warp ? timing + ', stretched to the voice-over' : timing, totalMs: Math.round(totalOut), fps,
    scenes: T.map(t => ({ type: t.type, startMs: Math.round(t.start), endMs: Math.round(t.end) })),
    words: words.map(w => ({ w: w.w, s: Math.round(w.s), e: Math.round(w.e) })),
    captionGroups: groups.map(g => ({ s: Math.round(g.s), text: g.words.map(w => w.w).join(' ') })),
  }, null, 1));

  // ms here is the reel's own clock; the scenes are asked for their (unstretched) time
  const frameAt = (ms, opts) => page.evaluate(async ([t, g, o]) => { window.__frame(t, g, o); if (TRIG.pending) await TRIG.pending; }, [toScene(ms), groupAt(groups, ms), opts || {}]);

  if (val('--eval')) {   // debug: run JS in the page at --at T
    const T0 = +(val('--at') || 0); await frameAt(T0);
    console.log(JSON.stringify(await page.evaluate(src => eval(src), val('--eval')), null, 1));
    if (val('--shot')) await page.screenshot({ path: val('--shot') });
    await browser.close(); return;
  }
  // ---------- 5. stills only ----------
  if (stills) {
    for (const ms of stills) {
      await frameAt(ms);
      const f = path.join(dir, `still-${ms}.png`);
      await page.screenshot({ path: f });
      const lint = await page.evaluate(([t, g]) => window.__lintAt(t, g), [toScene(ms), groupAt(groups, ms)]);
      console.log(path.basename(f), 'scene', sceneAt(toScene(ms)) + 1, lint.length ? '\n  ' + lint.join('\n  ') : '(clean)');
    }
    await browser.close();
    issues.forEach(w => console.warn('warning:', w));
    return;
  }

  // ---------- 6. lint ----------
  if (!flag('--no-lint')) {
    (await page.evaluate(() => window.__lintFrameOne())).forEach(l => issues.push(l));
    for (let i = 0; i < T.length; i++) {
      const dur = T[i].end - T[i].start;
      for (const f of [0.22, 0.45, 0.7, 0.93]) {
        const ms = T[i].start + Math.min(dur - 320, Math.max(150, dur * f));
        const lint = await page.evaluate(([t, g]) => window.__lintAt(t, g), [ms, groupAt(groups, ms)]);
        lint.forEach(l => issues.push(`scene ${i + 1} (${T[i].type}) @${Math.round(ms)}ms: ${l}`));
      }
    }
    // stillness: no frame may be pixel-identical to the frame 400 ms earlier (except in the closing hold);
    // with the camera frozen, a frame that barely changes means the content itself is standing still
    const y0 = Math.round(330 * scale), y1 = Math.round(1390 * scale);
    const calm = [], ident = [];
    const keyT = (ms, opts) => page.evaluate(([t, g, o]) => window.__frame(t, g, o), [ms, groupAt(groups, ms), opts]).then(() => page.evaluate(() => TRIG.pending)).then(() => page.screenshot({ type: 'png' })).then(decodeGray);
    const holdFrom = total - 1500;
    for (let ms = 600; ms < holdFrom; ms += 200) {
      const a = await keyT(ms - 400, {}), b = await keyT(ms, {});
      if (changedFraction(a, b, 0, a.h, 1) === 0) ident.push(ms);
      const fa = await keyT(ms - 400, { freeze: true }), fb = await keyT(ms, { freeze: true });
      const fr = changedFraction(fa, fb, y0, y1);
      if (fr < 0.0006) calm.push({ ms, fr });
    }
    ident.forEach(ms => issues.push(`STILL: frame at ${ms} ms is pixel-identical to the frame 400 ms earlier`));
    if (calm.length) {
      // merge into spans
      const spans = []; calm.forEach(c => { const s = spans[spans.length - 1]; if (s && c.ms - s.to <= 200) s.to = c.ms; else spans.push({ from: c.ms, to: c.ms }); });
      spans.forEach(s => issues.push(`calm (camera frozen, content nearly still): ${s.from}-${s.to} ms, scene ${sceneAt(s.from) + 1}`));
    }
    await frameAt(0);
  }

  // ---------- 7. contact sheet ----------
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-sheet-'));
  let n = 0;
  for (let i = 0; i < T.length; i++) {
    const dur = T[i].end - T[i].start;
    for (let j = 0; j < sheetN; j++) {
      const f = sheetN === 1 ? 0.8 : (j + 1) / (sheetN + 1);
      await frameAt(T[i].start + Math.max(0, Math.min(dur - 380, dur * f)));
      await page.screenshot({ path: path.join(tmp, `s-${String(++n).padStart(4, '0')}.png`) });
    }
  }
  const cols = sheetN === 1 ? Math.min(n, 4) : sheetN, rows = Math.ceil(n / cols);
  const sheetOut = path.join(dir, 'contact-sheet.png');
  // One input per frame, each brought to the same pixel format first: as one image sequence, ffmpeg 6 restarts the tile when
  // a screenshot's format changes and silently drops every frame before it (GitHub's runner did, 2026-12-14).
  const shots = Array.from({ length: n }, (_, i) => path.join(tmp, `s-${String(i + 1).padStart(4, '0')}.png`));
  const sh = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...shots.flatMap(f => ['-i', f]), '-filter_complex',
    shots.map((_, i) => `[${i}:v]scale=360:-1,format=rgb24,setsar=1[f${i}];`).join('') + shots.map((_, i) => `[f${i}]`).join('')
    + `concat=n=${n}:v=1,tile=${cols}x${rows}:padding=14:margin=14:color=0x1c1c1c[o]`, '-map', '[o]', '-frames:v', '1', sheetOut], { encoding: 'utf8' });
  if (sh.status !== 0) console.warn('contact sheet failed:', sh.stderr);
  else console.log('wrote', path.relative(process.cwd(), sheetOut));
  fs.rmSync(tmp, { recursive: true, force: true });

  // ---------- 8. render ----------
  if (wantVideo) {
    const out = path.join(dir, preview ? 'reel.preview.mp4' : 'reel.mp4');
    const frames = Math.ceil(totalOut / 1000 * fps);
    const ffArgs = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-'];
    let ai = 1;
    const vi = hasVoice ? ai++ : -1;
    if (hasVoice) ffArgs.push('-i', voiceFile);
    const bi = hasBed ? ai++ : -1;
    if (hasBed) ffArgs.push('-stream_loop', '-1', '-i', bedFile);
    const sec = totalOut / 1000, bedVol = spec.bedVolume != null ? spec.bedVolume : (voiceless ? 0.5 : 0.16);
    const fadeIn = voiceless ? 0.3 : 0.6, fadeOut = voiceless ? 0.5 : 1;
    ffArgs.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', preview ? '26' : '16', '-preset', preview ? 'veryfast' : 'medium', '-r', String(fps));
    if (hasVoice || hasBed) {
      const bedF = `[${bi}:a]volume=${bedVol},afade=t=in:st=0:d=${fadeIn},afade=t=out:st=${Math.max(0, sec - fadeOut).toFixed(3)}:d=${fadeOut},atrim=0:${sec.toFixed(3)}`;
      let fc;
      if (hasVoice && hasBed) fc = `[${vi}:a]apad=whole_dur=${sec.toFixed(3)}[v];${bedF}[b];[v][b]amix=inputs=2:duration=longest:normalize=0,atrim=0:${sec.toFixed(3)}[a]`;
      else if (hasBed) fc = `${bedF}[a]`;
      else fc = `[${vi}:a]apad=whole_dur=${sec.toFixed(3)},atrim=0:${sec.toFixed(3)}[a]`;
      ffArgs.push('-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-c:a', 'aac', '-b:a', '192k');
    }
    ffArgs.push('-t', sec.toFixed(3), '-movflags', '+faststart', out);
    const ff = spawn('ffmpeg', ffArgs);
    ff.stderr.on('data', d => process.stderr.write(d));
    const done = new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))));
    const t0 = Date.now();
    for (let i = 0; i < frames; i++) {
      await frameAt(Math.min(totalOut - 1, i * 1000 / fps));
      const buf = await page.screenshot({ type: 'png' });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 150 === 0) process.stdout.write(`\r${i}/${frames} frames`);
    }
    ff.stdin.end();
    await done;
    const secs = ((Date.now() - t0) / 1000) | 0;
    console.log(`\rwrote ${path.relative(process.cwd(), out)}  ${frames} frames @ ${fps} fps, ${sec.toFixed(1)} s, ${hasVoice ? 'voice' : 'silent'}${hasBed ? ' + bed' : ''}, ${secs}s to render`);
    fs.writeFileSync(path.join(dir, 'reel.render-time.txt'), `${preview ? 'preview' : 'full'} ${sec.toFixed(1)} s reel in ${secs} s\n`);
  }
  if (spec.coverAt != null) {            // an X-ray reel's cover is one of its own frames, without the caption band
    await frameAt(spec.coverAt, { bar: false });
    const full = path.join(dir, 'cover.jpg'), grid = path.join(dir, 'cover-grid.jpg');
    await page.screenshot({ path: full, type: 'jpeg', quality: 93 });
    if (!preview) spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', full, '-vf', 'crop=1080:1440:0:240', '-q:v', '2', grid]);
    const miss = await page.evaluate(() => TRIG.missing || 0); if (miss) issues.push(`film: ${miss} frame(s) did not load`);
  }
  await page.close();
  await makeCover();
  await browser.close();

  if (issues.length) { console.log(`\n${issues.length} issue(s):`); issues.forEach(w => console.log(' -', w)); }
  else console.log('lint clean');
  fs.writeFileSync(path.join(dir, 'reel.lint.txt'), issues.join('\n') + '\n');
}
main().catch(e => { console.error(e); process.exit(1); });
