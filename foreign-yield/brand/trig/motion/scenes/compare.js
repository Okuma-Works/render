/* compare: a measured chart on a ruled axis. A staircase of steps rises one by one
   (a sliding scale), then a flat red level line is swept across at a given value.
   data: { kicker, title: "Until May:\n*a sliding scale*",
           steps: [ { v: 1, label: "1%" }, { v: 2, label: "2%" } ... ], stepsAt (ms|phrase), stepMs (default 300),
           level: { value: 7.5, text: "7.5%", note: "flat", at, ms },
           axis: { max: 9, major: 1, every: 2, unit: "%" }, axisNote: "purchase price rises →",
           sources: [ {n, text} ], sourceAt } */
(function () {
  const { p, el, sv, svgBox, draw, kicker, rail, line, typeBlock, counter, clamp, ease, lerp } = TRIG.u;

  TRIG.scenes.compare = {
    build(root, d, ctx) {
      const V = d.__voice;
      const steps = d.steps || [];
      const ax = Object.assign({ max: 9, major: 1, every: 2, unit: '%' }, d.axis || {});
      const kick = kicker(root, d.kicker || '', 330);
      const tb = typeBlock(root, { markup: d.title || '', left: 80, top: 388, size: 104, lh: 0.96, fitW: 840, maxSize: 118, at: d.titleAt != null ? d.titleAt : 100, voice: V, ulAt: TRIG.at(d.titleAt, V, 100) + 900 });
      const tBottom = 388 + tb.height;

      const railY = 1244;
      const BASE = 1184;                                  // baseline of the chart
      const TOP = Math.max(tBottom + 120, 700);
      const PPU = (BASE - TOP) / ax.max;
      const RX = 150, X1 = 920;                           // ruler x, right end
      const n = steps.length, gap = 10, colW = (X1 - (RX + 20) - gap * (n - 1)) / n;
      const yv = v => BASE - v * PPU;
      // vertical ruler with ticks, labelled every `every` units
      const sv0 = svgBox(root, 'left:0;top:0', 1080, 1920);
      const vr = line(root, { x: RX - 1.5, y: TOP - 10, w: BASE - TOP + 10, h: 3, vertical: true });
      const ticks = [];
      for (let v = 0; v <= ax.max + 1e-9; v += ax.major) {
        const tk = sv(sv0, 'path', { d: `M${RX - (v % ax.every === 0 ? 22 : 12)} ${yv(v)}H${RX}`, stroke: '#14304A', 'stroke-width': 2.5, fill: 'none' });
        let lb = null;
        if (v % ax.every === 0) {
          lb = el(root, 'abs mono', `left:${RX - 32}px;top:${yv(v) - 13}px;font-size:26px;letter-spacing:0.02em;transform:translateX(-100%);white-space:nowrap`, v + (v === ax.max - (ax.max % ax.every) && ax.unit ? ax.unit : ''));
          lb.setAttribute('data-lint', '');
        }
        ticks.push({ tk, lb, v });
      }
      const baseLn = line(root, { x: RX, y: BASE - 1.5, w: X1 - RX, h: 3 });
      // the steps
      const sAt0 = TRIG.at(d.stepsAt, V, 400, 'compare steps');
      const stepMs = d.stepMs || 300;
      const cols = steps.map((s, i) => {
        const x = RX + 20 + i * (colW + gap), h = s.v * PPU;
        const col = el(root, 'abs', `left:${x}px;top:${BASE - h}px;width:${colW}px;height:${h}px;background:#14304A;transform-origin:center bottom;transform:scaleY(0)`);
        const lab = el(root, 'abs', `left:${x}px;top:${BASE - h}px;width:${colW}px;height:${Math.min(h, 80)}px;overflow:hidden;color:#EEEBE3;font-weight:680;font-size:44px;letter-spacing:-0.02em;display:flex;align-items:center;justify-content:center`, '');
        const li = el(lab, '', 'line-height:1;will-change:transform', s.label);
        lab.setAttribute('data-lint', '');
        li.style.color = '#EEEBE3';
        return { col, lab, li, at: sAt0 + i * stepMs, h };
      });
      // the flat level, swept across by a red pen
      const lv = d.level || null;
      let lvl = null;
      if (lv) {
        const ly = yv(lv.value), lat = TRIG.at(lv.at, V, 2400, 'compare level'), lms = lv.ms || 900;
        const ln = line(root, { x: RX, y: ly - 3, w: X1 - RX, h: 6, color: '#C8401E', red: true });
        const cnt = counter(root, { text: lv.text, left: RX + 28, top: ly - 28 - 120, size: 120, stretch: 100, weight: 520, color: '#C8401E', rollMs: lms, ls: -0.02, staticsPresent: false });
        const note = el(root, 'abs mono', `left:${RX + 28}px;top:${ly + 16}px;font-size:30px;font-weight:600;color:#C8401E;white-space:nowrap`, lv.note || '');
        note.setAttribute('data-lint', '');
        lvl = { ln, cnt, note, at: lat, ms: lms, ly };
      }
      const axNote = d.axisNote ? el(root, 'abs mono', `left:${RX + 20}px;top:${BASE + 16}px;font-size:26px;letter-spacing:0.06em;color:#45596B;white-space:nowrap`, d.axisNote) : null;
      if (axNote) axNote.setAttribute('data-lint', '');
      const src = d.sources ? rail(root, d.sources, railY) : null;
      const srcAt = TRIG.at(d.sourceAt, V, sAt0, 'compare sources');

      return {
        cues: cols.map((c, i) => ({ t: c.at, event: 'step-rise ' + (i + 1) })).concat(lvl ? [{ t: lvl.at, event: 'line-draw-start (level line)' }, { t: lvl.at + lvl.ms, event: 'counter-landing ' + lv.text }] : []),
        render(t) {
          kick.render(t, -100);
          tb.render(t);
          vr.set(p(t, -150, 520, 'inOut'));
          ticks.forEach((k, i) => { const kk = p(t, -50 + i * 28, 220); draw(k.tk, kk); if (k.lb) k.lb.style.opacity = kk; });
          baseLn.set(p(t, 0, 560, 'inOut'));
          cols.forEach(c => {
            const k = p(t, c.at, 360);
            c.col.style.transform = `scaleY(${k})`;
            const kl = p(t, c.at + 160, 300);
            c.li.style.transform = k >= 1 ? `translateY(${(1 - kl) * 70}px)` : 'translateY(70px)';
          });
          if (lvl) {
            const k = p(t, lvl.at, lvl.ms, 'inOut');
            lvl.ln.set(k);
            lvl.cnt.render(t, lvl.at, lvl.at + 100);
            lvl.note.style.opacity = p(t, lvl.at + lvl.ms * 0.6, 300);
          }
          if (src) src.render(t, srcAt);
        },
      };
    },
  };
})();
