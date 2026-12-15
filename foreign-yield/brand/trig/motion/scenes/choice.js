/* choice: a question, two tempting cards (place, outline, one big figure, one line), a timer that makes the viewer commit,
   then each card flips over like a split-flap board to show its catch. The reel loops (the last `pre` ms lead into frame one).
   data: { texts: [{ text, at, out }],               headline slot; the first is on screen at t = 0
           options: [ { place, iso, box?, main?, figure, unit?, line,
                        back: { head, figure | word, line, small } } ],        exactly two
           timer: { label },  sources: [{n,text}], sourceAt, sourceOut,
           t: { draw:[ms,ms] per card start offsets..., timer:[a,b], flip:[a,b], ret } }
   Cues: line-draw, counter-roll, counter-landing, tick, flip, stamp, lift. */
(function () {
  const { p, clamp, lerp, ease, el, sv, svgBox, draw, counter, rail } = TRIG.u;
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3', CARD = '#F8F6F0', LIFT = '#F2A083', MUTED = '#45596B';
  const seg = (t, a, b, e) => ease[e || 'inOut'](clamp((t - a) / (b - a)));
  const CY = [640, 1024], CH = 360;

  TRIG.scenes.choice = {
    build(root, d, ctx) {
      const D = d.__dur, W = d.__world, O = d.options;
      if (!O || O.length !== 2) throw new Error('choice needs exactly two options');
      const tl = Object.assign({ pre: 700, drawA: [-350, 1300], drawB: [450, 2100], timer: [2700, 5600], flip: [6000, 6800], flipGap: 380, ret: 14500 }, d.t || {});
      const need = tl.ret + 1500 + 600 + tl.pre;
      if (Math.abs(need - D) > 150) TRIG.warn(`choice: the timeline needs ${need} ms but the scene lasts ${D} ms`);
      const cues = [];
      const cue = (t, type, text) => cues.push({ t, type, event: type + (text ? ': ' + text : '') });
      const st = TRIG.reach.stages(root, d.texts, { top: 312, size: 92, maxSize: 98 });

      const cards = O.map((o, i) => {
        const wrap = el(root, 'abs', `left:80px;top:${CY[i]}px;width:840px;height:${CH}px;perspective:1900px`);
        const card = el(wrap, '', 'position:absolute;inset:0;transform-style:preserve-3d;will-change:transform');
        const face = (bg, rot) => el(card, '', `position:absolute;inset:0;background:${bg};border:3.5px solid ${INK};backface-visibility:hidden;-webkit-backface-visibility:hidden;${rot ? 'transform:rotateX(180deg);' : ''}overflow:hidden`);
        const front = face(CARD), back = face(INK, true);
        const ok = e => { e.setAttribute('data-lint', ''); e.setAttribute('data-overlap-ok', ''); return e; };
        // front
        const badge = el(front, '', `position:absolute;left:24px;top:22px;width:54px;height:54px;background:${INK};color:${PAPER};display:flex;align-items:center;justify-content:center`,
          `<span class="mono" style="font-size:32px;font-weight:700">${'AB'[i]}</span>`);
        const place = ok(el(front, '', `position:absolute;left:96px;top:24px;font-weight:680;font-size:48px;letter-spacing:-0.02em;line-height:54px;white-space:nowrap;color:${INK}`, o.place));
        const fig = counter(front, { text: o.figure, left: 26, top: 96, size: 172, color: i ? INK : INK, unit: o.unit, unitColor: INK, stretch: 100, weight: 420, locks: [0, 520, 700, 880].slice(0, o.figure.replace(/\D/g, '').length), staticsPresent: true, ls: -0.03 });
        fig.box.setAttribute('data-overlap-ok', '');
        const line = ok(el(front, '', `position:absolute;left:28px;top:290px;width:470px;font-weight:540;font-size:29px;line-height:1.12;letter-spacing:-0.005em;color:${MUTED}`, o.line));
        // the outline, drawn by a pen
        const OB = { x: 520, y: 20, w: 296, h: CH - 46 };
        const ol = TRIG.reach.outline(W, { iso: o.iso, box: o.box, main: o.main || 1500 }, OB.w, OB.h, 6);
        const os = svgBox(front, `left:${OB.x}px;top:${OB.y}px`, OB.w, OB.h);
        const oPaths = ol.ringPaths.map(dd => sv(os, 'path', { d: dd, fill: 'none', stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' }));
        const oFill = sv(os, 'path', { d: ol.d, fill: RED, 'fill-opacity': 0, stroke: 'none' });
        const lock = o.mark ? ol.proj(o.mark.lon, o.mark.lat) : null;
        let mx = null, my = null, tri = null, dot = null;
        if (o.mark) { mx = lock[0] * ol.k + ol.ox; my = lock[1] * ol.k + ol.oy; tri = sv(os, 'path', { d: `M${mx} ${my - 15}L${mx + 13} ${my + 8}H${mx - 13}Z`, fill: PAPER, stroke: INK, 'stroke-width': 3, opacity: 0 }); dot = sv(os, 'circle', { cx: mx, cy: my + 1.5, r: 3.8, fill: RED, opacity: 0 }); }
        // back: the catch
        const bk = o.back;
        const kick = ok(el(back, 'mono', `position:absolute;left:28px;top:24px;font-size:26px;font-weight:650;letter-spacing:0.1em;color:${LIFT}`, bk.head || 'THE CATCH'));
        let bfig = null, bword = null;
        if (bk.figure) { bfig = counter(back, { text: bk.figure, left: 26, top: 76, size: 168, color: LIFT, unit: bk.unit, unitColor: LIFT, stretch: 100, weight: 420, locks: [0, 380, 520, 660].slice(0, bk.figure.replace(/\D/g, '').length), staticsPresent: true, ls: -0.03 }); bfig.box.setAttribute('data-overlap-ok', ''); }
        if (bk.word) bword = ok(el(back, '', `position:absolute;left:28px;top:80px;font-weight:760;font-stretch:112%;font-size:${bk.wordSize || 118}px;letter-spacing:-0.012em;line-height:1;white-space:nowrap;color:${LIFT};transform-origin:left center`, bk.word));
        const bline = ok(el(back, '', `position:absolute;left:28px;top:${bk.figure || bk.word ? 252 : 120}px;width:780px;font-weight:600;font-size:36px;line-height:1.1;letter-spacing:-0.01em;color:${PAPER}`, bk.line));
        if (bk.small) ok(el(back, 'mono', `position:absolute;left:28px;top:322px;font-size:20px;letter-spacing:0.06em;color:rgba(238,235,227,0.7);white-space:nowrap`, bk.small));
        const trace = [0, 1, 2].map(() => el(front, '', `position:absolute;left:0;top:0;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:${RED};opacity:0`));
        return { trace, wrap, card, front, back, fig, bfig, bword, place, line, badge, oPaths, oFill, os, tri, dot, ol, delay: i };
      });
      cards.forEach((c, i) => {
        const a = (i ? tl.drawB : tl.drawA)[0];
        cue(a + 250, 'line-draw', O[i].place + ' outline');
        cue(a + 500, 'counter-roll', O[i].place); cue(a + 500 + 880, 'counter-landing', O[i].figure);
        const f = tl.flip[0] + i * tl.flipGap;
        cue(f + 120, 'flip', O[i].place + ' turns over');
        if (c.bfig) { cue(f + 450, 'counter-roll', O[i].place + ' catch'); cue(f + 450 + 660, 'counter-landing', O[i].back.figure); }
        if (c.bword) cue(f + 560, 'stamp', O[i].back.word);
        cue(tl.ret + i * 320 + 120, 'flip', O[i].place + ' turns back');
      });
      for (let q = 1; q <= 3; q++) cue(tl.timer[0] + (tl.timer[1] - tl.timer[0]) * q / 3, 'tick', 'timer');

      // the timer: a ruled bar that shrinks while the viewer decides
      const TY = 1452, tm = svgBox(root, 'left:0;top:0', 1080, 1920);
      sv(tm, 'path', { d: `M80 ${TY}H920`, stroke: INK, 'stroke-width': 3, 'stroke-opacity': 0.35, fill: 'none' });
      let td = ''; for (let x = 80; x <= 920; x += 70) td += `M${x} ${TY - 12}V${TY + 12}`;
      const ticks = sv(tm, 'path', { d: td, stroke: INK, 'stroke-width': 3, fill: 'none', opacity: 0 });
      const fill = sv(tm, 'path', { d: `M80 ${TY}H920`, stroke: RED, 'stroke-width': 9, fill: 'none', opacity: 0 });
      const pen = sv(tm, 'circle', { r: 9, fill: RED, opacity: 0 });
      const tlab = el(root, 'mono', `position:absolute;left:80px;top:${TY + 32}px;font-size:28px;font-weight:650;letter-spacing:0.08em;color:${RED};opacity:0`, (d.timer && d.timer.label) || 'PICK A OR B');
      tlab.setAttribute('data-lint', '');
      const src = d.sources ? rail(root, d.sources, 1488) : null;

      return {
        cues,
        render(t0) {
          const D0 = D - tl.pre, u = t0 >= D0 ? t0 - D : t0;
          st.render(u);
          // timer
          const tin = seg(u, tl.timer[0] - 300, tl.timer[0], 'out'), tk = seg(u, tl.timer[0], tl.timer[1], 'linear'), tout = seg(u, tl.flip[0] - 80, tl.flip[0] + 300, 'in');
          const tv = tin * (1 - tout);
          ticks.setAttribute('opacity', tv); fill.setAttribute('opacity', tv); tlab.style.opacity = tv;
          const hx = lerp(920, 80, tk);
          fill.setAttribute('d', `M80 ${TY}H${hx}`); pen.setAttribute('cx', hx); pen.setAttribute('cy', TY); pen.setAttribute('opacity', tv * (tk < 1 ? 1 : 0));
          tlab.style.transform = `translateY(${(1 - tin) * 14}px)`;
          cards.forEach((c, i) => {
            const dr = i ? tl.drawB : tl.drawA;
            const kin = seg(u, dr[0], dr[1], 'out'), kout = seg(u, tl.ret + i * 320 + 700, tl.ret + i * 320 + 1500, 'in');
            const ke = kin * (1 - kout);
            // contents enter and leave while the card itself stays on the sheet
            c.oPaths.forEach((pa, j) => draw(pa, clamp(ke * 1.15 - j * 0.0)));
            c.trace.forEach((tr, j) => { const s0 = ((u + tl.pre) * 0.00013 + i * 0.5 + j / 3) % 1, PW = 834, PH = CH - 6, per = 2 * (PW + PH), q = s0 * per;
              const x = q < PW ? q : q < PW + PH ? PW : q < 2 * PW + PH ? PW - (q - PW - PH) : 0, y = q < PW ? 0 : q < PW + PH ? q - PW : q < 2 * PW + PH ? PH : PH - (q - 2 * PW - PH);
              tr.style.left = (x + 1) + 'px'; tr.style.top = (y + 1) + 'px'; tr.style.opacity = ke > 0.6 ? 1 : 0; });
            c.oFill.setAttribute('fill-opacity', 0.16 * seg(ke, 0.8, 1));
            const kt = seg(u, dr[0] + 300, dr[0] + 800, 'out') * (1 - kout);
            c.place.style.opacity = kt; c.place.style.transform = `translateY(${(1 - kt) * 14}px)`;
            c.badge.style.opacity = kt; c.line.style.opacity = seg(u, dr[0] + 700, dr[0] + 1200, 'out') * (1 - kout);
            c.line.style.transform = `translateY(${(1 - parseFloat(c.line.style.opacity)) * 12}px)`;
            c.fig.box.style.opacity = seg(u, dr[0] + 450, dr[0] + 650, 'out') * (1 - kout);
            c.fig.render(u, dr[0] + 500);
            if (c.tri) { const kd = seg(u, dr[0] + 1100, dr[0] + 1400) * (1 - kout); c.tri.setAttribute('opacity', kd); c.dot.setAttribute('opacity', kd); }
            // the flip: about the horizontal axis, like a split-flap board
            const f0 = tl.flip[0] + i * tl.flipGap, f1 = tl.flip[1] + i * tl.flipGap, r0 = tl.ret + i * 320;
            const kf = seg(u, f0, f1, 'inOut') * (1 - seg(u, r0, r0 + 800, 'inOut'));
            const lift = Math.sin(Math.PI * clamp((u - f0) / (f1 - f0))) + Math.sin(Math.PI * clamp((u - r0) / 800));
            c.card.style.transform = `translateZ(${(lift * 90).toFixed(1)}px) rotateX(${(-180 * kf).toFixed(2)}deg)`;
            if (c.bfig) { c.bfig.box.style.opacity = 1; c.bfig.render(u, f0 + 450); }
            if (c.bword) { const ks = seg(u, f0 + 560, f0 + 700, 'in'); c.bword.style.transform = `scale(${lerp(1.35, 1, ks)})`; c.bword.style.opacity = u < f0 + 560 ? 0 : clamp(ks * 3); }
          });
          if (src) {
            const at = d.sourceAt != null ? d.sourceAt : tl.flip[1] + 900, so = d.sourceOut != null ? d.sourceOut : tl.ret - 300;
            src.render(u, at);
            const v = 1 - seg(u, so, so + 300, 'in');
            src.ln.rule.style.opacity = v; src.tx.style.opacity = parseFloat(src.tx.style.opacity) * v;
          }
        },
      };
    },
  };
})();
