/* rules: a countdown of strange rules. A tease opens the reel, then one rule fills the frame at a time (number, country with its
   outline, a drawn gag, the rule in a line, its source), the kit's camera carrying us panel to panel; an outro asks the question
   and the reel loops (the camera returns to the tease). Voiceless.
   data: { head, intro: { title, tease }, outro: { title, ask },
           items: [ { n, place, iso, box?, main?, gag: "calendar"|"taxbar"|"nation", text, source, gagData } ],
           t: { intro: ms, slot: ms, outro: ms } }
   Gags are small drawings in the survey style, each one a joke about its rule; they take their time from the panel's arrival. */
(function () {
  const { p, clamp, lerp, ease, el, sv, svgBox, draw, typeBlock } = TRIG.u;
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3', MUTED = '#45596B', LIFT = '#F2A083';
  const seg = (t, a, b, e) => ease[e || 'inOut'](clamp((t - a) / (b - a)));
  const PX = 1280;   // panels sit this far apart on the scene's own strip

  // ---- the gags: each builds into an svg of 840 x 560 and returns render(ua) with ua = ms since the panel arrived
  const GAG = {
    // a year of days filling up to the line the law draws
    calendar(S, g, cue) {
      const N = 365, cols = 26, cell = 31, ox = 17, oy = 70, days = (g && g.days) || 183, occ = (g && g.occupied) || days - 33;
      const cells = [];
      for (let i = 0; i < N; i++) cells.push([ox + (i % cols) * cell, oy + Math.floor(i / cols) * cell]);
      const grid = sv(S, 'path', { d: cells.map(([x, y]) => `M${x} ${y}h26v26h-26z`).join(''), fill: 'none', stroke: INK, 'stroke-width': 2, 'stroke-opacity': 0.35 });
      const fillP = sv(S, 'path', { d: '', fill: INK });
      const bi = days, bx = ox + (bi % cols) * cell, by = oy + Math.floor(bi / cols) * cell;
      const cut = sv(S, 'path', { d: `M${ox} ${by + 29}H${bx - 3}V${by - 3}H${ox + cols * cell - 5}`, fill: 'none', stroke: RED, 'stroke-width': 6, 'stroke-linejoin': 'round' });
      const lab = el(S.parentNode, 'mono', 'position:absolute;left:17px;top:6px;font-size:34px;font-weight:650;letter-spacing:0.06em;color:#14304A;white-space:nowrap');
      lab.setAttribute('data-lint', '');
      const fee = el(S.parentNode, '', `position:absolute;right:10px;top:${by + 80}px;border:6px solid ${RED};color:${RED};font-weight:780;font-stretch:112%;font-size:56px;text-align:center;padding:6px 22px 10px;letter-spacing:0.01em;opacity:0;transform-origin:center;background:#EEEBE3;white-space:nowrap`, 'FEE OWED');
      fee.setAttribute('data-lint', '');
      cue(300, 'tick', 'calendar starts'); cue(2300, 'line-draw', 'the 183 line'); cue(3000, 'stamp', 'fee owed');
      return ua => {
        const n = Math.round(occ * seg(ua, 300, 2200, 'inOut'));
        let d = ''; for (let i = 0; i < n; i++) d += `M${cells[i][0]} ${cells[i][1]}h26v26h-26z`;
        fillP.setAttribute('d', d);
        lab.textContent = 'OCCUPIED ' + String(n).padStart(3, '0') + ' DAYS';
        draw(cut, seg(ua, 2300, 2900));
        const ks = seg(ua, 3000, 3180, 'in');
        fee.style.opacity = ua >= 3000 ? clamp(ks * 4) : 0; fee.style.transform = `rotate(-4deg) scale(${lerp(1.4, 1, ks)})`;
      };
    },
    // an empty house; twelve months pass; the yearly tax bar triples
    taxbar(S, g, cue) {
      const hx = 20, hy = 150;
      const house = sv(S, 'g', { fill: 'none', stroke: INK, 'stroke-width': 5, 'stroke-linejoin': 'round' });
      const body = sv(house, 'path', { d: `M${hx} ${hy + 120}V${hy + 330}H${hx + 270}V${hy + 120}M${hx - 20} ${hy + 130}L${hx + 135} ${hy}L${hx + 290} ${hy + 130}M${hx + 115} ${hy + 330}V${hy + 240}H${hx + 165}V${hy + 330}` });
      const wins = [[hx + 30, hy + 150], [hx + 190, hy + 150]].map(([x, y]) => sv(house, 'rect', { x, y, width: 54, height: 60, fill: INK, 'fill-opacity': 0.9 }));
      const mo = sv(S, 'path', { d: '', stroke: INK, 'stroke-width': 3, fill: 'none' });
      const moFill = sv(S, 'path', { d: '', stroke: RED, 'stroke-width': 12, fill: 'none' });
      const dotM = sv(S, 'circle', { r: 11, fill: RED });
      const lab = el(S.parentNode, 'mono', 'position:absolute;left:330px;top:150px;font-size:30px;font-weight:650;letter-spacing:0.06em;color:#14304A;white-space:nowrap');
      lab.setAttribute('data-lint', '');
      const x0 = 340, x1 = 500, y0 = 430;
      let td = `M${x0} ${y0}H${x1}`; for (let m = 0; m <= 12; m++) td += `M${x0 + (x1 - x0) * m / 12} ${y0 - 12}V${y0 + 12}`; mo.setAttribute('d', td);
      const bx = 540, base = 450, u = 86;
      sv(S, 'path', { d: `M${bx - 30} ${base}H${bx + 170}`, stroke: INK, 'stroke-width': 4 });
      const bar1 = sv(S, 'rect', { x: bx, y: base - u, width: 120, height: u, fill: INK });
      const bar2 = sv(S, 'rect', { x: bx, y: base - u * 2, width: 120, height: 0, fill: RED });
      const bar3 = sv(S, 'rect', { x: bx, y: base - u * 3, width: 120, height: 0, fill: RED, 'fill-opacity': 0.8 });
      const bl = el(S.parentNode, 'mono', `position:absolute;left:${bx - 30}px;top:${base + 22}px;font-size:24px;letter-spacing:0.05em;font-weight:600;color:#14304A;white-space:nowrap`, 'YEARLY TAX');
      bl.setAttribute('data-lint', '');
      const x3 = el(S.parentNode, '', `position:absolute;left:${bx + 128}px;top:${base - u * 3 + 10}px;font-weight:420;font-size:130px;line-height:1;letter-spacing:-0.03em;color:${RED};opacity:0`, '3×');
      x3.setAttribute('data-lint', '');
      cue(300, 'line-draw', 'months'); for (let m = 1; m <= 12; m += 3) cue(300 + 1600 * m / 12, 'tick', 'month ' + m);
      cue(2200, 'slice', 'tax bar rises'); cue(2500, 'slice', 'tax bar rises again');
      return ua => {
        const km = seg(ua, 300, 1900, 'linear'), mx = x0 + (x1 - x0) * km;
        moFill.setAttribute('d', `M${x0} ${y0}H${mx}`); dotM.setAttribute('cx', mx); dotM.setAttribute('cy', y0); dotM.setAttribute('opacity', km > 0 && km < 1 ? 1 : 0);
        const mth = Math.min(12, Math.floor(km * 12 + 0.001));
        lab.textContent = 'EMPTY ' + String(mth).padStart(2, '0') + ' MONTHS';
        wins.forEach(w => w.setAttribute('fill-opacity', 0.9 - 0.25 * Math.abs(Math.sin(ua / 700))));
        const k2 = seg(ua, 2200, 2500, 'out'), k3 = seg(ua, 2500, 2800, 'out');
        bar2.setAttribute('height', u * k2); bar2.setAttribute('y', base - u - u * k2);
        bar3.setAttribute('height', u * k3); bar3.setAttribute('y', base - 2 * u - u * k3);
        x3.style.opacity = seg(ua, 2700, 2950, 'out'); x3.style.transform = `translateX(${(1 - parseFloat(x3.style.opacity)) * -20}px)`;
      };
    },
    // a house is handed from its owner to the Nation when the promise is broken
    // a lease bar of 50 years, cut by the law at 30
    lease(S, g, cue) {
      const X0 = 20, PPY = 15, Y = 210, H = 70, yrs = (g && g.years) || 50, cut = (g && g.cut) || 30;
      const lbl = (txt, x, y, css) => { const e = el(S.parentNode, 'mono', `position:absolute;left:${x}px;top:${y}px;font-size:28px;font-weight:650;letter-spacing:0.05em;white-space:nowrap;${css || ''}`, txt); e.setAttribute('data-lint', ''); return e; };
      const top = lbl('LEASE SIGNED: ' + yrs + ' YEARS', 20, 100, `color:${INK}`);
      const bar = sv(S, 'rect', { x: X0, y: Y, width: 0, height: H, fill: INK });
      let tk = ''; for (let q = 0; q <= yrs; q += 10) tk += `M${X0 + q * PPY} ${Y + H + 8}V${Y + H + 28}`;
      const ticks = sv(S, 'path', { d: tk, stroke: INK, 'stroke-width': 4, fill: 'none', opacity: 0 });
      const lab10 = [10, 20, 30, 40, 50].filter(q => q <= yrs).map(q => lbl(String(q), X0 + q * PPY - 14, Y + H + 34, `color:${MUTED}`));
      const tail = sv(S, 'g', {});
      sv(tail, 'rect', { x: X0 + cut * PPY, y: Y, width: (yrs - cut) * PPY, height: H, fill: INK });
      const ghost = sv(S, 'rect', { x: X0 + cut * PPY, y: Y, width: (yrs - cut) * PPY, height: H, fill: 'none', stroke: INK, 'stroke-width': 4, 'stroke-dasharray': '14 10', opacity: 0 });
      const knife = sv(S, 'path', { d: `M${X0 + cut * PPY} ${Y - 70}V${Y + H + 40}`, stroke: RED, 'stroke-width': 9, fill: 'none', opacity: 0 });
      const big = el(S.parentNode, '', `position:absolute;left:${X0}px;top:385px;font-weight:420;font-size:170px;line-height:1;letter-spacing:-0.03em;color:${RED};opacity:0;white-space:nowrap`, cut + ' <span style="font-size:60px;font-weight:600;letter-spacing:-0.01em">YEARS, BY LAW</span>');
      big.setAttribute('data-lint', '');
      cue(300, 'line-draw', 'the lease'); for (let q = 1; q <= 5; q++) cue(300 + 1100 * q / 5, 'tick', 'decade'); cue(1800, 'slice', 'cut at 30'); cue(2300, 'stamp', '30 years');
      return ua => {
        const k = seg(ua, 300, 1400, 'inOut');
        bar.setAttribute('width', ua < 1400 ? yrs * PPY * k : cut * PPY);
        ticks.setAttribute('opacity', seg(ua, 500, 900)); lab10.forEach(e => { e.style.opacity = seg(ua, 900, 1300); });
        // the tail part of the bar is the dark `bar` itself; hide the bar beyond the cut when the cut falls
        const ks = seg(ua, 1800, 1950, 'in'), fall = seg(ua, 1900, 2500, 'in');
        knife.setAttribute('opacity', ua >= 1800 ? 1 - seg(ua, 2300, 2600) : 0); draw(knife, ks);
        tail.setAttribute('transform', `translate(${fall * 60} ${fall * 190}) rotate(${fall * 24} ${X0 + (cut + (yrs - cut) / 2) * PPY} ${Y + H / 2})`);
        tail.setAttribute('opacity', ua < 1400 ? 0 : 1 - seg(ua, 2200, 2600));
        ghost.setAttribute('opacity', seg(ua, 2200, 2600));
        big.style.opacity = seg(ua, 2300, 2500, 'out'); big.style.transform = `scale(${lerp(1.3, 1, seg(ua, 2300, 2500, 'out'))})`; big.style.transformOrigin = 'left top';
        top.style.opacity = seg(ua, 100, 400);
      };
    },
    // a signature on a sale that was never registered: it fades, the sale is void
    signature(S, g, cue) {
      const card = sv(S, 'rect', { x: 110, y: 30, width: 620, height: 500, fill: '#F8F6F0', stroke: INK, 'stroke-width': 6 });
      let ln = ''; for (let q = 0; q < 6; q++) ln += `M150 ${100 + q * 46}H690`;
      sv(S, 'path', { d: ln, stroke: INK, 'stroke-width': 2.5, 'stroke-opacity': 0.35, fill: 'none' });
      const title = el(S.parentNode, 'mono', 'position:absolute;left:150px;top:44px;font-size:30px;font-weight:700;letter-spacing:0.08em;color:#14304A;white-space:nowrap', (g && g.title) || 'SALE OFF-PLAN'); title.setAttribute('data-lint', '');
      sv(S, 'path', { d: 'M150 440H690', stroke: INK, 'stroke-width': 4, fill: 'none' });
      const sig = sv(S, 'path', { d: 'M170 420C190 360 215 350 226 392C236 430 250 360 285 372C312 382 292 424 330 414C362 405 380 372 400 392C412 405 396 420 440 408C470 400 500 392 520 404C540 416 560 410 600 396', fill: 'none', stroke: INK, 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      const reg = el(S.parentNode, 'mono', 'position:absolute;left:150px;top:462px;font-size:28px;font-weight:650;letter-spacing:0.06em;color:#45596B;white-space:nowrap;opacity:0', (g && g.reg) || 'NOT ON THE REGISTER'); reg.setAttribute('data-lint', '');
      const voidS = el(S.parentNode, '', `position:absolute;left:150px;top:200px;border:10px solid ${RED};color:${RED};font-weight:800;font-stretch:112%;font-size:${(g && g.stampSize) || 150}px;padding:0 28px 8px;opacity:0;background:#EEEBE3;line-height:1.05`, (g && g.stamp) || 'VOID'); voidS.setAttribute('data-lint', '');
      cue(300, 'line-draw', 'the signature'); cue(1900, 'slice', 'the signature fades'); cue(2700, 'stamp', 'void');
      return ua => {
        draw(sig, seg(ua, 300, 1300, 'inOut'));
        reg.style.opacity = seg(ua, 1300, 1600);
        sig.setAttribute('stroke-opacity', 1 - seg(ua, 1900, 2600)); sig.setAttribute('transform', `translate(0 ${seg(ua, 1900, 2600) * 10})`);
        const ks = seg(ua, 2700, 2860, 'in');
        voidS.style.opacity = ua >= 2700 ? clamp(ks * 4) : 0; voidS.style.transform = `rotate(-9deg) scale(${lerp(1.8, 1, ks)})`;
      };
    },
    // a price bar: 15% is sliced off the WHOLE bar, though the profit is a small part of it
    pricebar(S, g, cue) {
      const X0 = 20, W = 800, Y = 130, H = 100, pr = (g && g.profit) || 0.12, cutp = (g && g.cut) || 0.15;
      const lbl = (txt, x, y, css) => { const e = el(S.parentNode, 'mono', `position:absolute;left:${x}px;top:${y}px;font-size:28px;font-weight:650;letter-spacing:0.05em;white-space:nowrap;${css || ''}`, txt); e.setAttribute('data-lint', ''); return e; };
      const l1 = lbl('SALE PRICE', 20, 78, `color:${INK}`);
      const bar = sv(S, 'rect', { x: X0, y: Y, width: 0, height: H, fill: INK });
      const profit = sv(S, 'rect', { x: X0 + W * (1 - pr), y: Y, width: W * pr, height: H, fill: LIFT, opacity: 0 });
      const lp = lbl('YOUR PROFIT', X0 + W * (1 - pr) - 190, Y + H + 28, `color:${MUTED}`);
      const brk = sv(S, 'path', { d: `M${X0 + W * (1 - pr)} ${Y + H + 12}V${Y + H + 24}H${X0 + W}V${Y + H + 12}`, stroke: MUTED, 'stroke-width': 4, fill: 'none', opacity: 0 });
      const gap = sv(S, 'rect', { x: X0 - 2, y: Y - 4, width: W * cutp + 2, height: H + 8, fill: '#EEEBE3', opacity: 0 });
      const slice = sv(S, 'g', {});
      sv(slice, 'rect', { x: X0, y: Y, width: W * cutp, height: H, fill: RED });
      const knife = sv(S, 'path', { d: `M${X0 + W * cutp} ${Y - 40}V${Y + H + 20}`, stroke: RED, 'stroke-width': 8, fill: 'none', opacity: 0 });
      const big = el(S.parentNode, '', `position:absolute;left:${X0 + 150}px;top:300px;font-weight:420;font-size:170px;line-height:1;letter-spacing:-0.03em;color:${RED};opacity:0;white-space:nowrap`, '15%');
      big.setAttribute('data-lint', '');
      const sub = lbl('OF THE PRICE, HELD BACK FOR THE TAX OFFICE', X0, 490, `color:${RED};font-size:26px`);
      cue(300, 'line-draw', 'the price'); cue(1900, 'slice', '15% of the whole bar'); cue(2500, 'stamp', '15%');
      return ua => {
        const k = seg(ua, 300, 1300, 'inOut');
        bar.setAttribute('width', W * k); l1.style.opacity = seg(ua, 100, 400);
        profit.setAttribute('opacity', seg(ua, 1300, 1600) * 0.95); lp.style.opacity = seg(ua, 1400, 1700); brk.setAttribute('opacity', seg(ua, 1400, 1700));
        const fall = seg(ua, 2000, 2600, 'inOut');
        slice.setAttribute('opacity', ua >= 1700 ? 1 : 0); gap.setAttribute('opacity', ua >= 2000 ? 1 : 0); slice.setAttribute('transform', `translate(0 ${fall * 175})`);
        knife.setAttribute('opacity', ua >= 1750 ? 1 - seg(ua, 2000, 2200) : 0); draw(knife, seg(ua, 1750, 1900, 'in'));
        big.style.opacity = seg(ua, 2500, 2700, 'out'); sub.style.opacity = seg(ua, 2600, 2900);
      };
    },
    nation(S, g, cue) {
      const house = 'M0 50V130H110V50M-12 56L55 0L122 56';
      const box = (x, y, w, h, c) => sv(S, 'rect', { x, y, width: w, height: h, fill: 'none', stroke: c, 'stroke-width': 6 });
      box(300, 10, 530, 110, INK); box(300, 400, 530, 150, RED);
      const gl = (txt, y, c, sz) => { const e = el(S.parentNode, 'mono', `position:absolute;left:326px;top:${y}px;font-size:${sz}px;font-weight:700;letter-spacing:0.06em;color:${c};white-space:nowrap`, txt); e.setAttribute('data-lint', ''); return e; };
      gl('YOUR GOVERNMENT', 50, INK, 32); gl('THE NATION', 420, RED, 38);
      const hg = sv(S, 'g', {});
      sv(hg, 'path', { d: house, fill: PAPER, stroke: INK, 'stroke-width': 5, 'stroke-linejoin': 'round' });
      sv(hg, 'rect', { x: 45, y: 90, width: 22, height: 40, fill: INK });
      const call = sv(S, 'path', { d: 'M150 200L300 95', fill: 'none', stroke: INK, 'stroke-width': 5, 'stroke-dasharray': '14 10' });
      const slash = sv(S, 'path', { d: 'M195 115L255 175M255 115L195 175', stroke: RED, 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round' });
      const you = el(S.parentNode, 'mono', 'position:absolute;left:30px;top:430px;font-size:28px;font-weight:650;letter-spacing:0.06em;color:#14304A;white-space:nowrap', 'YOUR HOUSE'); you.setAttribute('data-lint', '');
      const lost = el(S.parentNode, '', `position:absolute;left:20px;top:250px;border:8px solid ${RED};color:${RED};font-weight:800;font-stretch:112%;font-size:92px;padding:4px 22px 10px;opacity:0;background:#EEEBE3;white-space:nowrap;line-height:1`, 'LOST');
      lost.setAttribute('data-lint', '');
      cue(500, 'line-draw', 'the call'); cue(1300, 'slice', 'protection refused'); cue(1700, 'lift', 'the house is taken'); cue(2600, 'stamp', 'lost');
      return ua => {
        draw(call, seg(ua, 500, 1300));
        call.setAttribute('opacity', ua > 1300 ? 1 - seg(ua, 1700, 1900) : 1);
        draw(slash, seg(ua, 1300, 1550, 'out')); slash.setAttribute('opacity', ua > 1300 ? 1 - seg(ua, 1900, 2100) : 0);
        const k = seg(ua, 1700, 2600, 'inOut');
        hg.setAttribute('transform', `translate(${lerp(30, 640, k)} ${lerp(200, 410, k)}) scale(${lerp(1.7, 1, k)})`);
        you.style.opacity = 1 - seg(ua, 1700, 2000);
        const ks = seg(ua, 2600, 2760, 'in');
        lost.style.opacity = ua >= 2600 ? clamp(ks * 4) : 0; lost.style.transform = `rotate(-6deg) scale(${lerp(1.9, 1, ks)})`;
      };
    },
  };

  TRIG.scenes.rules = {
    build(root, d, ctx) {
      const D = d.__dur, W = d.__world, items = d.items, n = items.length + 2;
      const tl = Object.assign({ intro: 2600, slot: 4500, outro: 3000, pre: 700, move: 520 }, d.t || {});
      // A[i] = ms at which panel i has landed; panel i begins its move at A[i] - move
      const A = [0]; for (let i = 1; i < n; i++) A.push(A[i - 1] + (i === 1 ? tl.intro : i - 1 <= items.length ? tl.slot : tl.outro));
      const retStart = A[n - 1] + tl.outro;                   // the camera goes home to the tease here
      const need = retStart + tl.move + tl.pre;
      if (Math.abs(need - D) > 200) TRIG.warn(`rules: the timeline needs about ${need} ms but the scene lasts ${D} ms`);
      const cues = [];
      const cue = (t, type, text) => cues.push({ t, type, event: type + (text ? ': ' + text : '') });
      const strip = el(root, 'abs', 'left:0;top:0;width:1080px;height:1920px');
      const panels = [];
      const mk = i => { const pn = el(strip, 'abs', `left:${i * PX}px;top:0;width:1080px;height:1920px`); return pn; };

      // ---- panel 0: the tease, and a counter strip 3 2 1
      const p0 = mk(0);
      const intro = d.intro, tb0 = typeBlock(p0, { markup: intro.title, left: 80, top: 318, size: 118, lh: 0.97, fitW: 840, maxSize: 124, minSize: 60, present: true, underline: true, ulAt: 500 });
      tb0.box.setAttribute('data-hero', '');
      const tease = typeBlock(p0, { markup: intro.tease, left: 80, top: 318 + tb0.height + 28, size: 52, lh: 1.08, cls: 'body', css: 'font-weight:560;color:#45596B', fitW: 840, maxSize: 54, present: true, underline: false });
      // the tease: a flash of the three drawings, popping in one by one
      const mini = items.map((it, i) => {
        const w = el(p0, '', `position:absolute;left:80px;top:${760 + i * 270}px;width:840px;height:560px;transform-origin:0 0;opacity:0`);
        const gsx = svgBox(w, 'left:0;top:0;overflow:visible', 840, 560);
        const gr = GAG[it.gag](gsx, it.gagData, () => {});
        w.querySelectorAll('[data-lint]').forEach(e => e.removeAttribute('data-lint'));
        const lb = el(p0, '', `position:absolute;left:500px;top:${760 + i * 270 + 70}px;font-size:56px;font-weight:700;letter-spacing:-0.02em;line-height:1;color:#14304A;opacity:0;white-space:nowrap`, `<span style="color:#C8401E;font-weight:420;font-size:110px;vertical-align:middle">${it.n}</span> ${it.place}`);
        lb.setAttribute('data-lint', '');
        gr(it.gag === 'nation' ? 1450 : 3300);
        cue(Math.max(0, -250 + i * 420), 'flip', 'drawing ' + (i + 1));
        return { w, lb };
      });

      // ---- one panel per rule
      const rp = items.map((it, i) => {
        const pn = mk(i + 1);
        const num = el(pn, '', `position:absolute;left:84px;top:292px;font-weight:420;font-size:300px;line-height:1;letter-spacing:-0.03em;color:${RED}`, it.n);
        num.setAttribute('data-lint', ''); num.setAttribute('data-hero', '');
        const place = el(pn, 'mono', 'position:absolute;left:330px;top:330px;font-size:34px;font-weight:650;letter-spacing:0.08em;color:#14304A;white-space:nowrap', it.place.toUpperCase());
        place.setAttribute('data-lint', '');
        const ol = TRIG.reach.outline(W, { iso: it.iso, box: it.box, main: it.main || 1500 }, 250, 250, 6);
        const os = svgBox(pn, 'left:670px;top:292px', 250, 250);
        const paths = ol.ringPaths.map(dd => sv(os, 'path', { d: dd, fill: RED, 'fill-opacity': 0.14, stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round' }));
        const gs = svgBox(pn, 'left:80px;top:610px;overflow:visible', 840, 560);
        const gwrap = el(pn, 'abs', 'left:80px;top:610px;width:840px;height:560px;pointer-events:none');
        gs.parentNode.removeChild(gs); gwrap.appendChild(gs); gs.style.left = '0'; gs.style.top = '0';
        const gr = GAG[it.gag](gs, it.gagData, (t, type, text) => cue(A[i + 1] + t, type, it.place + ' ' + (text || '')));
        const tb = typeBlock(pn, { markup: it.text, left: 80, top: 1200, size: 54, lh: 1.07, fitW: 840, maxSize: 58, minSize: 36, present: false, at: it.text.split('\n').map((_, li) => 700 + li * 250), underline: true, ulAt: 1500, cls: 'h' });
        const srcEl = el(pn, 'mono', 'position:absolute;left:80px;top:1478px;width:840px;font-size:26px;line-height:1.3;letter-spacing:0.03em;color:#45596B;opacity:0', it.source);
        srcEl.setAttribute('data-lint', '');
        cue(A[i + 1] - tl.move + 300, 'camera-move', 'to rule ' + it.n);
        return { pn, num, place, os, paths, gr, tb, srcEl, ol };
      });

      // ---- the last panel: the question, with the three places in a row
      const po = mk(n - 1);
      const to = typeBlock(po, { markup: d.outro.title, left: 80, top: 318, size: 118, lh: 0.97, fitW: 840, maxSize: 124, minSize: 60, present: false, at: [500, 700, 900], underline: true, ulAt: 1500 });
      const minis = items.slice().reverse().map((it, j) => {
        const ol = TRIG.reach.outline(W, { iso: it.iso, box: it.box, main: it.main || 1500 }, 250, 330, 6);
        const s = svgBox(po, `left:${80 + j * 295}px;top:900px`, 250, 330);
        const ps = ol.ringPaths.map(dd => sv(s, 'path', { d: dd, fill: RED, 'fill-opacity': 0.14, stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round' }));
        const lb = el(po, 'mono', `position:absolute;left:${80 + j * 295}px;top:1250px;font-size:80px;font-weight:600;color:#C8401E;line-height:1`, it.n);
        lb.setAttribute('data-lint', '');
        return { ps, lb };
      });
      const ask = typeBlock(po, { markup: d.outro.ask, left: 80, top: 1360, size: 60, lh: 1.05, fitW: 840, maxSize: 64, minSize: 40, present: false, at: 1800, underline: false, cls: 'body', css: 'font-weight:600' });
      cue(A[n - 1] - tl.move + 300, 'camera-move', 'to the question');
      cue(retStart + 200, 'camera-move', 'back to the first rule');

      const camX = u => {                                           // the kit's camera between panels: ease in and out, a small zoom-out in the middle
        let x = 0, z = 1;
        for (let i = 1; i < n; i++) { const e = seg(u, A[i] - tl.move, A[i]); x += e * PX; if (e > 0 && e < 1) z = 1 - 0.07 * Math.sin(Math.PI * e); }
        const er = seg(u, retStart, retStart + tl.move);
        if (er > 0) { x = lerp((n - 1) * PX, n * PX, er); if (er < 1) z = 1 - 0.07 * Math.sin(Math.PI * er); }
        return { x, z };
      };
      return {
        cues,
        render(t0) {
          const D0 = D - tl.pre, u = t0 >= D0 ? t0 - D : t0;
          const { x, z } = camX(u);
          const wrapT = u >= retStart ? n * PX : 0;                  // the tease is carried to the end of the strip for the loop
          p0.style.left = wrapT + 'px';
          strip.style.transformOrigin = '0 0'; strip.style.transform = `translate(540px,960px) scale(${z}) translate(${-(x + 540)}px,-960px)`;
          // which panels can be seen
          const vis = i => { const cx = i * PX + (i === 0 ? wrapT : 0); return Math.abs(cx - x) < 1200; };
          p0.style.display = vis(0) ? 'block' : 'none';
          rp.forEach((r, i) => { r.pn.style.display = vis(i + 1) ? 'block' : 'none'; });
          po.style.display = vis(n - 1) ? 'block' : 'none';
          const u0 = u >= retStart ? -tl.pre : u;
          mini.forEach((m, i) => { const k = seg(u0, -250 + i * 420, 150 + i * 420, 'out'); m.w.style.opacity = clamp(k * 2); m.w.style.transform = `translateX(${(1 - k) * 120}px) scale(0.46)`; m.lb.style.opacity = k; m.lb.style.transform = `translateX(${(1 - k) * 60}px)`; });
          tb0.render(u0); tease.render(u0);
          rp.forEach((r, i) => {
            const ua = u - A[i + 1];
            if (ua < -tl.move - 100 && u < retStart) { /* not yet */ }
            r.tb.render(ua); r.gr(ua);
            r.paths.forEach(pa => draw(pa, seg(ua, -200, 900, 'out')));
            r.srcEl.style.opacity = seg(ua, 1500, 1900, 'out');
            if (items[i].gag === 'nation') { const pu = ua > 2600 ? Math.exp(-(ua - 2600) / 160) : 0; r.pn.style.transform = `scale(${1 + 0.035 * pu})`; r.pn.style.transformOrigin = '540px 900px'; }
            r.num.style.opacity = seg(ua, -300, 100, 'out'); r.num.style.transform = `translateY(${(1 - seg(ua, -300, 200, 'out')) * 30}px)`;
          });
          to.render(u - A[n - 1]); ask.render(u - A[n - 1]);
          minis.forEach((m, j) => m.ps.forEach(pa => draw(pa, seg(u - A[n - 1], 300 + j * 250, 1100 + j * 250, 'out'))));
        },
      };
    },
  };
})();
