/* sum: a worked line that writes itself out like an adding-machine tape. Each term
   lands on its spoken word (numbers roll), a rule is measured out, and the result
   rolls in large.
   data: { kicker, terms: [ { label: "Purchase price", text: "€600,000", at } ,
                            { label: "Flat rate", text: "× 7.5%", at } ],
           result: { label: "Transfer tax", text: "= €45,000", at, ms }, sources, sourceAt } */
(function () {
  const { p, el, kicker, rail, line, counter } = TRIG.u;

  TRIG.scenes.sum = {
    build(root, d, ctx) {
      const V = d.__voice;
      const kick = kicker(root, d.kicker || '', 330);
      const terms = d.terms || [];
      const R = d.result;
      let y = 392;
      const rows = terms.map((tm, i) => {
        const at = TRIG.at(tm.at, V, 300 + i * 500, 'sum term ' + (i + 1));
        const lab = el(root, 'abs mono', `left:80px;top:${y}px;font-size:28px;color:#45596B;white-space:nowrap`, tm.label || '');
        lab.setAttribute('data-lint', '');
        const c = counter(root, { text: tm.text, left: 80, top: y + 34, size: 160, fitW: 840, stretch: 100, weight: 440, color: '#14304A', rollMs: 700, staticsPresent: false, ls: -0.025 });
        const out = { at, lab, c };
        y += 34 + c.size + 26;
        return out;
      });
      const rl = line(root, { x: 80, y: y + 4, w: 840, h: 6 });
      y += 40;
      const rAt = TRIG.at(R.at, V, 2000, 'sum result'), rMs = R.ms || 1100;
      const rlab = el(root, 'abs mono', `left:80px;top:${y}px;font-size:28px;color:#C8401E;font-weight:600;white-space:nowrap`, R.label || '');
      rlab.setAttribute('data-lint', '');
      const rc = counter(root, { text: R.text, left: 80, top: y + 34, size: 280, fitW: 840, fillW: true, stretch: 100, weight: 440, color: '#C8401E', rollMs: rMs, ls: -0.025, hero: true });
      const src = d.sources ? rail(root, d.sources, 1244) : null;
      const srcAt = TRIG.at(d.sourceAt, V, rows.length ? rows[0].at : 0, 'sum sources');
      const ruleAt = Math.max(rAt - 450, rows.length ? rows[rows.length - 1].at + 350 : 0);
      return {
        cues: rows.map((r, i) => ({ t: r.at, event: 'sum-term ' + (i + 1) })).concat([{ t: ruleAt, event: 'line-draw-start (sum rule)' }, { t: rAt, event: 'counter-roll-start result' }, { t: rAt + rc.lockEnd, event: 'counter-landing ' + R.text }]),
        render(t) {
          kick.render(t, -100);
          rows.forEach(r => {
            const k = p(t, r.at - 60, 360);
            r.lab.style.opacity = k;
            r.c.render(t, r.at, r.at);
          });
          rl.set(p(t, ruleAt, 440, 'inOut'));
          rlab.style.opacity = p(t, ruleAt + 150, 320);
          rc.render(t, rAt, rAt);
          if (src) src.render(t, srcAt);
        },
      };
    },
  };
})();
