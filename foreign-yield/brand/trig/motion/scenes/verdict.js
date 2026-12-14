/* verdict: two to four rows (thing, verdict), landing one per beat. The row marked
   on:true is struck in ink, like slide 07 of the Thailand post.
   data: { kicker, title: "The way out", rows: [ { k: "Tax resident\nwithin 2 years", v: "Refund", at: "tax resident", on: false } ],
           note: "small print", noteAt, sources: [ {n, text} ], sourceAt } */
(function () {
  const { p, el, line, kicker, rail, typeBlock, lineHTML } = TRIG.u;

  TRIG.scenes.verdict = {
    build(root, d, ctx) {
      const V = d.__voice;
      const rows = d.rows || [];
      const kick = kicker(root, d.kicker || '', 330);
      const tb = typeBlock(root, { markup: d.title || '', left: 80, top: 392, size: d.titleSize || 116, lh: 0.96, fitW: 840, maxSize: 140, at: d.titleAt != null ? d.titleAt : 150, voice: V });
      const titleBottom = 392 + tb.height;

      const noteH = d.note ? 130 : 0;
      const top0 = titleBottom + 44;
      const railY = d.sources ? 1236 : 1300;
      const avail = (d.note ? railY - 30 - noteH : railY - 30) - top0;
      const RH = Math.min(230, Math.floor(avail / Math.max(1, rows.length)));
      const items = rows.map((r, i) => {
        const y = top0 + i * RH;
        const at = TRIG.at(r.at, V, 500 + i * 900, 'verdict row ' + (i + 1));
        const wrap = el(root, 'abs', `left:80px;top:${y}px;width:840px;height:${RH}px`);
        const ln = line(root, { x: 80, y, w: 840, h: r.on ? 0 : 3 });
        const plate = r.on ? el(wrap, 'abs', `left:-24px;top:0;width:888px;height:${RH}px;background:#14304A;transform-origin:left center;transform:scaleX(0)`) : null;
        const k = el(wrap, 'abs', `left:0;top:${RH / 2 - 56}px;width:max-content;max-width:520px;font-size:50px;font-weight:680;letter-spacing:-0.015em;line-height:56px;white-space:nowrap;color:${r.on ? '#EEEBE3' : '#14304A'}`, String(r.k).split('\n').map(lineHTML).join('<br>'));
        k.setAttribute('data-lint', '');
        const kh = String(r.k).split('\n').length * 56;
        k.style.top = (RH / 2 - kh / 2) + 'px';
        const v = el(wrap, 'abs', `right:0;top:${RH / 2 - 40}px;font-size:80px;font-weight:620;letter-spacing:-0.025em;line-height:80px;white-space:nowrap;color:${r.on ? '#F2A083' : '#C8401E'}`, r.v);
        v.setAttribute('data-lint', '');
        return { wrap, ln, plate, k, v, at, on: !!r.on };
      });
      const lastY = top0 + rows.length * RH;
      const endLn = line(root, { x: 80, y: lastY - 2, w: 840, h: 3 });
      const lastAt = items.length ? items[items.length - 1].at : 0;
      let note = null, noteAt = 0;
      if (d.note) {
        noteAt = TRIG.at(d.noteAt, V, lastAt + 500, 'verdict note');
        note = typeBlock(root, { markup: d.note, left: 80, top: lastY + 28, size: 36, lh: 1.16, cls: 'body', css: 'font-weight:450;color:#45596B', wrapW: 840, at: noteAt, voice: V, underline: false, stagger: 30 });
      }
      const src = d.sources ? rail(root, d.sources, railY) : null;
      const srcAt = TRIG.at(d.sourceAt, V, lastAt, 'verdict sources');

      return {
        cues: items.map(it => ({ t: it.at, event: 'verdict-row' + (it.on ? ' (struck)' : '') })),
        render(t) {
          kick.render(t, -100);
          tb.render(t);
          items.forEach(it => {
            it.ln.set(p(t, it.at - 220, 420, 'inOut'));
            if (it.plate) it.plate.style.transform = `scaleX(${p(t, it.at - 60, 480, 'inOut')})`;
            const k1 = p(t, it.at + (it.on ? 160 : 80), 340);
            it.k.style.opacity = k1; it.k.style.transform = `translateY(${(1 - k1) * 22}px)`;
            const k2 = p(t, it.at + (it.on ? 300 : 220), 340);
            it.v.style.opacity = k2; it.v.style.transform = `translateY(${(1 - k2) * 22}px)`;
          });
          endLn.set(p(t, lastAt + 300, 480, 'inOut'));
          if (note) note.render(t);
          if (src) src.render(t, srcAt);
        },
      };
    },
  };
})();
