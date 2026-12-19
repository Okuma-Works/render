/* ==========================================================================
   FOREIGN YIELD · Trig Point reel engine, round two
   One survey sheet, one camera: every scene is a panel laid out on a large
   sheet; the camera pans and zooms between panels (no hard cuts), and keeps
   a slow push and drift on every scene. Scenes are still pure functions of
   time: render(t) draws the scene at t ms from its start (t may be negative
   during the camera move in).
   Page API (driven by tools/reel/build.js):
     await __init(scenes, meta)     scenes: [{type, data, start, end}]
     __frame(T, caption, opts)      draw reel time T (ms)
     __lintAt(T)                    safe-zone and overlap report at a rest pose
   Plotting, not decoration: lines are measured out by a pen dot, crosshairs
   lock, numbers roll. No bounce, no gradients, no glow, no shadows.
   ========================================================================== */
(function () {
  'use strict';
  const TRIG = (window.TRIG = { scenes: {}, warnings: [], SAFE: { x0: 80, x1: 920, y0: 250, y1: 1600 }, scaleNow: 1 });
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3';

  // ---------- easing ----------
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t;
    const dX = t => (3 * ax * t + 2 * bx) * t + cx;
    return x => {
      if (x <= 0) return 0; if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 8; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= (X(t) - x) / d; }
      return Y(Math.min(1, Math.max(0, t)));
    };
  }
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = {
    out: bezier(0.22, 1, 0.36, 1),
    inOut: bezier(0.65, 0, 0.35, 1),
    in: bezier(0.55, 0, 1, 0.45),
    quint: x => 1 - Math.pow(1 - clamp(x), 5),
    linear: x => clamp(x),
  };
  const p = (t, start, dur, e = 'out') => ease[e](clamp((t - start) / dur));

  // ---------- DOM helpers ----------
  function el(parent, cls, css, html) {
    const d = document.createElement('div');
    if (cls) d.className = cls;
    if (css) d.style.cssText = css;
    if (html != null) d.innerHTML = html;
    parent.appendChild(d);
    return d;
  }
  function sv(parent, tag, attrs) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
    parent.appendChild(n);
    return n;
  }
  function svgBox(parent, css, w, h) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('width', w); s.setAttribute('height', h); s.setAttribute('viewBox', `0 0 ${w} ${h}`);
    s.style.cssText = 'position:absolute;overflow:visible;' + (css || '');
    parent.appendChild(s);
    return s;
  }
  function draw(e, k) {
    const L = e.__len || (e.__len = e.getTotalLength());
    if (k >= 1) { e.style.strokeDasharray = 'none'; e.style.strokeDashoffset = '0'; return; }
    e.style.strokeDasharray = `${L} ${L}`;
    e.style.strokeDashoffset = L * (1 - clamp(k));
  }
  function fit(e, maxW, minScale = 0.4) {
    const w = e.getBoundingClientRect().width / TRIG.scaleNow;
    if (w > maxW) e.style.fontSize = (parseFloat(getComputedStyle(e).fontSize) * Math.max(minScale, maxW / w)) + 'px';
  }

  // ---------- text markup: *accent*, \n = hard line break ----------
  function parseMarkup(text) {
    const lines = []; let em = false;
    String(text).split('\n').forEach(line => {
      const words = [];
      line.split(/(\*)/).forEach(seg => {
        if (seg === '*') { em = !em; return; }
        seg.split(/\s+/).filter(Boolean).forEach(w => words.push({ w, em }));
      });
      lines.push(words);
    });
    return lines;
  }
  const lineHTML = text => String(text).replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // ---------- voice words: anchors and sync ----------
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  TRIG.warn = m => { if (TRIG.warnings.indexOf(m) < 0) TRIG.warnings.push(m); };
  TRIG.at = function (spec, voice, fallback, label) {
    if (typeof spec === 'number') return spec;
    if (typeof spec !== 'string') return fallback;
    const toks = spec.split(/\s+/).map(norm).filter(Boolean);
    const v = (voice || []).map(x => norm(x.w));
    for (let i = 0; i + toks.length <= v.length; i++) {
      let ok = true;
      for (let j = 0; j < toks.length; j++) if (v[i + j] !== toks[j]) { ok = false; break; }
      if (ok) return voice[i].s;
    }
    TRIG.warn(`anchor "${spec}" not found in the voice words (${label || 'scene'}); using ${fallback}`);
    return fallback;
  };
  TRIG.matchWords = function (tokens, voice, fallbackStart, step) {
    const out = new Array(tokens.length).fill(null);
    let j = 0;
    tokens.forEach((tk, i) => {
      const n = norm(tk);
      for (let k = j; k < Math.min(voice.length, j + 6); k++) {
        if (norm(voice[k].w) === n) { out[i] = voice[k].s; j = k + 1; break; }
      }
    });
    for (let i = 0; i < out.length; i++) {
      if (out[i] != null) continue;
      let a = i - 1; while (a >= 0 && out[a] == null) a--;
      let b = i + 1; while (b < out.length && out[b] == null) b++;
      if (a >= 0 && b < out.length) out[i] = lerp(out[a], out[b], (i - a) / (b - a));
      else if (a >= 0) out[i] = out[a] + step;
      else out[i] = (b < out.length ? out[b] - (b - i) * step : fallbackStart + i * step);
    }
    return out.map(x => Math.max(0, x));
  };

  // ==========================================================================
  // Shared pieces
  // ==========================================================================
  const TRI_SM = `<svg viewBox="0 0 26 24"><path d="M13 2.5 24 22H2Z" fill="none" stroke="currentColor" stroke-width="3"/></svg>`;
  function kicker(parent, text, y, ink) {
    const k = el(parent, 'kicker mono' + (ink ? ' ink' : ''), `top:${y}px`, TRI_SM + `<span data-lint>${text}</span>`);
    k.render = (t, at = 0) => { const q = p(t, at, 380); k.style.opacity = q; k.style.transform = `translateX(${(1 - q) * -24}px)`; };
    return k;
  }

  // a pen dot that leads a line as it draws
  function pen(parent, red) { return el(parent, 'pen' + (red ? ' red' : ''), ''); }

  // a ruled line, measured out left to right (or top to bottom) with a pen dot at its head
  function line(parent, o) {
    const rule = el(parent, 'abs', `left:${o.x}px;top:${o.y}px;width:${o.vertical ? o.h : o.w}px;height:${o.vertical ? o.w : o.h}px;background:${o.color || INK};transform-origin:${o.vertical ? 'center top' : 'left center'};transform:scale(0)`);
    const dot = o.pen === false ? null : pen(parent, o.red);
    return {
      rule, dot,
      set(k) {
        k = clamp(k);
        rule.style.transform = o.vertical ? `scaleY(${k})` : `scaleX(${k})`;
        if (dot) {
          if (o.vertical) { dot.style.left = (o.x + (o.h / 2)) + 'px'; dot.style.top = (o.y + o.w * k) + 'px'; }
          else { dot.style.left = (o.x + o.w * k) + 'px'; dot.style.top = (o.y + o.h / 2) + 'px'; }
          dot.style.opacity = k > 0 && k < 1 ? 1 : 0;
        }
      },
    };
  }

  // the numbered source rail: rule measures out (pen leads), lines arrive, then stay
  function rail(parent, sources, y) {
    const ln = line(parent, { x: 80, y, w: 840, h: 2 });
    const html = (sources || []).map(s => `<div>${s.n != null ? `<i>${s.n}</i> ` : ''}${s.text}</div>`).join('');
    const tx = el(parent, 'rail-tx', `top:${y + 18}px`, html);
    tx.setAttribute('data-lint', '');
    return {
      ln, tx,
      render(t, at) {
        ln.set(p(t, at, 460, 'inOut'));
        const q = p(t, at + 160, 360);
        tx.style.opacity = q; tx.style.transform = `translateY(${(1 - q) * 10}px)`;
      },
    };
  }

  // ---------- type block: words rise from behind a baseline mask ----------
  // cfg: markup, left, top, size, lh, fitW, minSize, maxSize, css, cls,
  //      at: [per-line ms|phrase] | present: true (all words set from t=0) | default: match the voice,
  //      voice, stagger (ms between words of a line), underline (false to skip), ulAt
  function typeBlock(parent, cfg) {
    const lh = cfg.lh || 0.95;
    const lines = parseMarkup(cfg.markup);
    const box = el(parent, 'abs ' + (cfg.cls || 'h'), `${cfg.z ? 'z-index:' + cfg.z + ';will-change:transform;' : ''}left:${cfg.left != null ? cfg.left : 80}px;top:${cfg.top || 0}px;font-size:${cfg.size || 100}px;line-height:${lh};${cfg.css || ''}`);
    const words = [], lineEls = [];
    lines.forEach((ln, li) => {
      const L = el(box, 'tl', '');
      lineEls.push(L);
      ln.forEach((wd, i) => {
        const m = document.createElement('span'); m.className = 'm' + (wd.em ? ' em' : '');
        const mi = document.createElement('span'); mi.className = 'mi'; mi.textContent = wd.w; mi.setAttribute('data-lint', '');
        m.appendChild(mi); L.appendChild(m);
        if (i < ln.length - 1) L.appendChild(document.createTextNode(' '));
        words.push({ m, mi, w: wd.w, em: wd.em, line: li, idx: i });
      });
    });
    if (cfg.fitW) {
      let maxW = 0; lineEls.forEach(L => { maxW = Math.max(maxW, L.offsetWidth); });
      const size0 = parseFloat(box.style.fontSize);
      box.style.fontSize = clamp(size0 * (cfg.fitW - 12) / maxW, cfg.minSize || 40, cfg.maxSize || 400) + 'px';
      if (parseFloat(box.style.fontSize) < (cfg.warnBelow || 44)) TRIG.warn('text set very small (' + Math.round(parseFloat(box.style.fontSize)) + 'px) to fit 840: break it into lines with \\n: ' + String(cfg.markup).slice(0, 40));
    }
    const size = parseFloat(box.style.fontSize);
    if (cfg.wrapW) lineEls.forEach(L => { L.style.whiteSpace = 'normal'; L.style.width = cfg.wrapW + 'px'; });
    else lineEls.forEach(L => { L.style.height = (lh * size) + 'px'; });
    const height = cfg.wrapW ? box.offsetHeight : lines.length * lh * size;
    let width = 0; lineEls.forEach(L => { width = Math.max(width, L.offsetWidth); });
    const stag = cfg.stagger != null ? cfg.stagger : 70;
    if (cfg.present) words.forEach(w => { w.s = -2000; });
    else if (cfg.at != null) {
      lines.forEach((ln, li) => {
        const a = Array.isArray(cfg.at) ? cfg.at[li] : cfg.at;
        const base = TRIG.at(a, cfg.voice, 200 + li * 500, 'type line ' + (li + 1));
        words.filter(w => w.line === li).forEach(w => { w.s = base + w.idx * stag; });
      });
    } else {
      const t0 = TRIG.matchWords(words.map(w => w.w), cfg.voice || [], cfg.start != null ? cfg.start : 200, 260);
      words.forEach((w, i) => { w.s = t0[i]; });
    }
    // pen underlines under runs of accent words
    const uls = [];
    if (cfg.underline !== false && !cfg.wrapW) {
      lines.forEach((ln, li) => {
        const ws = words.filter(w => w.line === li);
        let run = [];
        const flush = () => {
          if (!run.length) return;
          const a = run[0].m, b = run[run.length - 1].m;
          const x = a.offsetLeft + 0.05 * size, w = (b.offsetLeft + b.offsetWidth) - a.offsetLeft - 0.1 * size;
          const bl = ((lh - 1.088) / 2 + 0.878) * size;
          const th = Math.max(4, Math.min(11, size * 0.05));
          const y = bl + size * 0.13;
          const u = el(lineEls[li], 'ul', `left:${x}px;top:${y}px;width:${w}px;height:${th}px;transform:scaleX(0)`);
          const dot = pen(lineEls[li], true); dot.style.top = (y + th / 2) + 'px';
          const last = run[run.length - 1];
          uls.push({ u, dot, x, w, at: (cfg.ulAt != null ? cfg.ulAt : last.s + 330) });
          run = [];
        };
        ws.forEach(w => { if (w.em) run.push(w); else flush(); });
        flush();
      });
    }
    return {
      box, words, height, width, size, lineEls, uls,
      lastAt: Math.max(...words.map(w => w.s), 0),
      render(t) {
        words.forEach(w => {
          const k = p(t, w.s, cfg.dur || 300);
          w.mi.style.transform = k >= 1 ? 'none' : `translateY(${(1 - k) * 1.4}em)`;
          w.m.style.overflow = k >= 1 ? 'visible' : 'hidden';
          w.mi.style.visibility = k > 0 ? 'visible' : 'hidden';   // letter tips showed above the mask while a word waited
        });
        uls.forEach(o => {
          const k = p(t, o.at, 460, 'inOut');
          o.u.style.transform = `scaleX(${k})`;
          o.dot.style.left = (o.x + o.w * k) + 'px';
          o.dot.style.opacity = k > 0 && k < 1 ? 1 : 0;
        });
      },
    };
  }

  // ---------- mechanical counter: each digit rolls on its own vertical strip ----------
  // cfg: text "€45,000" (digits roll, the rest is set), unit "%" | " years" (smaller, ink),
  //      left, top, size, fitW, stretch, weight, color, unitColor, rollMs, locks [ms per digit, from t=0]
  function counter(parent, cfg) {
    const size0 = cfg.size || 200;
    const stretch = cfg.stretch || 100, weight = cfg.weight || 300;
    const ls = cfg.ls != null ? cfg.ls : -0.03;
    const box = el(parent, 'ctr', `${cfg.z ? 'z-index:' + cfg.z + ';will-change:transform;' : ''}left:${cfg.left != null ? cfg.left : 80}px;top:${cfg.top || 0}px;font-size:${size0}px;font-stretch:${stretch}%;font-weight:${weight};color:${cfg.color || RED};letter-spacing:${ls}em;font-variant-numeric:tabular-nums lining-nums`);
    box.setAttribute('data-lint', '');
    if (cfg.hero) box.setAttribute('data-hero', '');
    const probe = el(parent, 'tx', `visibility:hidden;font-size:100px;font-stretch:${stretch}%;font-weight:${weight};letter-spacing:${ls}em`);
    let dw = 0;
    for (let d = 0; d < 10; d++) { probe.textContent = String(d); dw = Math.max(dw, probe.getBoundingClientRect().width / TRIG.scaleNow); }
    probe.remove();
    dw = dw / 100;
    const chars = [...String(cfg.text)];
    const slots = [];
    const REP = 5;
    chars.forEach(ch => {
      if (/\d/.test(ch)) {
        const s = el(box, 'ds', `width:${dw}em`);
        const strip = el(s, 'dstrip', '');
        const c0 = el(strip, '', ''), c1 = el(strip, '', '');
        slots.push({ s, strip, c0, c1, fin: +ch, k: slots.filter(x => x.k >= 0).length });
      } else {
        const st = el(box, 'dst', '', ch === ' ' ? '&nbsp;' : ch);
        slots.push({ st, k: -1 });
      }
    });
    const digits = slots.filter(x => x.k >= 0);
    const n = digits.length;
    digits.forEach((d, i) => {
      const spins = (cfg.rollMs || 1100) > 900 ? 2 : 1;
      d.off = ((i * 37 + 11) % 7) + 1.5;
      d.L = 10 * spins + d.off;
      d.finalIdx = d.fin + 10 * (REP - 1);
      if (cfg.locks) { d.delay = 0; d.lock = cfg.locks[i] != null ? cfg.locks[i] : 0; d.L = d.lock > 0 ? 10 + d.off : 0; }
      else { d.delay = i * 60; d.lock = (cfg.rollMs || 1100) * (0.55 + 0.45 * (i + 1) / n); }
    });
    let unit = null;
    if (cfg.unit) {
      unit = el(box, 'cunit', `font-size:${cfg.unitScale || 0.375}em;font-weight:${cfg.unitWeight || 400};font-stretch:${cfg.unitStretch || stretch}%;color:${cfg.unitColor || INK};margin-left:${cfg.unitGap != null ? cfg.unitGap : 0.08}em;margin-bottom:0.104em;letter-spacing:0`, String(cfg.unit).replace(/ /g, '&nbsp;'));
    }
    if (cfg.fitW) {
      const w = box.offsetWidth;
      if (w > cfg.fitW || cfg.fillW) box.style.fontSize = (size0 * cfg.fitW / w) + 'px';
    }
    const size = parseFloat(box.style.fontSize);
    const lockEnd = Math.max(...digits.map(d => d.lock), 0);
    return {
      box, size, w: box.offsetWidth, h: size, lockEnd, digits,
      render(t, at = 0, staticsAt) {
        const tt = t - at;
        if (!cfg.locks) box.style.opacity = tt >= -30 ? 1 : 0;
        digits.forEach(d => {
          const E = d.lock <= d.delay ? 1 : ease.out(clamp((tt - d.delay) / (d.lock - d.delay)));
          const P = d.finalIdx - d.L * (1 - E), i0 = Math.floor(P + 1e-6), fr = Math.max(0, P - i0);
          d.c0.textContent = String(i0 % 10); d.c1.textContent = String((i0 + 1) % 10);
          d.strip.style.transform = `translateY(${-fr}em)`;
        });
        const sa = staticsAt != null ? staticsAt : at;
        slots.forEach(x => { if (x.st) x.st.style.opacity = cfg.staticsPresent ? 1 : p(t, sa, 260); });
        if (unit) unit.style.opacity = cfg.staticsPresent ? 1 : p(t, (cfg.unitAt != null ? cfg.unitAt : at + lockEnd * 0.6), 300);
      },
    };
  }

  TRIG.u = { clamp, lerp, ease, p, el, sv, svgBox, draw, fit, parseMarkup, lineHTML, kicker, rail, pen, line, typeBlock, counter, INK, RED, PAPER, TRI_SM, bezier };

  // ==========================================================================
  // World: the sheet, the panels, the camera
  // ==========================================================================
  const stage = document.getElementById('stage');
  const world = el(stage, '', ''); world.id = 'world';
  const chromeRoot = el(stage, 'layer', ''); chromeRoot.id = 'chrome';
  const bar = el(stage, '', ''); bar.id = 'bar';
  const barTxt = el(bar, 'txt', ''); const barIn = el(barTxt, '', '');

  const PANEL_DX = 1280;
  const origin = i => ({ ox: i * PANEL_DX, oy: Math.round(300 * Math.sin(i * 2.1 + 0.6)) });
  const state = { scenes: [], meta: {}, S: [], E: [] };
  TRIG.state = state;

  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function grainURL() {
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N), r = mulberry(0x7B19);
    for (let i = 0; i < N * N; i++) {
      const v = r(), a = Math.floor(v * v * v * 22);     // mostly clear, a few faint specks
      img.data[i * 4] = 20; img.data[i * 4 + 1] = 48; img.data[i * 4 + 2] = 74; img.data[i * 4 + 3] = a;
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  // ---------- camera ----------
  // drift progress of scene i. A looping (voiceless, single scene) reel drifts out and back so its last frame meets its first.
  function prog(i, T, freeze) {
    if (freeze) return 0;
    const S = state.S[i], E = state.E[i];
    if ((state.meta.voiceless || state.meta.loop) && state.S.length === 1) return 0.5 - 0.5 * Math.cos(2 * Math.PI * clamp((T - S) / (E - S)));
    return clamp((T - S + 300) / (E - S + 600));
  }
  function pose(i, T, freeze) {
    const { ox, oy } = origin(i), S = state.S[i], E = state.E[i];
    const pr = prog(i, T, freeze);
    const dir = i % 2 ? 1 : -1;
    return { cx: ox + 540 + dir * 9 * pr, cy: oy + 960 + 10 * pr, s: 1 + 0.026 * pr, pr };
  }
  function camera(T, freeze) {
    const n = state.S.length;
    let i = 0;
    for (let k = 1; k < n; k++) if (T >= state.S[k] - 300) i = k;
    if (i >= 1 && T < state.S[i] + 150) {
      const k = (T - (state.S[i] - 300)) / 450, e = ease.inOut(clamp(k));
      const A = pose(i - 1, T, freeze), B = pose(i, T, freeze);
      return { cx: lerp(A.cx, B.cx, e), cy: lerp(A.cy, B.cy, e), s: lerp(A.s, B.s, e) * (1 - 0.13 * Math.sin(Math.PI * e)), i, e, moving: true, from: i - 1 };
    }
    const P = pose(i, T, freeze);
    return Object.assign(P, { i, e: 1, moving: false });
  }
  TRIG.camera = camera;

  TRIG.ready = Promise.all([
    document.fonts.load('620 100px Archivo', 'AaÅ°′″€0123456789'),
    document.fonts.load('300 100px Archivo'),
    document.fonts.load('500 28px "Azeret Mono"', 'AaN°′″0123456789'),
  ]).then(() => document.fonts.ready);

  let traverse = null, sheetStrip = null, tapeG = null;
  window.__init = async function (scenes, meta) {
    await TRIG.ready;
    world.innerHTML = ''; chromeRoot.innerHTML = ''; world.style.transform = ''; TRIG.scaleNow = 1;
    TRIG.warnings.length = 0;
    meta = meta || {};
    state.meta = meta; state.scenes = []; state.S = scenes.map(s => s.start); state.E = scenes.map(s => s.end);
    const n = scenes.length;
    // the sheet: grain, grid, plus marks
    const W = n * PANEL_DX + 3200, H = 4200, X0 = -1600, Y0 = -2000;
    const sheet = el(world, '', `position:absolute;left:${X0}px;top:${Y0}px;width:${W}px;height:${H}px;background:url(${grainURL()});background-size:256px 256px`);
    const gs = svgBox(sheet, 'left:0;top:0', W, H);
    const pid = 'g' + n;
    const defs = sv(gs, 'defs'), pat = sv(defs, 'pattern', { id: pid, width: 120, height: 120, patternUnits: 'userSpaceOnUse', x: (-X0) % 120, y: (-Y0) % 120 });
    sv(pat, 'path', { d: 'M120 0H0V120', fill: 'none', stroke: INK, 'stroke-width': 1.5, 'stroke-opacity': 0.07 });
    sv(gs, 'rect', { x: 0, y: 0, width: W, height: H, fill: `url(#${pid})` });
    for (let gx = (-X0) % 480; gx < W; gx += 480) for (let gy = (-Y0) % 480; gy < H; gy += 480) {
      sv(gs, 'path', { d: `M${gx - 9} ${gy}H${gx + 9}M${gx} ${gy - 9}V${gy + 9}`, stroke: INK, 'stroke-width': 2, 'stroke-opacity': 0.22, fill: 'none' });
    }
    // panels
    scenes.forEach((sc, i) => {
      const { ox, oy } = origin(i);
      const panel = el(world, 'panel', `left:${ox}px;top:${oy}px`); panel.dataset.i = i;
      const content = el(panel, 'content', '');
      const S = TRIG.scenes[sc.type];
      if (!S) throw new Error('unknown scene type: ' + sc.type);
      const d = sc.data || {}; d.__voice = d.__voice || [];
      const ctx = { index: i, count: n, start: sc.start, end: sc.end, dur: sc.end - sc.start, meta };
      const inst = S.build(content, d, ctx) || {};
      state.scenes.push({ panel, content, inst, type: sc.type, data: d });
    });
    // the traverse: a survey line between station markers, drawn as the camera travels
    const tv = svgBox(world, 'left:0;top:0', 1, 1);
    const A = i => ({ x: origin(i).ox + 540, y: origin(i).oy + 1370 });
    const segs = [];
    for (let i = 0; i < n - 1; i++) {
      const a = A(i), b = A(i + 1);
      segs.push(sv(tv, 'path', { d: `M${a.x} ${a.y}L${b.x} ${b.y}`, stroke: INK, 'stroke-width': 3, fill: 'none' }));
    }
    const marks = [];
    for (let i = 0; i < n; i++) {
      const a = A(i);
      const g = sv(tv, 'g', { transform: `translate(${a.x} ${a.y})` });
      sv(g, 'path', { d: 'M0 -26 L16 2 H-16 Z', fill: PAPER, stroke: INK, 'stroke-width': 3 });
      sv(g, 'circle', { cx: 0, cy: -6, r: 4, fill: RED });
      marks.push(g);
    }
    const penDot = sv(tv, 'circle', { r: 8, fill: RED, opacity: 0 });
    traverse = { segs, marks, penDot, A, n };
    // chrome: registration crosses, head line
    const cs = svgBox(chromeRoot, 'left:0;top:0', 1080, 1920);
    [[60, 226], [1020, 226], [60, 1674], [1020, 1674]].forEach(([cx, cy]) => {
      sv(cs, 'path', { d: `M${cx - 22} ${cy}H${cx + 22}M${cx} ${cy - 22}V${cy + 22}`, stroke: INK, 'stroke-width': 2.5, fill: 'none' });
    });
    // a measuring tape along the foot of the content: it keeps reading while the sheet moves
    const tp = svgBox(chromeRoot, 'left:0;top:0', 1080, 1920);
    const TY = meta.voiceless ? 1628 : 1390;
    sv(tp, 'path', { d: `M0 ${TY}H1080`, stroke: INK, 'stroke-width': 2, 'stroke-opacity': 0.5, fill: 'none' });
    let td = ''; for (let i = -1; i < 47; i++) { const x = i * 24; td += `M${x} ${TY}V${TY - (i % 5 === 0 ? 16 : 8)}`; }
    tapeG = sv(tp, 'path', { d: td, stroke: INK, 'stroke-width': 2, 'stroke-opacity': 0.5, fill: 'none' });
    sv(tp, 'path', { d: `M540 ${TY + 2}L548 ${TY - 12}H532Z`, fill: RED });
    const head = el(chromeRoot, 'head mono', '');
    const hl = el(head, 'hl-l', '', meta.head || ''); hl.setAttribute('data-lint', '');
    if (!meta.sheet) { const hw = hl.getBoundingClientRect().width; if (hw > 836) hl.style.fontSize = (parseFloat(getComputedStyle(hl).fontSize) * 836 / hw) + "px"; }   // a long place name must not push the head line out of the safe zone
    sheetStrip = null;
    if (meta.sheet) {
      const roll = el(head, 'roll', ''); roll.setAttribute('data-lint', ''); roll.style.width = '5.6em';
      const strip = el(roll, '', 'will-change:transform');
      for (let i = 0; i < n; i++) el(strip, '', 'text-align:right', String(i + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0'));
      sheetStrip = strip;
    }
    const cues = [];
    state.scenes.forEach((s, i) => (s.inst.cues || []).forEach(c => cues.push({ t: Math.round(state.S[i] + c.t), event: c.event, scene: i })));
    return { warnings: TRIG.warnings.slice(), cues };
  };

  // ---------- caption band ----------
  let capId = null;
  function renderBar(c, T, show) {
    bar.style.display = show ? 'block' : 'none';
    if (!show) return;
    if (!c) { if (capId !== null) { barIn.innerHTML = ''; capId = null; } return; }
    if (c.id !== capId) {
      capId = c.id; barIn.innerHTML = '';
      c.words.forEach((w, i) => {
        const s = document.createElement('span'); s.className = 'cw'; s.textContent = w.w; s.setAttribute('data-lint-cap', ''); barIn.appendChild(s);
        if (i < c.words.length - 1) barIn.appendChild(document.createTextNode(' '));
      });
    }
    const spans = barIn.querySelectorAll('.cw');
    c.words.forEach((w, i) => {
      const next = c.words[i + 1];
      const on = T >= w.s && (!next || T < next.s);
      spans[i].className = 'cw' + (on ? ' on' : (T >= w.s ? ' past' : ''));
    });
  }

  // ---------- frame ----------
  window.__frame = function (T, caption, opts) {
    opts = opts || {};
    const cam = camera(T, opts.freeze);
    TRIG.scaleNow = cam.s;
    world.style.transform = `translate(540px,960px) scale(${cam.s}) translate(${-cam.cx}px,${-cam.cy}px)`;
    state.scenes.forEach((sc, i) => {
      const S = state.S[i], E = state.E[i];
      const live = (T >= S - 460 && T <= E + 460) || opts.all || (i === 0 && T < S + 460);
      if (!live) return;
      const pr = prog(i, T, opts.freeze);
      const dir = i % 2 ? 1 : -1;
      sc.content.style.transform = `translate(${(-dir * 6 * pr).toFixed(2)}px,${(5 * pr).toFixed(2)}px)`;
      if (sc.inst.render) sc.inst.render(T - S);
    });
    const tr = traverse;
    let pd = 0;
    tr.segs.forEach((s, i) => {
      let k = 0;
      if (T >= state.S[i + 1] + 150) k = 1; else if (T > state.S[i + 1] - 300) k = ease.inOut(clamp((T - (state.S[i + 1] - 300)) / 450));
      draw(s, k);
      s.style.opacity = k >= 1 ? clamp(1 - (T - (state.S[i + 1] + 150)) / 500) : 1;
      if (k > 0 && k < 1) { const a = tr.A(i), b = tr.A(i + 1); tr.penDot.setAttribute('cx', lerp(a.x, b.x, k)); tr.penDot.setAttribute('cy', lerp(a.y, b.y, k)); pd = 1; }
    });
    tr.penDot.setAttribute('opacity', pd);
    tr.marks.forEach((g, i) => {
      const near = i === 0 ? clamp(1 - T / 400) : clamp(1 - Math.abs(T - state.S[i]) / 520);
      g.setAttribute('opacity', state.meta.voiceless ? 0 : (cam.moving && (cam.i === i || cam.from === i)) ? 1 : near);
    });
    if (sheetStrip) sheetStrip.style.transform = `translateY(${-(cam.moving ? lerp(cam.from, cam.i, cam.e) : cam.i) * 32}px)`;
    if (state.meta.voiceless) {                       // the tape travels a whole number of ticks per loop, so it meets itself
      const L = Math.max(1, state.E[state.E.length - 1]), cyc = Math.max(1, Math.round(L * 0.034 / 120));
      tapeG.setAttribute('transform', `translate(${-(120 * cyc * ((T / L) % 1))} 0)`);
    } else tapeG.setAttribute('transform', `translate(${-((Math.max(0, T) * 0.034) % 120)} 0)`);
    renderBar(caption, T, opts.bar !== false && !state.meta.voiceless);
  };

  // ---------- lint ----------
  window.__lintAt = function (T, caption) {
    window.__frame(T, caption, { freeze: true });
    const cam = camera(T, true);
    const out = [], S = TRIG.SAFE, sc = state.scenes[cam.i];
    const vis = e => {
      for (let n = e; n && n !== stage; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || parseFloat(cs.opacity) < 0.05 || cs.visibility === 'hidden') return false;
      }
      return true;
    };
    const items = [];
    const take = (e, cap) => {
      if (!vis(e)) return;
      if (e.classList.contains('mi') && e.style.transform && e.style.transform !== 'none') return;   // still rising behind its mask
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      items.push({ e, r, cap, name: (e.textContent || e.className || '').toString().trim().slice(0, 30) });
    };
    sc.panel.querySelectorAll('[data-lint]').forEach(e => take(e, false));
    chromeRoot.querySelectorAll('[data-lint]').forEach(e => take(e, false));
    const capsOn = bar.style.display !== 'none';
    if (capsOn) barIn.querySelectorAll('[data-lint-cap]').forEach(e => take(e, true));
    items.forEach(({ e, r, cap, name }) => {
      if (e.hasAttribute('data-bleed')) return;
      if (r.left < S.x0 - 2 || r.right > S.x1 + 2 || r.top < S.y0 - 2 || r.bottom > S.y1 + 2)
        out.push(`outside safe zone: "${name}" [${r.left | 0},${r.top | 0} - ${r.right | 0},${r.bottom | 0}]`);
      if (!cap && capsOn && r.bottom > 1396 - 8 && !e.hasAttribute('data-under-caps'))
        out.push(`content reaches the caption band: "${name}" bottom ${r.bottom | 0}`);
    });
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      if (a.e.hasAttribute('data-overlap-ok') || b.e.hasAttribute('data-overlap-ok')) continue;
      const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (ox > 4 && oy > 4) out.push(`overlap: "${a.name}" x "${b.name}"`);
    }
    return out;
  };
  // frame one: the hero must be on screen, fully opaque, and no logo
  window.__lintFrameOne = function () {
    window.__frame(0, null, { freeze: true });
    const out = [], panel = state.scenes[0].panel;
    const hero = panel.querySelector('[data-hero]');
    if (!hero) out.push('frame one: no [data-hero] element (figure or headline) in the first scene');
    else {
      let o = 1; for (let n = hero; n && n !== stage; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
      const r = hero.getBoundingClientRect();
      if (o < 0.98) out.push('frame one: the hero is not fully opaque (' + o.toFixed(2) + ')');
      if (r.width < 200) out.push('frame one: the hero is too small to be a thumbnail');
    }
    if (panel.querySelector('[data-logo]')) out.push('frame one: contains a logo');
    return out;
  };
})();
