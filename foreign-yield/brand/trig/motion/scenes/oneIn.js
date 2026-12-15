/* oneIn: "one in N". Seven ruled houses fill the frame (two rows) and are plotted one by one, lights on (warm windows); the seventh
   goes dark and fills solid ink with a real beat; the camera pulls back to a whole ruled town at the same ratio, the others fade so the
   dark ones lead, a counter rolls; then the dark houses that are for rent, sale or holiday use get a red roof and the split is counted.
   A model town: every 7th house is dark, drawn at the ratio, not a map of real houses. The reel loops.
   data: { texts: [{ text, at, out }], n: 7, cols: 21, rows: 14,
           figure: { text, unit, at }, figure2: { text, at, unit }, tagged: { share: [24, 42], at, label, other },
           note, noteAt, t: { pull:[a,b], dark:[a,b], ret } } */
(function () {
  const { p, clamp, lerp, ease, el, sv, svgBox, draw, counter } = TRIG.u;
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3', LAND = '#F8F6F0', MUTED = '#45596B', LIT = '#F2A083';
  const seg = (t, a, b, e) => ease[e || 'inOut'](clamp((t - a) / (b - a)));
  const WIN = { x: 80, y: 640, w: 840, h: 720 };
  const PX = 120, PY = 150;

  TRIG.scenes.oneIn = {
    build(root, d, ctx) {
      const D = d.__dur, N = d.n || 7, cols = d.cols || 21, rows = d.rows || 14;
      const tl = Object.assign({ pre: 700, pull: [3300, 5700], dark: [1900, 2700], ret: 14400 }, d.t || {});
      const R0 = tl.ret, need = R0 + 2100 + tl.pre;
      if (Math.abs(need - D) > 150) TRIG.warn(`oneIn: the timeline needs ${need} ms but the scene lasts ${D} ms`);
      const cues = [];
      const cue = (t, type, text) => cues.push({ t, type, event: type + (text ? ': ' + text : '') });
      const st = TRIG.reach.stages(root, d.texts, { top: 312, size: 96, maxSize: 102 });

      const win = el(root, 'abs', `left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WIN.h}px;overflow:hidden;background:${LAND}`);
      const S = svgBox(win, 'left:0;top:0;overflow:hidden', WIN.w, WIN.h);
      const plane = sv(S, 'g', {});
      const mid = Math.floor(rows / 2), a0 = Math.floor(cols / 2) - 2;                 // the first picture: 4 houses over 3
      const cluster = [[a0, mid - 1], [a0 + 1, mid - 1], [a0 + 2, mid - 1], [a0 + 3, mid - 1], [a0, mid], [a0 + 1, mid], [a0 + 2, mid]];
      const [dc, dr] = cluster[N - 1];                                                 // the seventh house is the dark one
      const isCluster = (c, r) => cluster.some(q => q[0] === c && q[1] === r);
      const darkAt = (c, r) => ((((c - dc) - 3 * (r - dr)) % N) + N) % N === 0;
      const cx = c => c * PX + PX / 2, cy = r => r * PY + PY / 2;
      const house = (c, r) => {
        const x = c * PX + 14, y = r * PY + 30, w = 92, h = 70;
        return {
          o: `M${x} ${y + h}V${y + 22}H${x + w}V${y + h}ZM${x - 8} ${y + 26}L${x + w / 2} ${y - 18}L${x + w + 8} ${y + 26}`,
          solid: `M${x} ${y + h}V${y + 22}L${x - 8} ${y + 26}L${x + w / 2} ${y - 18}L${x + w + 8} ${y + 26}L${x + w} ${y + 22}V${y + h}Z`,
          door: `M${x + w / 2 - 9} ${y + h}V${y + h - 30}H${x + w / 2 + 9}V${y + h}Z`,
          w1: [x + 14, y + 34, 22, 22], w2: [x + w - 36, y + 34, 22, 22],
          roof: `M${x - 8} ${y + 26}L${x + w / 2} ${y - 18}L${x + w + 8} ${y + 26}Z`,
        };
      };
      const wr = w => `M${w[0]} ${w[1]}h${w[2]}v${w[3]}h${-w[2]}Z`;
      // the seven
      const row = cluster.map(([c, r], j) => {
        const h = house(c, r), g = sv(plane, 'g', {});
        const outline = sv(g, 'path', { d: h.o, fill: LAND, stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' });
        const fillB = sv(g, 'path', { d: h.solid, fill: INK, opacity: 0 });
        const door = sv(g, 'path', { d: h.door, fill: INK });
        const w1 = sv(g, 'rect', { x: h.w1[0], y: h.w1[1], width: h.w1[2], height: h.w1[3], fill: LIT, stroke: INK, 'stroke-width': 3 });
        const w2 = sv(g, 'rect', { x: h.w2[0], y: h.w2[1], width: h.w2[2], height: h.w2[3], fill: LIT, stroke: INK, 'stroke-width': 3 });
        cue(-600 + j * 150 + 250, 'line-draw', 'house ' + (j + 1));
        return { g, fillB, outline, door, w1, w2, dark: j === N - 1 };
      });
      // the town
      const BANDS = 7, ctr = [cx(a0 + 1.5), cy(mid - 0.5)];
      const band = (c, r) => Math.min(BANDS - 1, Math.floor(Math.hypot(cx(c) - ctr[0], (cy(r) - ctr[1]) * 1.2) / 230));
      const bandsG = [];
      for (let b = 0; b < BANDS; b++) { const g = sv(plane, 'g', { opacity: 0 }); bandsG.push({ g, lit: sv(g, 'g', {}), dk: sv(g, 'g', {}), o: '', doors: '', wl: '', solid: '' }); }
      const darkList = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (isCluster(c, r)) continue;
        const h = house(c, r), B = bandsG[band(c, r)];
        if (darkAt(c, r)) { B.solid += h.solid; darkList.push({ c, r, roof: h.roof }); }
        else { B.o += h.o; B.doors += h.door; B.wl += wr(h.w1) + wr(h.w2); }
      }
      bandsG.forEach(B => {
        sv(B.lit, 'path', { d: B.o, fill: LAND, stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round' });
        sv(B.lit, 'path', { d: B.doors, fill: INK });
        sv(B.lit, 'path', { d: B.wl, fill: LIT, stroke: INK, 'stroke-width': 2.4 });
        sv(B.dk, 'path', { d: B.solid, fill: INK });
      });
      // the red roofs: the share that is for rent, sale or holiday use
      const share = (d.tagged && d.tagged.share) || [24, 42];
      darkList.sort((a, b) => ((a.c * 7 + a.r * 13) % 11) - ((b.c * 7 + b.r * 13) % 11));
      const nTag = Math.min(darkList.length, Math.round(darkList.length * share[0] / share[1]));
      const tagG = sv(plane, 'g', {});
      const tagPaths = darkList.map((q, i) => ({ el: sv(tagG, 'path', { d: q.roof, fill: RED, opacity: 0 }), on: i < nTag }));
      const tagAt = d.tagged ? d.tagged.at : 8600;
      cue(tagAt + 200, 'slice', 'roofs turn red');
      cue(tl.dark[0], 'tick', 'a light goes out'); cue(tl.dark[0] + 300, 'tick', 'again'); cue(tl.dark[1] - 100, 'flip', 'the seventh house goes dark');
      cue(tl.pull[0] + 100, 'camera-move', 'pull back to the town');
      const neat = svgBox(root, 'left:0;top:0;z-index:3', 1080, 1920);
      sv(neat, 'path', { d: `M${WIN.x} ${WIN.y}H${WIN.x + WIN.w}V${WIN.y + WIN.h}H${WIN.x}Z`, fill: 'none', stroke: INK, 'stroke-width': 3.5 });
      const note = d.note ? el(root, 'mono', `position:absolute;left:${WIN.x}px;top:${WIN.y + WIN.h + 8}px;font-size:26px;letter-spacing:0.04em;color:${MUTED};white-space:nowrap;opacity:0`, d.note) : null;
      if (note) note.setAttribute('data-lint', '');
      const mkC = f => f ? counter(root, { text: f.text, left: 80, top: 1396, size: f.size || 150, fitW: 600, color: RED, unit: f.unit, unitScale: f.unitScale || 0.3, unitColor: INK, stretch: 100, weight: 420, locks: [0, 500, 650, 800, 950].slice(0, f.text.replace(/\D/g, '').length), staticsPresent: true, ls: -0.03, z: 2 }) : null;
      const c1 = mkC(d.figure), c2 = mkC(d.figure2);
      [c1, c2].forEach(c => c && (c.box.style.opacity = 0));
      if (c1) { cue(d.figure.at + 100, 'counter-roll', d.figure.text); cue(d.figure.at + 100 + c1.lockEnd, 'counter-landing', d.figure.text); }
      if (c2) { cue(d.figure2.at + 100, 'counter-roll', d.figure2.text); cue(d.figure2.at + 100 + c2.lockEnd, 'counter-landing', d.figure2.text); }
      // the split, said in colour
      const lg = d.tagged && d.tagged.label ? el(root, '', 'position:absolute;left:476px;top:1450px;width:444px;opacity:0') : null;
      if (lg) {
        const sq = (c, y) => el(lg, '', `position:absolute;left:0;top:${y + 4}px;width:28px;height:28px;background:${c}`);
        sq(RED, 0); sq(INK, 64);
        const t1 = el(lg, 'mono', `position:absolute;left:44px;top:0;font-size:26px;font-weight:650;letter-spacing:0.03em;line-height:1.2;color:${INK};width:400px`, d.tagged.label);
        const t2 = el(lg, 'mono', `position:absolute;left:44px;top:64px;font-size:26px;font-weight:650;letter-spacing:0.03em;line-height:1.2;color:${INK};width:400px`, d.tagged.other);
        t1.setAttribute('data-lint', ''); t2.setAttribute('data-lint', '');
      }
      cue(R0 + 100, 'camera-move', 'back to the first houses');

      return {
        cues,
        render(t0) {
          const u = t0 >= D - tl.pre ? t0 - D : t0;
          st.render(u);
          const kp = seg(u, tl.pull[0], tl.pull[1], 'inOut') * (1 - seg(u, R0, R0 + 1800, 'inOut'));
          const zTown = Math.min(WIN.w / (cols * PX), WIN.h / (rows * PY)) * 0.97, z0 = 1.72, z = lerp(z0, zTown, kp);
          const breath = 1 + 0.015 * (0.5 - 0.5 * Math.cos(2 * Math.PI * clamp((u + tl.pre) / D)));
          const camx = lerp(cx(a0 + 1.5), cols * PX / 2, kp), camy = lerp(cy(mid - 0.5), rows * PY / 2, kp);
          plane.setAttribute('transform', `translate(${WIN.w / 2} ${WIN.h / 2}) scale(${z * breath}) translate(${-camx} ${-camy})`);
          const unplot = seg(u, R0 + 1500, R0 + 2100, 'in');
          row.forEach((h, j) => {
            const a = -600 + j * 150, k = seg(u, a, a + 900, 'out') * (1 - unplot);
            draw(h.outline, k); h.door.setAttribute('opacity', seg(u, a + 500, a + 700) * (1 - unplot));
            let wo = seg(u, a + 650, a + 850) * (1 - unplot), fill = 0;
            if (h.dark) {
              const kd = seg(u, tl.dark[0], tl.dark[1], 'linear'), back = seg(u, R0 + 400, R0 + 900);
              if (kd > 0) wo *= kd < 0.4 ? (Math.sin(kd * 60) > 0 ? 1 : 0.1) : 0;                  // the lights flicker, then go
              if (back > 0) wo = seg(u, R0 + 650, R0 + 900) * (1 - unplot);
              fill = seg(u, tl.dark[0] + 450, tl.dark[1], 'in') * (1 - back) * (1 - unplot);
            }
            h.w1.setAttribute('opacity', clamp(wo)); h.w2.setAttribute('opacity', clamp(wo));
            h.fillB.setAttribute('opacity', fill); h.door.setAttribute('fill', fill > 0.5 ? LAND : INK);
          });
          const litK = 1 - 0.62 * seg(u, tl.pull[0] + 600, tl.pull[1]) * (1 - seg(u, R0, R0 + 900));
          bandsG.forEach((B, b) => { B.g.setAttribute('opacity', seg(u, tl.pull[0] + 150 + b * 280, tl.pull[0] + 600 + b * 280, 'out') * (1 - seg(u, R0 + 300 + (BANDS - b) * 120, R0 + 700 + (BANDS - b) * 120, 'in'))); B.lit.setAttribute('opacity', litK); });
          row.forEach(h => { if (!h.dark) h.g.setAttribute('opacity', litK); });
          tagPaths.forEach((q, i) => { q.el.setAttribute('opacity', q.on ? seg(u, tagAt + (i % nTag) * 40, tagAt + 400 + (i % nTag) * 40, 'out') * (1 - seg(u, R0, R0 + 400, 'in')) : 0); });
          if (note) note.style.opacity = d.noteAt != null ? seg(u, d.noteAt, d.noteAt + 400, 'out') * (1 - seg(u, R0 - 200, R0, 'in')) : 0;
          if (c1) {
            const v = seg(u, d.figure.at, d.figure.at + 250, 'out') * (1 - seg(u, d.figure2 ? d.figure2.at - 150 : R0 - 500, d.figure2 ? d.figure2.at + 150 : R0 - 100, 'in'));
            c1.box.style.opacity = v; c1.box.style.transform = `translateY(${(1 - v) * 40}px)`; c1.render(u, d.figure.at + 100);
          }
          if (c2) {
            const v = seg(u, d.figure2.at, d.figure2.at + 250, 'out') * (1 - seg(u, R0 - 500, R0 - 100, 'in'));
            c2.box.style.opacity = v; c2.box.style.transform = `translateY(${(1 - v) * 40}px)`; c2.render(u, d.figure2.at + 100);
          }
          if (lg) { const v = seg(u, d.tagged.at + 900, d.tagged.at + 1300, 'out') * (1 - seg(u, R0 - 500, R0 - 100, 'in')); lg.style.opacity = v; lg.style.transform = `translateY(${(1 - v) * 20}px)`; }
        },
      };
    },
  };
})();
