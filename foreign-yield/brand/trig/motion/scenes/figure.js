/* figure: one huge figure that rolls like a mechanical counter, a one-line label,
   a measured ruler, and the numbered source rail, which arrives with the number and stays.
   data: { kicker, value: 49, decimals: 0, prefix: "€", unit: "%", sep: ",", label: "...",
           scale: { min, max, major, labelEvery, unit, mark, ghost: { to, label } },
           sources: [ {n, text} ], at, countMs, stretch, weight }
   `at` (ms or phrase) is when the roll starts; the source rail arrives then. */
(function () {
  const { p, el, sv, svgBox, draw, kicker, rail, line, typeBlock, counter, clamp, ease, lerp } = TRIG.u;

  function fmt(v, dec, sep) {
    let s = Number(v).toFixed(dec || 0);
    if (sep) { const [a, b] = s.split('.'); s = a.replace(/\B(?=(\d{3})+(?!\d))/g, sep) + (b ? '.' + b : ''); }
    return s;
  }

  TRIG.scenes.figure = {
    build(root, d, ctx) {
      const V = d.__voice;
      const sc = Object.assign({ min: 0, max: 100, major: 10 }, d.scale || {});
      const at = TRIG.at(d.at, V, 200, 'figure');
      const COUNT = d.countMs || 1300;
      const text = (d.prefix || '') + fmt(d.value, d.decimals, d.sep != null ? d.sep : ',');

      const kick = kicker(root, d.kicker || '', 330);
      const cnt = counter(root, {
        text, unit: d.unit, left: 80, top: 392, size: 420, fitW: 840, fillW: false, stretch: d.stretch || 125, weight: d.weight || 300,
        rollMs: COUNT, hero: true, unitAt: at + COUNT * 0.5,
      });
      // the ruler gets whatever height is left, so the frame is used top to bottom
      const figBottom = 392 + cnt.size;
      const lab = typeBlock(root, { markup: d.label || '', left: 80, top: figBottom + 26, size: 60, lh: 1.04, cls: 'lead', fitW: 840, maxSize: 64, at: at + 150, voice: V, underline: false });
      const labBottom = figBottom + 26 + lab.height;

      const X0 = 80, X1 = 920, W = X1 - X0;
      const RY = Math.max(labBottom + 150, 1090), BH = 40;
      const rs = svgBox(root, 'left:0;top:0', 1080, 1920);
      const xv = v => X0 + (v - sc.min) / (sc.max - sc.min) * W;
      const base = sv(rs, 'path', { d: `M${X0} ${RY}H${X1}`, stroke: '#14304A', 'stroke-width': 3, fill: 'none' });
      const basePen = TRIG.u.pen(root);
      const ticks = [];
      for (let v = sc.min; v <= sc.max + 1e-9; v += sc.major) {
        const x = xv(v), idx = Math.round((v - sc.min) / sc.major), every = sc.labelEvery || 1;
        const first = v === sc.min, last = v + sc.major > sc.max + 1e-9;
        const tk = sv(rs, 'path', { d: `M${x} ${RY}V${RY + (idx % every === 0 ? 26 : 16)}`, stroke: '#14304A', 'stroke-width': 2.5, fill: 'none' });
        let lb = null;
        if (idx % every === 0 || last) {
          lb = el(root, 'abs mono', `left:${x}px;top:${RY + 38}px;font-size:26px;letter-spacing:0.02em;white-space:nowrap;transform:translateX(${first ? '0' : last ? '-100%' : '-50%'})`, String(v) + (last && sc.unit ? (sc.unit === '%' ? '%' : ' ' + sc.unit) : ''));
          lb.setAttribute('data-lint', '');
        }
        ticks.push({ tk, lb });
      }
      const fillR = sv(rs, 'rect', { x: X0, y: RY - BH - 3, width: 0, height: BH, fill: '#C8401E' });
      let ghostR = null, ghostLab = null;
      if (sc.ghost) {
        const gx0 = xv(d.value), gx1 = xv(sc.ghost.to);
        ghostR = sv(rs, 'rect', { x: gx0 + 1.5, y: RY - BH - 3 + 1.5, width: Math.max(0, gx1 - gx0 - 3), height: BH - 3, fill: 'none', stroke: '#14304A', 'stroke-width': 3, 'stroke-dasharray': '10 8' });
        ghostLab = el(root, 'abs mono', `left:${gx1}px;top:${RY - BH - 3 - 62}px;font-size:26px;letter-spacing:0.04em;transform:translateX(-100%);color:#45596B;white-space:nowrap`, sc.ghost.label);
        ghostLab.setAttribute('data-lint', '');
      }
      let mk = null, mkLab = null;
      if (sc.mark) {
        mk = sv(rs, 'path', { d: 'M0 22 L13 -2 H-13 Z', fill: 'none', stroke: '#C8401E', 'stroke-width': 3.5 });
        const mx = xv(d.value), rightEdge = mx > 700;
        mkLab = el(root, 'abs mono', `left:${mx}px;top:${RY - BH - 3 - 66}px;font-size:28px;font-weight:600;color:#C8401E;white-space:nowrap;transform:translateX(${rightEdge ? '-100%' : '-50%'})`, sc.mark);
        mkLab.setAttribute('data-lint', '');
      }
      const src = rail(root, d.sources || [], Math.max(RY + 108, 1236));

      return {
        cues: [{ t: at, event: 'counter-roll-start ' + text }, { t: at + cnt.lockEnd, event: 'counter-landing ' + text }, { t: 0, event: 'line-draw-start (ruler)' }],
        render(t) {
          kick.render(t, -100);
          const kb = p(t, -200, 620, 'inOut');
          draw(base, kb);
          basePen.style.left = (X0 + W * kb) + 'px'; basePen.style.top = RY + 'px'; basePen.style.opacity = kb > 0 && kb < 1 ? 1 : 0;
          ticks.forEach((k, i) => {
            const kk = p(t, 0 + i * 34, 240);
            draw(k.tk, kk); if (k.lb) k.lb.style.opacity = kk;
          });
          cnt.render(t, at);
          const E = ease.out(clamp((t - at) / COUNT));
          fillR.setAttribute('width', Math.max(0, xv(sc.min + (d.value - sc.min) * E) - X0));
          if (ghostR) {
            ghostR.style.opacity = p(t, at + COUNT * 0.8, 400); ghostLab.style.opacity = p(t, at + COUNT * 0.9, 300);
            ghostR.setAttribute('stroke-dashoffset', -(Math.max(0, t) * 0.022).toFixed(2));      // marching dashes: the part that is not there
          }
          if (mk) {
            const mx = xv(d.value), k2 = p(t, at + COUNT * 0.85, 240);
            mk.setAttribute('transform', `translate(${mx} ${RY - BH - 3 - 24})`);
            mk.style.opacity = k2; mkLab.style.opacity = k2;
          }
          lab.render(t);
          src.render(t, at);
        },
      };
    },
  };
})();
