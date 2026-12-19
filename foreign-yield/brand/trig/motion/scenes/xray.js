/* xray: a Blender film of see-through things (Okuma-Works/render, branch xray-stills, xray/) laid on the survey sheet, with the
   kit's own type over it. One scene lasts the whole reel. Labels follow points of the 3D model ("tracks", in frame pixels).
   data: { film: { base, frames, fps }, tracks,
           heads:   [{ text, at, out, kicker, top, size, present }]     the headline slot, words rise in, leave together
           figures: [{ text, at, out, top, left, size, lead, leadAt, small, smallAt, unit }]   a rolling counter
           labels:  [{ text, sub, track, at, out, dx, dy, side, red, plate }]
           chips:   [{ text, left, at, out, top }]
           stamps:  [{ text, at, out, left, top, rot, size }]
           rails:   [{ sources, at, out, y }]
           end:     { cta, follow, at }
           cues:    [{ t, event }] }         times are ms on the reel clock; they come from the voice, like the film's own */
(function () {
  const { p, clamp, el, sv, svgBox, typeBlock, counter, rail, line, INK, RED, PAPER, TRI_SM } = TRIG.u;
  const gone = (t, out) => (out == null ? 1 : 1 - p(t, out - 170, 170, 'in'));

  TRIG.scenes.xray = {
    build(root, d) {
      const V = d.__voice, R = [], cues = (d.cues || []).slice();
      // ---- the film
      const img = document.createElement('img');
      img.style.cssText = 'position:absolute;left:0;top:0;width:1080px;height:1920px';
      root.appendChild(img);
      let shown = -1;
      TRIG.film = async f => {
        const k = clamp(f, 0, d.film.frames - 1); if (k === shown) return; shown = k;
        img.src = `${d.film.base}/${String(k).padStart(5, '0')}.webp`;
        try { await img.decode(); } catch (e) { TRIG.missing = (TRIG.missing || 0) + 1; }
      };
      const fps = d.film.fps || 30, every = d.film.every || 1;
      const filmFrame = t => Math.floor(Math.max(0, t) / 1000 * fps / every + 1e-4) * every;
      const spot = (name, t) => { const f = d.tracks[clamp(Math.round(Math.max(0, t) / 1000 * fps), 0, d.tracks.length - 1)]; return f && f[name]; };
      // keeps the headline readable where the model runs up behind it
      el(root, 'abs', `left:-60px;top:0;width:1200px;height:680px;background:linear-gradient(${PAPER} 0,${PAPER} 46%,rgba(238,235,227,0) 100%);opacity:.9`);

      const kick = (text, y, at, out) => {
        const k = el(root, 'kicker mono', `top:${y}px`, TRI_SM + `<span data-lint>${text}</span>`);
        R.push(t => { const q = at < 0 ? 1 : p(t, at, 380); k.style.opacity = q * gone(t, out); k.style.transform = `translateX(${(1 - q) * -24}px)`; });
      };
      (d.heads || []).forEach((h, i) => {
        if (h.kicker) kick(h.kicker, h.kickerTop || 322, h.kickerAt != null ? h.kickerAt : h.present ? -1 : Math.max(0, (Array.isArray(h.at) ? h.at[0] : h.at) - 120), h.kickerOut || h.out);
        if (!h.text) return;
        const tb = typeBlock(root, { markup: h.text, left: 80, top: h.top || (h.kicker ? 366 : 330), size: h.size || 120, lh: 0.98, fitW: 840, maxSize: h.size || 118, at: h.at, present: h.present, ulAt: h.ulAt, voice: V, stagger: 60, z: 3 });
        if (h.present) tb.box.setAttribute('data-hero', '');
        if (!h.present) cues.push({ t: Array.isArray(h.at) ? h.at[0] : h.at, event: 'row-text' });
        R.push(t => { tb.render(t); const g = gone(t, h.out); tb.box.style.opacity = g; tb.box.style.visibility = g > 0 ? 'visible' : 'hidden'; });
      });
      (d.figures || []).forEach(f => {
        const top = f.top || 430, c = counter(root, { text: f.text, unit: f.unit, left: f.left || 80, top, size: f.size || 172, fitW: f.fitW || 840, rollMs: f.rollMs || 900, stretch: f.stretch || 100, weight: 320, z: 3 });
        const ld = f.lead ? typeBlock(root, { markup: f.lead, left: f.left || 80, top: top - 64, size: 52, lh: 1.04, cls: 'lead', fitW: f.fitW || 840, maxSize: 52, at: f.leadAt != null ? f.leadAt : f.at - 300, voice: V, underline: false, stagger: 50, z: 3 }) : null;
        const sm = (f.small ? [].concat(f.small) : []).map(s => ({ tb: typeBlock(root, { markup: s.text, left: f.left || 80, top: top + c.size + 8, size: s.size || 46, lh: 1.08, cls: 'body', css: 'font-weight:560;color:#45596B', fitW: f.fitW || 840, maxSize: s.size || 46, at: s.at, voice: V, underline: false, stagger: 40, z: 3 }), out: s.out }));
        cues.push({ t: f.at, event: 'counter-roll' }, { t: Math.round(f.at + c.lockEnd), event: 'counter-landing' });
        R.push(t => {
          const g = gone(t, f.out); c.render(t, f.at); if (g < 1) c.box.style.opacity = t >= f.at ? g : 0;
          if (ld) { ld.render(t); ld.box.style.opacity = g; }
          sm.forEach(s => { s.tb.render(t); s.tb.box.style.opacity = g * gone(t, s.out); });
        });
      });
      (d.chips || []).forEach(c => {
        const tb = typeBlock(root, { markup: c.text, left: c.left, top: c.top || 500, size: c.size || 66, lh: 1.05, cls: 'lead', at: c.at, voice: V, z: 3, stagger: 60 });
        cues.push({ t: c.at, event: 'verdict-row' });
        R.push(t => { tb.render(t); tb.box.style.opacity = gone(t, c.out); });
      });
      // ---- names that ride on the model, on a small plate with a leader line
      const sg = svgBox(root, 'left:0;top:0;z-index:2', 1080, 1920);
      (d.labels || []).forEach(L => {
        const col = L.red ? RED : INK, big = L.size || 28;
        const b = el(root, 'abs mono', `left:0;top:0;z-index:3;white-space:nowrap;color:${col};font-size:${big}px;font-weight:600;line-height:1.12;${L.plate === false ? '' : `background:${PAPER};border:2.5px solid ${col};padding:9px 12px 8px;`}${L.figure ? 'font-family:var(--display);font-stretch:100%;letter-spacing:-.02em;font-weight:620;text-transform:none;' : ''}`,
          `<div>${L.text}</div>` + (L.sub ? `<div style="font-size:${Math.round(big * 0.86)}px;font-weight:500;opacity:.85">${L.sub}</div>` : ''));
        b.setAttribute('data-lint', '');
        const ld = L.leader === false ? null : sv(sg, 'path', { stroke: col, 'stroke-width': 2.5, fill: 'none' }), dot = ld && sv(sg, 'circle', { r: 5, fill: col });
        const w = b.offsetWidth, h = b.offsetHeight, side = L.side || 'right';
        if (!L.quiet) cues.push({ t: L.at, event: 'lock' });
        R.push(t => {
          const q = L.at <= 0 ? 1 : p(t, L.at, 300), g = q * gone(t, L.out), s = spot(L.track, t);
          b.style.opacity = g; if (ld) { ld.setAttribute('opacity', g); dot.setAttribute('opacity', g); }
          if (g <= 0 || !s) return;
          let x = s[0] + (L.dx || 0) - (side === 'left' ? w : side === 'mid' ? w / 2 : 0), y = s[1] + (L.dy || 0) - h / 2;
          x = clamp(x, 80, 920 - w); y = clamp(y, L.minY || 330, (L.maxY || 1372) - h);
          b.style.transform = `translate(${x.toFixed(1)}px,${(y + (1 - q) * 12).toFixed(1)}px)`;
          if (ld) {
            const ex = clamp(s[0], x, x + w), ey = clamp(s[1], y, y + h);
            ld.setAttribute('d', `M${s[0]} ${s[1]}L${s[0] + (ex - s[0]) * q} ${s[1] + (ey - s[1]) * q}`); dot.setAttribute('cx', s[0]); dot.setAttribute('cy', s[1]);
          }
        });
      });
      (d.stamps || []).forEach(s => {
        const b = el(root, 'abs', `left:${s.left}px;top:${s.top}px;z-index:4;color:${RED};border:9px solid ${RED};padding:6px;transform-origin:50% 50%;background:rgba(238,235,227,.86)`, `<div style="border:3px solid ${RED};padding:14px 24px 12px;font-stretch:125%;font-weight:800;font-size:${s.size || 64}px;line-height:1;letter-spacing:.01em;white-space:pre;text-align:center" data-lint data-overlap-ok>${s.text}</div>`);
        cues.push({ t: s.at, event: 'stamp' });
        R.push(t => {
          const k = clamp((t - s.at) / 150); b.style.visibility = t >= s.at ? 'visible' : 'hidden';
          b.style.opacity = clamp(k * 3) * gone(t, s.out); b.style.transform = `rotate(${s.rot != null ? s.rot : -4}deg) scale(${1 + 0.55 * Math.pow(1 - k, 2)})`;
        });
      });
      (d.rails || []).forEach(r => {
        const y = r.y || 1306, plate = el(root, 'abs', `left:66px;top:${y - 4}px;width:868px;height:${1384 - y}px;background:${PAPER};opacity:0;z-index:2`);
        const wrap = el(root, 'abs', 'left:0;top:0;z-index:3'), rl = rail(wrap, r.sources, y);
        if (r.size) rl.tx.style.fontSize = r.size + 'px';
        R.push(t => { const g = gone(t, r.out); wrap.style.opacity = g; plate.style.opacity = 0.93 * p(t, r.at, 300) * g; rl.render(t, r.at); });
      });
      // ---- the ask, in the last seconds
      if (d.end) {
        const E = d.end, y = E.y || 1196, box = el(root, 'abs', `left:-40px;top:${y}px;width:1160px;height:${1390 - y}px;background:${PAPER};z-index:4`);
        const rule = line(root, { x: 80, y: y + 2, w: 840, h: 3 }); rule.rule.style.zIndex = 5; rule.dot.style.zIndex = 5;
        const m = svgBox(root, `left:80px;top:${y + 26}px;z-index:5`, 112, 112); m.setAttribute('viewBox', '0 0 100 100'); m.setAttribute('data-logo-late', '');
        sv(m, 'path', { d: 'M50 9 L92 83 L8 83 Z', fill: 'none', stroke: INK, 'stroke-width': 7 }); sv(m, 'circle', { cx: 50, cy: 58, r: 7.5, fill: RED });
        const a = typeBlock(root, { markup: E.cta, left: 216, top: y + 22, size: 70, lh: 1.02, cls: 'lead', fitW: 700, maxSize: 70, at: E.at + 160, voice: V, underline: false, z: 5 });
        const b = typeBlock(root, { markup: E.follow, left: 216, top: y + 104, size: 42, lh: 1.06, cls: 'body', css: 'font-weight:560;color:#45596B', fitW: 700, maxSize: 42, at: E.at + 520, voice: V, underline: false, z: 5 });
        cues.push({ t: E.at, event: 'line-draw' });
        R.push(t => {
          const q = p(t, E.at, 380, 'inOut'), out = E.out ? gone(t, E.out) : 1; box.style.opacity = q * out; rule.set(q); rule.rule.style.opacity = out; m.style.opacity = p(t, E.at + 140, 300) * out;
          a.render(t); b.render(t); a.box.style.opacity = b.box.style.opacity = out;
        });
      }
      return { cues: cues.sort((a, b) => a.t - b.t), render(t) { TRIG.pending = TRIG.film(filmFrame(t)); R.forEach(f => f(t)); } };
    },
  };
})();
