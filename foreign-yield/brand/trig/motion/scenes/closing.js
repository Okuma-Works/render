/* closing: the Foreign Yield lockup and the follow line.
   Plain mode:  { headline: "Buying abroad,\n*measured.*", follow, followAt, note }
   Return mode: the first frame again (figure, card, small line, map frozen at its t = 0 pose),
                with the small lockup, "EP 02 next" and the follow line on a paper plate.
                { figure, card, small, backdrop, next: "EP 02 next", follow } */
(function () {
  const { p, el, sv, svgBox, draw, rail, line, typeBlock, kicker } = TRIG.u;

  function mark(parent, x, y, s, sw) {
    const m = svgBox(parent, `left:${x}px;top:${y}px`, s, s);
    m.setAttribute('viewBox', '0 0 100 100'); m.setAttribute('data-bleed', ''); m.setAttribute('data-logo', '');
    const tri = sv(m, 'path', { d: 'M50 9 L92 83 L8 83 Z', fill: 'none', stroke: '#14304A', 'stroke-width': sw, 'stroke-linejoin': 'miter' });
    const med = ['M50 83 V9', 'M8 83 L71 46', 'M92 83 L29 46'].map(dd => sv(m, 'path', { d: dd, stroke: '#14304A', 'stroke-width': Math.max(1, sw / 6), fill: 'none', opacity: 0.5 }));
    const dot = sv(m, 'circle', { cx: 50, cy: 58, r: 7.5, fill: '#C8401E' });
    return { tri, med, dot, set(t, at) { draw(tri, p(t, at, 700, 'inOut')); med.forEach((q, i) => draw(q, p(t, at + 440 + i * 90, 480))); dot.setAttribute('r', 7.5 * p(t, at + 860, 240)); } };
  }

  TRIG.scenes.closing = {
    build(root, d, ctx) {
      const V = d.__voice;
      if (d.world) {
        // ---- world mode: the pulled-back chart with every country filled, its legend, a small note, then the lockup and call to action
        const map = TRIG.worldLayer(root, {
          world: d.__world, frame: { x: 80, y: 338, w: 920, h: 500 }, sea: true, neatline: true, readout: false,
          view: d.view, countries: d.countries, voice: V, labelSpan: d.labelSpan, locked: true,
        });
        const lg = TRIG.worldLegend(root, 856, d.legend);
        const note = d.note ? typeBlock(root, { markup: d.note, left: 80, top: 968, size: 34, lh: 1.12, cls: 'body', css: 'font-weight:520;color:#45596B;white-space:nowrap', fitW: 840, maxSize: 34, minSize: 24, warnBelow: 24, present: true, underline: false }) : null;
        const PY = 1030;
        const rule = line(root, { x: 80, y: PY + 2, w: 840, h: 3 });
        const mk = mark(root, 80, PY + 24, 62, 7);
        const word = el(root, 'abs', `z-index:2;left:158px;top:${PY + 28}px;font-stretch:125%;font-weight:680;font-size:28px;line-height:0.95;letter-spacing:0.01em;white-space:nowrap`, 'FOREIGN<br>YIELD');
        word.setAttribute('data-lint', ''); word.setAttribute('data-logo', '');
        const cAt = TRIG.at(d.ctaAt != null ? d.ctaAt : d.followAt, V, 700, 'closing cta');
        const fol = typeBlock(root, { markup: d.cta || d.follow || 'Follow @foreignyield', left: 80, top: PY + 104, size: 74, lh: 1.03, cls: 'lead', fitW: 840, maxSize: 76, at: cAt, voice: V, underline: false, z: 2 });
        const cs = d.ctaSmall ? typeBlock(root, { markup: d.ctaSmall, left: 80, top: PY + 104 + fol.height + 14, size: 36, lh: 1.1, cls: 'body', css: 'font-weight:520;color:#45596B', fitW: 840, maxSize: 38, warnBelow: 24, minSize: 24, at: cAt + 380, voice: V, underline: false, z: 2 }) : null;
        return {
          cues: [{ t: 0, event: 'scene-move to closing (pulled-back world chart)' }],
          render(t) {
            map.render(t); lg.render(t, 150); if (note) note.render(t);
            rule.set(p(t, 100, 520, 'inOut'));
            mk.set(t, 150);
            const kw = p(t, 500, 400); word.style.opacity = kw; word.style.transform = `translateY(${(1 - kw) * 14}px)`;
            fol.render(t); if (cs) cs.render(t);
          },
        };
      }
      if (d.figure) {
        // ---- return to frame one
        const PY = 1010;
        // the map window ends on the rule above the lockup, so no map lines run behind the call to action
        if (d.backdrop && d.backdrop.clipH == null) d.backdrop.clipH = PY + 2 - 300;
        const h = TRIG.heroFrame(root, d, { locked: true, freezeMap: true });
        const rule = line(root, { x: 80, y: PY + 2, w: 840, h: 3 });
        const mk = mark(root, 80, PY + 26, 66, 7);
        const word = el(root, 'abs', `z-index:2;left:162px;top:${PY + 30}px;font-stretch:125%;font-weight:680;font-size:30px;line-height:0.95;letter-spacing:0.01em;white-space:nowrap`, 'FOREIGN<br>YIELD');
        word.setAttribute('data-lint', ''); word.setAttribute('data-logo', '');
        const cAt = TRIG.at(d.ctaAt != null ? d.ctaAt : d.followAt, V, 700, 'closing cta');
        const fol = typeBlock(root, { markup: d.cta || d.follow || 'Follow @foreignyield', left: 80, top: PY + 112, size: 72, lh: 1.03, cls: 'lead', fitW: 840, maxSize: 76, at: cAt, voice: V, underline: false, z: 2 });
        const cs = d.ctaSmall ? typeBlock(root, { markup: d.ctaSmall, left: 80, top: PY + 112 + fol.height + 14, size: 32, lh: 1.1, cls: 'body', css: 'font-weight:500;color:#45596B', fitW: 840, maxSize: 34, warnBelow: 24, minSize: 24, at: cAt + 380, voice: V, underline: false, z: 2 }) : null;
        return {
          cues: [{ t: 0, event: 'scene-move to closing (returns to frame one)' }],
          render(t) {
            h.renders.forEach(r => r(t));
            rule.set(p(t, 100, 520, 'inOut'));
            mk.set(t, 150);
            const kw = p(t, 500, 400); word.style.opacity = kw; word.style.transform = `translateY(${(1 - kw) * 14}px)`;
            fol.render(t); if (cs) cs.render(t);
          },
        };
      }
      // ---- plain mode
      const LY = 380, MS = 200;
      const mk = mark(root, 80, LY, MS, 7);
      const word = el(root, 'abs', `left:${80 + MS + 40}px;top:${LY + 8}px;font-stretch:125%;font-weight:680;font-size:96px;line-height:0.92;letter-spacing:0.01em;white-space:nowrap`, 'FOREIGN<br>YIELD');
      word.setAttribute('data-lint', ''); word.setAttribute('data-logo', '');
      const hb = typeBlock(root, { markup: d.headline || '', left: 80, top: LY + MS + 110, size: 140, lh: 0.96, fitW: 840, maxSize: 150, at: 700, voice: V });
      const hy = LY + MS + 110 + hb.height;
      const rl = line(root, { x: 80, y: hy + 56, w: 840, h: 3 });
      const fol = typeBlock(root, { markup: d.follow || 'Follow @foreignyield', left: 80, top: hy + 96, size: 80, lh: 1, cls: 'lead', fitW: 840, maxSize: 84, at: TRIG.at(d.followAt, V, 1500, 'closing follow'), voice: V, underline: false });
      const note = d.note ? rail(root, [{ text: d.note }], 1236) : null;
      const folAt = TRIG.at(d.followAt, V, 1500, 'closing follow');
      return {
        cues: [{ t: 0, event: 'line-draw-start (lockup)' }],
        render(t) {
          mk.set(t, -150);
          const kw = p(t, 350, 420); word.style.opacity = kw; word.style.transform = `translateY(${(1 - kw) * 18}px)`;
          hb.render(t);
          rl.set(p(t, folAt, 520, 'inOut'));
          fol.render(t);
          if (note) note.render(t, folAt);
        },
      };
    },
  };
})();
