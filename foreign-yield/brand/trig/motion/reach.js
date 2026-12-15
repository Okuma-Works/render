/* reach: small helpers shared by the voiceless reach scenes (choice, rules, oneIn, guess, zonemap).
   TRIG.reach.seg(t, a, b, ease)      0..1 progress of a window
   TRIG.reach.stages(root, texts, o)  the headline slot: [{text, at, out}], words rise in and out through a mask;
                                      the first stage with no `at` is on screen at t = 0 (frame one's hero)
   TRIG.reach.outline(W, spec, w, h)  an equal-area outline of { iso | isos, box?, drop? } fitted in a w x h box:
                                      { d (path), box:[x0,y0,x1,y1] of the drawn shape, km:[w,h], ringPaths }
   The reel loops: scenes treat the last `pre` ms as the lead-in of frame one (see overlay.js). */
(function () {
  const { clamp, ease, typeBlock, el } = TRIG.u;
  const seg = (t, a, b, e) => ease[e || 'inOut'](clamp((t - a) / (b - a)));

  function stages(root, texts, o) {
    o = o || {};
    const CT = 318, clip = el(root, 'abs', `left:0;top:${CT}px;width:1080px;height:${o.clipH || 420}px;overflow:hidden`);   // lines leave upward behind this edge, never through the head line
    const list = (texts || []).map((s, i) => {
      const tb = typeBlock(clip, {
        markup: s.text, left: o.left != null ? o.left : 80, top: (o.top != null ? o.top : 318) - CT, size: o.size || 108, lh: 0.97, fitW: o.fitW || 840,
        maxSize: o.maxSize || 118, minSize: 52, present: s.at == null,
        at: s.at != null ? s.text.split('\n').map((_, li) => s.at + li * 200) : undefined, underline: true, ulAt: s.at != null ? s.at + 560 : 600,
      });
      if (i === 0 && !o.noHero) tb.box.setAttribute('data-hero', '');
      return { tb, out: s.out };
    });
    return {
      list,
      render(t) {
        list.forEach(s => {
          s.tb.render(t);
          if (s.out != null && t >= s.out) {
            let all = 1;
            s.tb.words.forEach(w => {
              const q = ease.in(clamp((t - s.out - w.line * 70 - w.idx * 20) / 260));
              if (q > 0) { w.m.style.overflow = 'hidden'; w.mi.style.transform = `translateY(${(-q * 1.4).toFixed(3)}em)`; }
              all = Math.min(all, q);
            });
            s.tb.uls.forEach(u => { u.u.style.opacity = 1 - clamp((t - s.out) / 200); u.dot.style.opacity = 0; });
            s.tb.box.style.visibility = all >= 1 ? 'hidden' : 'visible';
          } else s.tb.box.style.visibility = 'visible';
        });
      },
    };
  }

  // an equal-area outline fitted in a box (the shape's own projection), far islands dropped by `box` or by `drop` (km from the main ring)
  function outline(W, spec, w, h, pad) {
    const A = AEA.pick(W, spec);
    if (!A.rings.length) throw new Error('outline: no rings for ' + JSON.stringify(spec));
    let rings = A.rings;
    if (spec.main) {                                             // keep the rings within `main` km of the biggest ring's centre
      const area = r => Math.abs(r.reduce((s, p, i) => s + (i ? r[i - 1][0] * p[1] - p[0] * r[i - 1][1] : 0), 0));
      const big = rings.reduce((a, r) => (area(r) > area(a) ? r : a), rings[0]), bc = AEA.ringCentre(big);
      rings = rings.filter(r => AEA.gc(AEA.ringCentre(r), bc) < spec.main);
    }
    const c = AEA.mid(AEA.bbox(rings)), pa = AEA.aea(c[0], c[1]);
    const km = rings.map(r => r.map(([x, y]) => pa(x, y))), b = AEA.bbox(km);
    pad = pad != null ? pad : 8;
    const k = Math.min((w - 2 * pad) / (b[2] - b[0]), (h - 2 * pad) / (b[3] - b[1]));
    const ox = (w - (b[2] - b[0]) * k) / 2 - b[0] * k, oy = (h - (b[3] - b[1]) * k) / 2 - b[1] * k;
    const ringPaths = km.map(r => 'M' + r.map(([x, y]) => (x * k + ox).toFixed(1) + ' ' + (y * k + oy).toFixed(1)).join('L') + 'Z');
    return { d: ringPaths.join(''), ringPaths, k, box: [b[0] * k + ox, b[1] * k + oy, b[2] * k + ox, b[3] * k + oy], km: [(b[2] - b[0]), (b[3] - b[1])], proj: pa, ox, oy, rings };
  }

  TRIG.reach = { seg, stages, outline };
})();
