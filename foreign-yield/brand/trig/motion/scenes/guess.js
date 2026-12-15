/* guess: name the country. Its outline is drawn by a pen in three stages (unlabelled, far islands dropped), three clues land one by
   one, hardest first, each with a small drawing, beside a shrinking ruled timer; then the name stamps in with the one rule a buyer
   most needs. The reel loops (the last `pre` ms lead into frame one).
   data: { texts: [{ text, at, out }], iso, box?, main?, clues: [{ text, draw: "plot"|"condo"|"lease"|"house"|"stamp" }],
           answer, line, source, t: { clue: [a,b,c], timer: [a,b], answer, ret } }
   Cues: line-draw, tick, stamp, slice. */
(function () {
  const { p, clamp, lerp, ease, el, sv, svgBox, draw } = TRIG.u;
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3', CARD = '#F8F6F0', MUTED = '#45596B';
  const seg = (t, a, b, e) => ease[e || 'inOut'](clamp((t - a) / (b - a)));
  const OW = { x: 80, y: 590, w: 380, h: 800 }, CX = 490, CW = 430, CHIP = 120;

  // small drawings, 120 x 120, each returns render(k) with k 0..1
  const ICON = {
    plot(s) {                                   // a plot of land with a red bar across it: no title without a treaty
      const sq = sv(s, 'path', { d: 'M14 28H106V104H14Z', fill: 'none', stroke: INK, 'stroke-width': 5, 'stroke-linejoin': 'round' });
      const gr = sv(s, 'path', { d: 'M45 28V104M76 28V104M14 54H106M14 79H106', stroke: INK, 'stroke-width': 2.5, 'stroke-opacity': 0.5, fill: 'none' });
      const cut = sv(s, 'path', { d: 'M6 112L114 20', stroke: RED, 'stroke-width': 9, fill: 'none', 'stroke-linecap': 'round' });
      return k => { draw(sq, clamp(k * 2)); gr.setAttribute('opacity', clamp(k * 2 - 0.6)); draw(cut, clamp((k - 0.55) * 2.5)); };
    },
    condo(s) {                                  // a block of flats filled to 49%
      const b = sv(s, 'rect', { x: 28, y: 8, width: 64, height: 104, fill: 'none', stroke: INK, 'stroke-width': 5 });
      const fl = sv(s, 'rect', { x: 28, y: 112, width: 64, height: 0, fill: INK, 'fill-opacity': 0.85 });
      let rows = ''; for (let i = 1; i < 10; i++) rows += `M28 ${8 + i * 10.4}H92`;
      sv(s, 'path', { d: rows, stroke: PAPER, 'stroke-width': 1.6, 'stroke-opacity': 0.7, fill: 'none' });
      const ln = sv(s, 'path', { d: 'M14 61H106', stroke: RED, 'stroke-width': 6, fill: 'none' });
      return k => { const h = 104 * 0.49 * clamp(k * 1.4); fl.setAttribute('height', h); fl.setAttribute('y', 112 - h); draw(ln, clamp((k - 0.5) * 2.2)); };
    },
    lease(s) {                                  // a long lease bar cut short by a red slice
      const bar = sv(s, 'rect', { x: 6, y: 50, width: 108, height: 22, fill: INK });
      const tail = sv(s, 'rect', { x: 70, y: 50, width: 44, height: 22, fill: PAPER, stroke: INK, 'stroke-width': 3, 'stroke-dasharray': '6 5' });
      const sl = sv(s, 'path', { d: 'M70 30V92', stroke: RED, 'stroke-width': 7, fill: 'none' });
      return k => { bar.setAttribute('width', 108 * seg(k, 0, 0.5)); tail.setAttribute('opacity', seg(k, 0.5, 0.7)); draw(sl, seg(k, 0.55, 0.75)); const f = seg(k, 0.75, 1, 'in'); tail.setAttribute('transform', `translate(${f * 20} ${f * 30}) rotate(${f * 20} 92 61)`); tail.setAttribute('opacity', seg(k, 0.5, 0.7) * (1 - f)); bar.setAttribute('width', 108 * seg(k, 0, 0.5) * (1 - seg(k, 0.7, 0.8) * 0.4074)); };
    },
  };

  ICON.house = function (s) {                   // a ruled house with the same rights as its neighbour: two equal doors, one with a small exception mark
    const h = sv(s, 'path', { d: 'M18 60V104H102V60M10 64L60 20L110 64M50 104V80H70V104', fill: 'none', stroke: INK, 'stroke-width': 5, 'stroke-linejoin': 'round' });
    const w = [sv(s, 'rect', { x: 28, y: 68, width: 16, height: 16, fill: INK }), sv(s, 'rect', { x: 76, y: 68, width: 16, height: 16, fill: INK })];
    const ex = sv(s, 'path', { d: 'M96 20L108 34M108 20L96 34', stroke: RED, 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' });
    return k => { draw(h, clamp(k * 1.6)); w.forEach(e => e.setAttribute('opacity', clamp(k * 3 - 1.5))); draw(ex, clamp((k - 0.7) * 3.3)); };
  };
  ICON.taxbar = function (s) {                  // an empty house, and a bar that grows to three times its height
    const h = sv(s, 'path', { d: 'M8 70V108H62V70M2 74L35 40L68 74', fill: 'none', stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' });
    const w = sv(s, 'rect', { x: 22, y: 80, width: 26, height: 20, fill: INK });
    sv(s, 'path', { d: 'M78 108H116', stroke: INK, 'stroke-width': 3.5 });
    const b1 = sv(s, 'rect', { x: 84, y: 84, width: 26, height: 24, fill: INK });
    const b2 = sv(s, 'rect', { x: 84, y: 84, width: 26, height: 0, fill: RED });
    return k => { draw(h, clamp(k * 1.8)); w.setAttribute('opacity', clamp(k * 3 - 1)); const f = seg(k, 0.5, 1, 'out'); b2.setAttribute('height', 48 * f); b2.setAttribute('y', 84 - 48 * f); };
  };
  ICON.stamp = function (s) {                   // a stamp pressed down on a bill
    const bill = sv(s, 'rect', { x: 8, y: 66, width: 104, height: 44, fill: 'none', stroke: INK, 'stroke-width': 4 });
    const g = sv(s, 'g', { opacity: 0 });
    sv(g, 'rect', { x: 18, y: 28, width: 84, height: 50, fill: PAPER, stroke: RED, 'stroke-width': 5 });
    const t = sv(g, 'text', { x: 60, y: 64, 'text-anchor': 'middle', 'font-family': 'Archivo, sans-serif', 'font-weight': 800, 'font-size': 30, fill: RED }); t.textContent = '7.5%';
    return k => { draw(bill, clamp(k * 2)); const f = seg(k, 0.5, 0.75, 'in'); g.setAttribute('opacity', f > 0 ? 1 : 0); g.setAttribute('transform', `translate(0 ${-40 * (1 - f)})`); };
  };

  TRIG.scenes.guess = {
    build(root, d, ctx) {
      const D = d.__dur, W = d.__world;
      const tl = Object.assign({ pre: 700, clue: [1600, 5200, 8800], timer: [1400, 12400], answer: 12600, ret: 18000 }, d.t || {});
      const need = tl.ret + 1700 + tl.pre;
      if (Math.abs(need - D) > 150) TRIG.warn(`guess: the timeline needs ${need} ms but the scene lasts ${D} ms`);
      const cues = [];
      const cue = (t, type, text) => cues.push({ t, type, event: type + (text ? ': ' + text : '') });
      const st = TRIG.reach.stages(root, d.texts, { top: 318, size: 100, maxSize: 106 });

      // the outline: one pen, in stages; it completes only when the answer lands
      const ol = TRIG.reach.outline(W, { iso: d.iso, box: d.box, main: d.main || 1500 }, OW.w, OW.h, 14);
      const os = svgBox(root, `left:${OW.x}px;top:${OW.y}px`, OW.w, OW.h);
      sv(os, 'path', { d: `M0 0H${OW.w}V${OW.h}H0Z`, fill: CARD, stroke: INK, 'stroke-width': 3.5 });
      const fillP = sv(os, 'path', { d: ol.d, fill: RED, 'fill-opacity': 0, stroke: 'none' });
      const rings = ol.ringPaths.map(dd => sv(os, 'path', { d: dd, fill: 'none', stroke: INK, 'stroke-width': 6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      const lens = rings.map(r => r.getTotalLength()), tot = lens.reduce((a, b) => a + b, 0);
      const pen = sv(os, 'circle', { r: 11, fill: RED, opacity: 0 });
      const targets = d.progress || [0.28, 0.55, 0.82];
      // the clues: one big at a time, then folded into a numbered chip
      const cards = d.clues.map((c, i) => {
        const chip = el(root, '', `position:absolute;left:${CX + i * (CHIP + 14)}px;top:1236px;width:${CHIP}px;height:${CHIP}px;border:3.5px solid ${INK};background:${CARD};opacity:0`);
        const cn = el(chip, 'mono', `position:absolute;left:8px;top:4px;font-size:26px;font-weight:700;letter-spacing:0.06em;color:${RED}`, '0' + (i + 1));
        cn.setAttribute('data-lint', ''); cn.setAttribute('data-overlap-ok', '');
        const wrap = el(root, '', `position:absolute;left:${CX}px;top:600px;width:200px;height:200px;transform-origin:0 0;opacity:0;z-index:2`);
        const ic = svgBox(wrap, 'left:0;top:0', 200, 200); ic.setAttribute('viewBox', '0 0 120 120');
        const ir = ICON[c.draw || 'plot'](ic);
        const num = el(root, 'mono', `position:absolute;left:${CX + 230}px;top:640px;font-size:48px;font-weight:700;letter-spacing:0.06em;color:${RED};opacity:0`, '0' + (i + 1));
        num.setAttribute('data-lint', '');
        const tx = el(root, '', `position:absolute;left:${CX}px;top:820px;width:${CW}px;font-weight:620;font-size:56px;line-height:1.05;letter-spacing:-0.012em;color:${INK};opacity:0`, c.text);
        tx.setAttribute('data-lint', '');
        cue(tl.clue[i], 'line-draw', 'clue ' + (i + 1)); cue(tl.clue[i] + 700, 'tick', 'clue ' + (i + 1) + ' drawn'); cue(tl.clue[i] + 1500, 'slice', 'clue ' + (i + 1) + ' cut');
        if (i < d.clues.length - 1) cue(tl.clue[i + 1] - 80, 'flip', 'clue ' + (i + 1) + ' folds');
        return { chip, wrap, ir, num, tx };
      });
      cue(tl.answer - 100, 'flip', 'last clue folds');
      if (tl.chipPulse) for (let i = 0; i < d.clues.length; i++) cue(tl.chipPulse + i * 450, 'tick', 'clue ' + (i + 1) + '?');
      // timer: a ruled bar that shrinks
      const TY = 1470, ts = svgBox(root, 'left:0;top:0', 1080, 1920);
      sv(ts, 'path', { d: `M80 ${TY}H920`, stroke: INK, 'stroke-width': 3, 'stroke-opacity': 0.35, fill: 'none' });
      const tf = sv(ts, 'path', { d: `M80 ${TY}H920`, stroke: RED, 'stroke-width': 10, fill: 'none', opacity: 0 });
      const tp = sv(ts, 'circle', { r: 10, fill: RED, opacity: 0 });
      let tk = ''; for (let q = 0; q <= 8; q++) tk += `M${80 + q * 105} ${TY - 12}V${TY + 12}`;
      const ticks = sv(ts, 'path', { d: tk, stroke: INK, 'stroke-width': 3, fill: 'none', opacity: 0 });
      const tlab = el(root, 'mono', `position:absolute;left:80px;top:${TY + 28}px;font-size:28px;font-weight:650;letter-spacing:0.08em;color:${RED};opacity:0`, 'TIME TO GUESS');
      tlab.setAttribute('data-lint', '');
      // the answer, full width, then the one thing worth knowing
      const SW = 740, SH = 140;
      const stamp = el(root, '', `position:absolute;left:${(1080 - SW) / 2}px;top:1394px;width:${SW}px;height:${SH}px;opacity:0;transform-origin:center`);
      const ss = svgBox(stamp, 'left:0;top:0', SW, SH);
      sv(ss, 'rect', { x: 5, y: 5, width: SW - 10, height: SH - 10, fill: PAPER, stroke: RED, 'stroke-width': 10 });
      sv(ss, 'rect', { x: 22, y: 22, width: SW - 44, height: SH - 44, fill: 'none', stroke: RED, 'stroke-width': 3.5 });
      const sn = el(stamp, '', `position:absolute;left:0;top:0;width:${SW}px;height:${SH}px;display:flex;align-items:center;justify-content:center;color:${RED};font-weight:800;font-stretch:112%;letter-spacing:-0.01em;font-size:110px;line-height:1;white-space:nowrap`, d.answer.toUpperCase());
      sn.setAttribute('data-lint', '');
      { const w = sn.scrollWidth; if (w > SW - 100) sn.style.fontSize = (110 * (SW - 110) / w) + 'px'; }
      const line = d.line ? el(root, '', `position:absolute;left:80px;top:1548px;width:840px;font-weight:620;font-size:44px;line-height:1.08;letter-spacing:-0.01em;color:${INK};opacity:0`, d.line) : null;
      if (line) line.setAttribute('data-lint', '');
      cue(tl.answer, 'stamp', d.answer); cue(tl.ret + 150, 'slice', 'everything clears');
      // the payoff: one big drawing of the rule worth knowing, in the empty column beside the outline
      let pay = null;
      if (d.payoff) {
        const w = el(root, '', `position:absolute;left:${CX}px;top:640px;width:380px;height:380px;opacity:0`);
        const pi = svgBox(w, 'left:0;top:0', 380, 380); pi.setAttribute('viewBox', '0 0 120 120');
        const pr = ICON[d.payoff.draw](pi);
        const pl = el(root, 'mono', `position:absolute;left:${CX}px;top:1030px;width:${CW}px;font-size:32px;line-height:1.2;font-weight:700;letter-spacing:0.05em;color:${RED};opacity:0`, d.payoff.label);
        pl.setAttribute('data-lint', '');
        pay = { w, pr, pl, at: d.payoff.at || tl.answer + 700 };
        cue(pay.at, 'line-draw', 'the way in'); cue(pay.at + 900, 'slice', 'the way in, cut');
      }
      const foldAt = i => (i < d.clues.length - 1 ? tl.clue[i + 1] - 480 : tl.answer - 250);
      return {
        cues,
        render(t0) {
          const u = t0 >= D - tl.pre ? t0 - D : t0;
          st.render(u);
          const kr = seg(u, tl.ret, tl.ret + 900, 'in');
          // outline progress: a first stroke, then one stage per clue, the rest on the answer
          let P = 0.1 * seg(u, -600, 900, 'out');
          const stg = [0, 1, 2].map(i => seg(u, tl.clue[i] + 1300, tl.clue[i] + 2800, 'inOut'));
          P = P + (targets[0] - 0.1) * stg[0] + (targets[1] - targets[0]) * stg[1] + (targets[2] - targets[1]) * stg[2] + (1 - targets[2]) * seg(u, tl.answer - 500, tl.answer + 50, 'inOut');
          P *= (1 - seg(u, tl.ret + 300, tl.ret + 1500, 'in'));
          let cum = 0, headPt = null;
          rings.forEach((r, i) => { const k = clamp((P * tot - cum) / lens[i]); draw(r, k); if (k > 0 && k < 1) headPt = r.getPointAtLength(lens[i] * k); cum += lens[i]; });
          pen.setAttribute('opacity', headPt && P < 0.999 ? 1 : 0); if (headPt) { pen.setAttribute('cx', headPt.x); pen.setAttribute('cy', headPt.y); }
          fillP.setAttribute('fill-opacity', 0.16 * seg(u, tl.answer, tl.answer + 500) * (1 - kr));
          cards.forEach((c, i) => {
            const ua = u - tl.clue[i], kin = seg(ua, 0, 450, 'out'), kf = seg(u, foldAt(i), foldAt(i) + 550, 'inOut');
            const out = seg(u, tl.ret + i * 100, tl.ret + i * 100 + 450, 'in');
            const live = kin * (1 - out);
            const dx = i * (CHIP + 14) + 12, dy = 1236 + 18 - 600, sc = (CHIP - 30) / 200;
            c.wrap.style.opacity = clamp(live * 3);
            c.wrap.style.transform = `translate(${lerp((1 - kin) * 70, dx, kf)}px,${lerp(0, dy, kf)}px) scale(${lerp(1, sc, kf)})`;
            c.ir(clamp(ua / 1500));
            c.chip.style.opacity = (1 - out) * (u < 0 ? seg(u, -tl.pre, -tl.pre + 300) : 1);
            { const p0 = (tl.chipPulse || 99999) + i * 450, pk = clamp((u - p0) / 420), pp = Math.sin(Math.PI * pk) * (u > p0 && u < p0 + 420 ? 1 : 0);
              c.chip.style.transform = `scale(${1 + 0.22 * pp})`; c.chip.style.background = pp > 0.05 ? '#F2A083' : CARD; c.chip.style.zIndex = pp > 0.05 ? 3 : 0; }
            const tv = kin * (1 - seg(u, foldAt(i) - 50, foldAt(i) + 200, 'in')) * (1 - out);
            c.tx.style.opacity = tv; c.tx.style.transform = `translateY(${(1 - kin) * 24}px)`;
            c.num.style.opacity = tv;
          });
          const tin = seg(u, tl.timer[0] - 250, tl.timer[0], 'out'), tkk = seg(u, tl.timer[0], tl.timer[1], 'linear'), tout = seg(u, tl.answer - 150, tl.answer + 200, 'in');
          const tv = tin * (1 - tout) * (1 - kr);
          ticks.setAttribute('opacity', tv); tf.setAttribute('opacity', tv); tlab.style.opacity = tv;
          const hx = lerp(920, 80, tkk); tf.setAttribute('d', `M80 ${TY}H${hx}`); tp.setAttribute('cx', hx); tp.setAttribute('cy', TY); tp.setAttribute('opacity', tv * (tkk < 1 ? 1 : 0));
          if (pay) { const kp = seg(u, pay.at, pay.at + 350, 'out') * (1 - kr); pay.w.style.opacity = clamp(kp * 3); pay.w.style.transform = `translateY(${(1 - kp) * 30}px)`; pay.pr(clamp((u - pay.at) / 1700)); pay.pl.style.opacity = seg(u, pay.at + 1000, pay.at + 1400, 'out') * (1 - kr); }
          const ks = seg(u, tl.answer, tl.answer + 160, 'in');
          stamp.style.opacity = u >= tl.answer ? clamp(ks * 5) * (1 - kr) : 0; stamp.style.transform = `rotate(-2.5deg) scale(${lerp(1.6, 1, ks)})`;
          const kl = seg(u, tl.answer + 700, tl.answer + 1200, 'out'); if (line) { line.style.opacity = kl * (1 - kr); line.style.transform = `translateY(${(1 - kl) * 18}px)`; }
        },
      };
    },
  };
})();
