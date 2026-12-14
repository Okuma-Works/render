/* statement: a plain sentence for a claim that has no number. Words rise from behind
   a baseline mask on the voice; the red phrase gets a ruled pen underline; a datum rule
   is measured out beneath, with a survey triangle riding its pen.
   data: { kicker, lines: [ { text: "Land needs", at: 200 } ], text: "alternative: one markup string, voice-synced",
           small: "since 7 Oct 2023", smallAt, sources: [ {n, text} ], sourceAt, top } */
(function () {
  const { p, el, sv, svgBox, kicker, rail, line, typeBlock, clamp } = TRIG.u;

  TRIG.scenes.statement = {
    build(root, d, ctx) {
      const V = d.__voice;
      const lines = d.lines || [];
      const markup = d.text != null ? d.text : lines.map(l => l.text).join('\n');
      const ats = d.text != null ? undefined : lines.map(l => l.at);
      const kick = kicker(root, d.kicker || '', 330);
      const railY = d.sources ? 1236 : 1300;
      // first pass sizes the block, then we centre block + rule + small line in the free height
      const tb = typeBlock(root, { markup, left: 80, top: 400, size: 150, lh: 0.95, fitW: 840, minSize: 90, maxSize: 190, at: ats, voice: V });
      const smallH = d.small ? 120 : 0;
      const free = railY - 40 - 392;
      const used = tb.height + 56 + smallH;
      const top = Math.round(392 + Math.max(0, (free - used) / 2));
      tb.box.style.top = top + 'px';
      const ly = top + tb.height + 30;
      const rl = line(root, { x: 80, y: ly, w: 840, h: 3 });
      const tri = svgBox(root, `left:80px;top:${ly - 30}px`, 30, 28);
      sv(tri, 'path', { d: 'M15 3 L27 25 H3 Z', fill: '#EEEBE3', stroke: '#C8401E', 'stroke-width': 3 });
      tri.setAttribute('data-bleed', '');
      const ruleAt = Math.max(tb.lastAt + 200, 300);
      let sm = null;
      if (d.small) {
        sm = typeBlock(root, { markup: d.small, left: 80, top: ly + 34, size: 46, lh: 1.1, cls: 'body', css: 'font-weight:500;color:#45596B;white-space:normal', fitW: 840, maxSize: 48, at: TRIG.at(d.smallAt, V, ruleAt + 250, 'statement small'), voice: V, underline: false });
      }
      const src = d.sources ? rail(root, d.sources, railY) : null;
      const srcAt = TRIG.at(d.sourceAt, V, ruleAt, 'statement sources');
      tb.box.setAttribute('data-hero', '');

      return {
        cues: [{ t: ruleAt, event: 'line-draw-start (datum rule)' }],
        render(t) {
          kick.render(t, -100);
          tb.render(t);
          const k = p(t, ruleAt, 640, 'inOut');
          rl.set(k);
          tri.style.transform = `translateX(${k * 810}px)`;
          tri.style.opacity = k > 0 ? 1 : 0;
          if (sm) sm.render(t);
          if (src) src.render(t, srcAt);
        },
      };
    },
  };
})();
