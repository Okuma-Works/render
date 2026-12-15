/* pick: "which one?" in panels. An intro with two cards and a timer (the viewer commits), then one panel per option: a big drawing
   of what you get (a room to scale, a house filled to its share, a strip of coast), the figure rolling, and then THE CATCH, drawn
   on the same picture. An outro asks A or B. The kit's camera carries us from panel to panel and home again, so the reel loops.
   data: { head, intro: { title, timer }, outro: { title, ask, rows[] },
           options: [ { place, iso, box?, main?, figure, unit?, line,
                        art: { kind: "plan"|"housefill"|"coast", ... }, catch: { art: {...}, head, text, figure? } } ],
           t: { intro, slot, outro, move } } */
(function () {
  const { p, clamp, lerp, ease, el, sv, svgBox, draw, typeBlock, counter } = TRIG.u;
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3', CARD = '#F8F6F0', MUTED = '#45596B', LIFT = '#F2A083';
  const seg = (t, a, b, e) => ease[e || 'inOut'](clamp((t - a) / (b - a)));
  const PX = 1280, SW = 840, SH = 640;

  // ---- drawings: each builds into an svg SW x SH (labels as DOM in `host`) and returns { front(ua), back(ua) }
  const lab = (host, x, y, text, css) => { const e = el(host, 'mono', `position:absolute;left:${x}px;top:${y}px;font-size:28px;font-weight:650;letter-spacing:0.05em;white-space:nowrap;opacity:0;${css || ''}`, text); e.setAttribute('data-lint', ''); return e; };
  const dimH = (S, x0, x1, y, color) => sv(S, 'path', { d: `M${x0} ${y}H${x1}M${x0} ${y - 12}V${y + 12}M${x1} ${y - 12}V${y + 12}`, stroke: color || INK, 'stroke-width': 3.5, fill: 'none' });
  const dimV = (S, x, y0, y1, color) => sv(S, 'path', { d: `M${x} ${y0}V${y1}M${x - 12} ${y0}H${x + 12}M${x - 12} ${y1}H${x + 12}`, stroke: color || INK, 'stroke-width': 3.5, fill: 'none' });

  const ART = {
    // a room drawn to scale: walls, a door with its swing, a bed, a person seen from above
    plan(S, host, a) {
      const mw = a.w || 4.5, mh = a.h || 4, ppm = Math.min((SW - 150) / mw, (SH - 150) / mh), pw = mw * ppm, ph = mh * ppm, ox = (SW - pw) / 2 + 80, oy = 78;
      const dw = 0.9 * ppm, dx0 = ox + 0.7 * ppm;
      const walls = sv(S, 'path', { d: `M${ox} ${oy + ph}V${oy}H${ox + pw}V${oy + ph}H${dx0 + dw}M${dx0} ${oy + ph}H${ox}`, fill: 'none', stroke: INK, 'stroke-width': 10, 'stroke-linejoin': 'miter' });
      const swing = sv(S, 'path', { d: `M${dx0} ${oy + ph}V${oy + ph - dw}A${dw} ${dw} 0 0 1 ${dx0 + dw} ${oy + ph}`, fill: 'none', stroke: INK, 'stroke-width': 3, 'stroke-dasharray': '10 8' });
      const door = sv(S, 'path', { d: `M${dx0} ${oy + ph}V${oy + ph - dw}`, stroke: INK, 'stroke-width': 6, fill: 'none' });
      const bw = 1.6 * ppm, bh = 2.0 * ppm, bx = ox + 14, by = oy + 14;
      const bed = sv(S, 'g', { opacity: 0 });
      sv(bed, 'rect', { x: bx, y: by, width: bw, height: bh, fill: CARD, stroke: INK, 'stroke-width': 5 });
      sv(bed, 'rect', { x: bx + 10, y: by + 10, width: bw / 2 - 14, height: 0.38 * ppm, fill: 'none', stroke: INK, 'stroke-width': 3 });
      sv(bed, 'rect', { x: bx + bw / 2 + 4, y: by + 10, width: bw / 2 - 14, height: 0.38 * ppm, fill: 'none', stroke: INK, 'stroke-width': 3 });
      sv(bed, 'path', { d: `M${bx} ${by + 0.7 * ppm}H${bx + bw}`, stroke: INK, 'stroke-width': 3 });
      const px = ox + pw - 1.35 * ppm, py = oy + ph - 1.25 * ppm;
      const person = sv(S, 'g', { opacity: 0 });
      sv(person, 'ellipse', { cx: px, cy: py, rx: 0.27 * ppm, ry: 0.15 * ppm, fill: INK });
      sv(person, 'circle', { cx: px, cy: py - 0.02 * ppm, r: 0.115 * ppm, fill: LIFT, stroke: INK, 'stroke-width': 3 });
      const hT = dimH(S, ox, ox + pw, oy - 38), vT = dimV(S, ox - 40, oy, oy + ph);
      const lw = lab(host, ox + pw / 2 - 40, oy - 82, (a.w || 4.5) + ' m'), lh = lab(host, ox - 150, oy + ph / 2 - 16, (a.h || 4) + ' m');
      const lp = lab(host, px - 60, py + 0.32 * ppm, 'YOU', `color:${RED}`), lb = lab(host, bx + 10, by + bh + 12, 'BED', `color:${MUTED}`);
      // the catch: a slice of the floor, the share that goes to tax
      const share = a.slice || 0.075, sx = ox + pw * (1 - share), sw = pw * share;
      const hatch = sv(S, 'defs'); const pat = sv(hatch, 'pattern', { id: 'plh', patternUnits: 'userSpaceOnUse', width: 12, height: 12, patternTransform: 'rotate(45)' });
      sv(pat, 'rect', { width: 12, height: 12, fill: RED, 'fill-opacity': 0.18 }); sv(pat, 'path', { d: 'M0 0V12', stroke: RED, 'stroke-width': 4 });
      const sl = sv(S, 'rect', { x: sx, y: oy + 5, width: 0, height: ph - 10, fill: 'url(#plh)', stroke: RED, 'stroke-width': 5 });
      const ls = lab(host, sx + sw - 336, oy + ph + 44, a.sliceLabel || '7.5% OF THE PRICE', `color:${RED};font-size:28px`);
      const ptr = sv(S, 'path', { d: `M${sx + sw / 2} ${oy + ph + 6}V${oy + ph + 40}`, stroke: RED, 'stroke-width': 4, fill: 'none', opacity: 0 });
      return {
        front(ua) {
          draw(walls, seg(ua, 0, 900)); draw(swing, seg(ua, 800, 1200)); draw(door, seg(ua, 800, 1100));
          draw(hT, seg(ua, 900, 1300)); draw(vT, seg(ua, 1000, 1400));
          [lw, lh].forEach(e => { e.style.opacity = seg(ua, 1200, 1500); });
          bed.setAttribute('opacity', seg(ua, 1100, 1400, 'out')); lb.style.opacity = seg(ua, 1300, 1600);
          const kp = seg(ua, 1500, 1800, 'out'); person.setAttribute('opacity', kp); person.setAttribute('transform', `translate(0 ${(1 - kp) * -24})`); lp.style.opacity = seg(ua, 1800, 2100);
        },
        back(ua) { sl.setAttribute('width', sw * seg(ua, 0, 900, 'out')); ptr.setAttribute('opacity', seg(ua, 350, 500)); ls.style.opacity = seg(ua, 400, 650); },
      };
    },
    // a house in elevation, filled from the floor up to its share of the whole
    housefill(S, host, a) {
      const pct = a.pct || 0.11, bx0 = 60, bx1 = 680, by0 = 300, by1 = 590, apx = 370, apy = 90;
      const sil = `M${bx0} ${by1}V${by0}L${apx} ${apy}L${bx1} ${by0}V${by1}Z`;
      const areaBody = (bx1 - bx0) * (by1 - by0), areaRoof = (bx1 - bx0) * (by0 - apy) / 2, tot = areaBody + areaRoof;
      const h = pct * tot / (bx1 - bx0);                                            // height of the filled band (it lies in the body)
      const fill = sv(S, 'rect', { x: bx0, y: by1, width: bx1 - bx0, height: 0, fill: RED });
      const out = sv(S, 'path', { d: sil, fill: 'none', stroke: INK, 'stroke-width': 9, 'stroke-linejoin': 'round' });
      const wins = [[140, 370], [490, 370]].map(([x, y]) => sv(S, 'rect', { x, y, width: 90, height: 90, fill: 'none', stroke: INK, 'stroke-width': 5, opacity: 0 }));
      const door = sv(S, 'path', { d: `M320 ${by1}V${by1 - 130}H420V${by1}`, fill: 'none', stroke: INK, 'stroke-width': 5, opacity: 0 });
      const ground = sv(S, 'path', { d: `M20 ${by1}H760`, stroke: INK, 'stroke-width': 5, fill: 'none' });
      const brk = dimV(S, bx1 + 50, by1 - h, by1, RED); brk.setAttribute('opacity', 0);
      const l1 = lab(host, bx1 + 68 - 20, by1 - h - 58, (a.label || '11%'), `color:${RED};font-size:44px`);
      const l0 = lab(host, 60, 34, a.top || 'THE AVERAGE HOME', `color:${INK}`);
      // the catch: a stamp across the house
      const stamp = el(host, '', `position:absolute;left:40px;top:230px;width:640px;height:150px;border:10px solid ${RED};background:${PAPER};color:${RED};display:flex;align-items:center;justify-content:center;font-weight:800;font-stretch:112%;font-size:96px;letter-spacing:-0.01em;opacity:0;transform-origin:center`, a.stampText || 'OFF LIMITS');
      stamp.setAttribute('data-lint', '');
      return {
        front(ua) {
          draw(out, seg(ua, 0, 1100)); draw(ground, seg(ua, 0, 600));
          wins.forEach(w => w.setAttribute('opacity', seg(ua, 900, 1200))); door.setAttribute('opacity', seg(ua, 1000, 1300));
          const k = seg(ua, 1300, 2100, 'inOut'); fill.setAttribute('height', h * k); fill.setAttribute('y', by1 - h * k);
          brk.setAttribute('opacity', seg(ua, 1900, 2200)); l1.style.opacity = seg(ua, 2000, 2300); l0.style.opacity = seg(ua, 200, 600);
        },
        back(ua) { const ks = seg(ua, 0, 180, 'in'); stamp.style.opacity = ua >= 0 ? clamp(ks * 5) : 0; stamp.style.transform = `rotate(-6deg) scale(${lerp(1.7, 1, ks)})`; },
      };
    },
    // the coast in section: sea, beach, a house; the catch adds who holds what, and for how long
    coast(S, host, a) {
      const wav = sv(S, 'path', { d: 'M0 330Q40 310 80 330T160 330T240 330T320 330', fill: 'none', stroke: INK, 'stroke-width': 5 });
      const sea = sv(S, 'rect', { x: 0, y: 330, width: 330, height: 260, fill: '#CFE0E0', opacity: 0 });
      const land = sv(S, 'path', { d: 'M330 330L480 360H840V590H330Z', fill: CARD, stroke: INK, 'stroke-width': 6, 'stroke-linejoin': 'round' });
      const bed = sv(S, 'path', { d: 'M0 590H330', stroke: INK, 'stroke-width': 6, fill: 'none' });
      const hx = 520, hy = 360;
      const house = sv(S, 'path', { d: `M${hx} ${hy}V${hy - 150}H${hx + 200}V${hy}M${hx - 20} ${hy - 144}L${hx + 100} ${hy - 240}L${hx + 220} ${hy - 144}`, fill: 'none', stroke: INK, 'stroke-width': 8, 'stroke-linejoin': 'round' });
      const win = sv(S, 'rect', { x: hx + 130, y: hy - 110, width: 44, height: 44, fill: LIFT, stroke: INK, 'stroke-width': 4, opacity: 0 });
      const ftag = lab(host, 470, hy + 26, a.frontTag || '', `color:${INK}`);
      const col = a.holderColor || RED;
      const holder = el(host, '', `position:absolute;left:${hx - 166}px;top:20px;width:480px;white-space:nowrap;border:6px solid ${col};background:${PAPER};padding:8px 12px;font-weight:700;font-size:38px;line-height:1.05;text-align:center;color:${col};opacity:0`, a.holder || '');
      holder.setAttribute('data-lint', '');
      const arrow = sv(S, 'path', { d: `M${hx + 100} 110V${hy - 250}`, stroke: col, 'stroke-width': 7, fill: 'none', opacity: 0 });
      const bar = sv(S, 'rect', { x: 362, y: 512, width: 0, height: 34, fill: RED, opacity: 0 });
      const barl = lab(host, 362, 462, a.bar || '', `color:${RED};font-size:30px`);
      const tag = lab(host, 362, 552, a.tag || '', `color:${MUTED};font-size:26px`);
      return {
        front(ua) {
          draw(wav, seg(ua, 0, 700)); sea.setAttribute('opacity', 0.85 * seg(ua, 200, 700)); draw(land, seg(ua, 0, 900)); draw(bed, seg(ua, 0, 700)); draw(house, seg(ua, 700, 1500)); win.setAttribute('opacity', seg(ua, 1400, 1600)); ftag.style.opacity = seg(ua, 1500, 1800);
        },
        back(ua) {
          holder.style.opacity = seg(ua, 0, 300); arrow.setAttribute('opacity', seg(ua, 100, 300)); draw(arrow, seg(ua, 100, 700));
          bar.setAttribute('opacity', ua > 500 ? 1 : 0); bar.setAttribute('width', (a.barW || 600) * seg(ua, 500, 1500)); barl.style.opacity = seg(ua, 500, 800); tag.style.opacity = seg(ua, 1400, 1800);
        },
      };
    },
  };

  TRIG.scenes.pick = {
    build(root, d, ctx) {
      const D = d.__dur, W = d.__world, O = d.options, n = O.length + 2;
      const tl = Object.assign({ intro: 4400, slot: 5400, outro: 3400, pre: 700, move: 520 }, d.t || {});
      const A = [0]; for (let i = 1; i < n; i++) A.push(A[i - 1] + (i === 1 ? tl.intro : i - 1 <= O.length ? tl.slot : tl.outro));
      const retStart = A[n - 1] + tl.outro;
      const need = retStart + tl.move + tl.pre;
      if (Math.abs(need - D) > 200) TRIG.warn(`pick: the timeline needs about ${need} ms but the scene lasts ${D} ms`);
      const cues = [];
      const cue = (t, type, text) => cues.push({ t, type, event: type + (text ? ': ' + text : '') });
      const strip = el(root, 'abs', 'left:0;top:0;width:1080px;height:1920px');
      const mk = i => el(strip, 'abs', `left:${i * PX}px;top:0;width:1080px;height:1920px`);

      // ---- panel 0: the question, two cards, the clock
      const p0 = mk(0), I = d.intro;
      const tb0 = typeBlock(p0, { markup: I.title, left: 80, top: 318, size: 96, lh: 0.97, fitW: 840, maxSize: 100, minSize: 56, present: true, underline: true, ulAt: 600 });
      tb0.box.setAttribute('data-hero', '');
      const cardsEl = O.map((o, i) => {
        const y = 640 + i * 380, box = el(p0, '', `position:absolute;left:80px;top:${y}px;width:840px;height:350px;border:3.5px solid ${INK};background:${CARD}`);
        const badge = el(box, '', `position:absolute;left:22px;top:20px;width:56px;height:56px;background:${INK};color:${PAPER};display:flex;align-items:center;justify-content:center`, `<span class="mono" style="font-size:34px;font-weight:700">${'AB'[i]}</span>`);
        const place = el(box, '', `position:absolute;left:96px;top:22px;font-weight:680;font-size:50px;letter-spacing:-0.02em;line-height:54px;white-space:nowrap;color:${INK};opacity:0`, o.place);
        place.setAttribute('data-lint', ''); place.setAttribute('data-overlap-ok', '');
        const fig = counter(box, { text: o.figure, left: 24, top: 110, size: 190, color: INK, unit: o.unit, unitColor: INK, stretch: 100, weight: 420, locks: [0, 520, 700, 880].slice(0, o.figure.replace(/\D/g, '').length), staticsPresent: true, ls: -0.03 });
        fig.box.setAttribute('data-overlap-ok', ''); fig.box.style.opacity = 0;
        const OB = { w: 300, h: 300 }, ol = TRIG.reach.outline(W, { iso: o.iso, box: o.box, main: o.main || 1500 }, OB.w, OB.h, 6);
        const os = svgBox(box, `left:500px;top:20px`, OB.w, OB.h);
        const paths = ol.ringPaths.map(dd => sv(os, 'path', { d: dd, fill: RED, 'fill-opacity': 0.14, stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' }));
        cue(300 + i * 500, 'line-draw', o.place + ' outline'); cue(700 + i * 500, 'counter-roll', o.place); cue(700 + i * 500 + 880, 'counter-landing', o.figure);
        return { box, place, fig, paths, i };
      });
      const TY = 1450, tm = svgBox(p0, 'left:0;top:0', 1080, 1920);
      sv(tm, 'path', { d: `M80 ${TY}H920`, stroke: INK, 'stroke-width': 3, 'stroke-opacity': 0.35, fill: 'none' });
      let td = ''; for (let x = 80; x <= 920; x += 70) td += `M${x} ${TY - 12}V${TY + 12}`;
      const ticks = sv(tm, 'path', { d: td, stroke: INK, 'stroke-width': 3, fill: 'none', opacity: 0 });
      const tfill = sv(tm, 'path', { d: `M80 ${TY}H920`, stroke: RED, 'stroke-width': 9, fill: 'none', opacity: 0 });
      const tpen = sv(tm, 'circle', { r: 9, fill: RED, opacity: 0 });
      const tlab = el(p0, 'mono', `position:absolute;left:80px;top:${TY + 30}px;font-size:30px;font-weight:650;letter-spacing:0.08em;color:${RED};opacity:0`, (I.timer && I.timer.label) || 'PICK A OR B');
      tlab.setAttribute('data-lint', '');
      const T0 = 1500, T1 = tl.intro - 700;
      for (let q = 1; q <= 3; q++) cue(T0 + (T1 - T0) * q / 3, 'tick', 'clock');

      // ---- one panel per option
      const heroes = O.map((o, i) => {
        const pn = mk(i + 1);
        const badge = el(pn, '', `position:absolute;left:80px;top:326px;width:84px;height:84px;background:${INK};color:${PAPER};display:flex;align-items:center;justify-content:center;opacity:0`, `<span class="mono" style="font-size:52px;font-weight:700">${'AB'[i]}</span>`);
        const place = el(pn, '', `position:absolute;left:190px;top:324px;font-weight:680;font-size:84px;letter-spacing:-0.025em;line-height:88px;white-space:nowrap;color:${INK};opacity:0`, o.place);
        place.setAttribute('data-lint', ''); place.setAttribute('data-hero', '');
        const host = el(pn, '', `position:absolute;left:80px;top:450px;width:${SW}px;height:${SH}px`);
        const S = svgBox(host, 'left:0;top:0;overflow:visible', SW, SH);
        const art = ART[o.art.kind](S, host, Object.assign({}, o.art, o.catch.art || {}));
        // front block: the figure; back block: the catch
        const fig = counter(pn, { text: o.figure, left: 80, top: 1130, size: 210, color: INK, unit: o.unit, unitColor: INK, unitScale: 0.3, stretch: 100, weight: 420, locks: [0, 520, 700, 880].slice(0, o.figure.replace(/\D/g, '').length), staticsPresent: true, ls: -0.03, fitW: 840 });
        fig.box.setAttribute('data-overlap-ok', ''); fig.box.style.opacity = 0;
        const line = el(pn, '', `position:absolute;left:80px;top:1370px;width:840px;font-weight:560;font-size:46px;line-height:1.08;letter-spacing:-0.01em;color:${MUTED};opacity:0`, o.line);
        line.setAttribute('data-lint', '');
        const ch = o.catch;
        const chHead = el(pn, '', `position:absolute;left:80px;top:1150px;width:840px;font-weight:700;font-size:84px;line-height:1;letter-spacing:-0.025em;color:${RED};opacity:0;white-space:nowrap`, ch.head);
        chHead.setAttribute('data-lint', '');
        { const w = chHead.scrollWidth; if (w > 830) chHead.style.fontSize = (84 * 820 / w) + 'px'; }
        const chText = el(pn, '', `position:absolute;left:80px;top:1290px;width:840px;font-weight:560;font-size:48px;line-height:1.08;letter-spacing:-0.01em;color:${INK};opacity:0`, ch.text);
        chText.setAttribute('data-lint', '');
        const catchAt = tl.catchAt || 3200;
        cue(A[i + 1] - tl.move + 300, 'camera-move', 'to ' + o.place);
        cue(A[i + 1] + 300, 'line-draw', o.place + ' drawn'); cue(A[i + 1] + 1300, 'counter-roll', o.figure); cue(A[i + 1] + 1300 + fig.lockEnd, 'counter-landing', o.figure);
        cue(A[i + 1] + catchAt + 100, o.art.kind === 'housefill' ? 'stamp' : 'slice', 'the catch');
        return { pn, badge, place, art, fig, line, chHead, chText, catchAt };
      });

      // ---- the last panel: A or B?
      const po = mk(n - 1), Ou = d.outro;
      const to = typeBlock(po, { markup: Ou.title, left: 80, top: 330, size: 220, lh: 0.95, fitW: 840, maxSize: 240, minSize: 100, present: false, at: 500, underline: true, ulAt: 1200 });
      const rows = Ou.rows.map((r, j) => { const e = el(po, '', `position:absolute;left:80px;top:${860 + j * 150}px;width:840px;font-weight:620;font-size:52px;line-height:1.08;letter-spacing:-0.012em;color:${INK};opacity:0`, `<span class="mono" style="color:${RED};font-weight:700;margin-right:18px">${'AB'[j]}</span>${r}`); e.setAttribute('data-lint', ''); return e; });
      const ask = typeBlock(po, { markup: Ou.ask, left: 80, top: 1240, size: 80, lh: 1.02, fitW: 840, maxSize: 90, minSize: 50, present: false, at: 1700, underline: true, ulAt: 2300, cls: 'h' });
      cue(A[n - 1] - tl.move + 300, 'camera-move', 'to the question'); cue(retStart + 200, 'camera-move', 'back to the cards');

      const camX = u => {
        let x = 0, z = 1;
        for (let i = 1; i < n; i++) { const e = seg(u, A[i] - tl.move, A[i]); x += e * PX; if (e > 0 && e < 1) z = 1 - 0.07 * Math.sin(Math.PI * e); }
        const er = seg(u, retStart, retStart + tl.move);
        if (er > 0) { x = lerp((n - 1) * PX, n * PX, er); if (er < 1) z = 1 - 0.07 * Math.sin(Math.PI * er); }
        return { x, z };
      };
      return {
        cues,
        render(t0) {
          const u = t0 >= D - tl.pre ? t0 - D : t0;
          const { x, z } = camX(u);
          const wrapT = u >= retStart ? n * PX : 0;
          p0.style.left = wrapT + 'px';
          strip.style.transformOrigin = '0 0'; strip.style.transform = `translate(540px,960px) scale(${z}) translate(${-(x + 540)}px,-960px)`;
          const vis = i => Math.abs(i * PX + (i === 0 ? wrapT : 0) - x) < 1200;
          p0.style.display = vis(0) ? 'block' : 'none'; heroes.forEach((h, i) => { h.pn.style.display = vis(i + 1) ? 'block' : 'none'; }); po.style.display = vis(n - 1) ? 'block' : 'none';
          // panel 0: the lead-in state is held while the camera comes home
          const u0 = u >= retStart ? -tl.pre : u;
          tb0.render(u0);
          cardsEl.forEach(c => {
            const a = 200 + c.i * 500, k = seg(u0, a, a + 700, 'out');
            c.place.style.opacity = k; c.place.style.transform = `translateY(${(1 - k) * 14}px)`;
            c.paths.forEach(pa => draw(pa, seg(u0, a, a + 1100, 'out')));
            c.fig.box.style.opacity = seg(u0, a + 400, a + 600, 'out'); c.fig.render(u0, a + 500);
          });
          const tin = seg(u0, T0 - 300, T0, 'out'), tk = seg(u0, T0, T1, 'linear'), tv = tin * (1 - seg(u0, T1, T1 + 250));
          ticks.setAttribute('opacity', tv); tfill.setAttribute('opacity', tv); tlab.style.opacity = tv;
          const hx = lerp(920, 80, tk); tfill.setAttribute('d', `M80 ${TY}H${hx}`); tpen.setAttribute('cx', hx); tpen.setAttribute('cy', TY); tpen.setAttribute('opacity', tv * (tk < 1 ? 1 : 0));
          heroes.forEach((h, i) => {
            const ua = u - A[i + 1], kin = seg(ua, -200, 300, 'out'), sw = seg(ua, h.catchAt - 250, h.catchAt - 20, 'in'), sc = seg(ua, h.catchAt + 30, h.catchAt + 330, 'out');
            h.badge.style.opacity = kin; h.place.style.opacity = kin; h.place.style.transform = `translateX(${(1 - kin) * 40}px)`;
            h.art.front(ua); h.art.back(ua - h.catchAt);
            const fv = seg(ua, 1200, 1450, 'out') * (1 - sw);
            h.fig.box.style.opacity = fv; h.fig.box.style.transform = `translateY(${(1 - fv) * 30}px)`; h.fig.render(ua, 1300);
            h.line.style.opacity = seg(ua, 2000, 2400, 'out') * (1 - sw);
            h.chHead.style.opacity = sc; h.chHead.style.transform = `translateY(${(1 - sc) * 30}px)`;
            h.chText.style.opacity = seg(ua, h.catchAt + 300, h.catchAt + 700, 'out'); h.chText.style.transform = `translateY(${(1 - parseFloat(h.chText.style.opacity)) * 20}px)`;
          });
          const uo = u - A[n - 1];
          to.render(uo); ask.render(uo);
          rows.forEach((r, j) => { const k = seg(uo, 900 + j * 350, 1300 + j * 350, 'out'); r.style.opacity = k; r.style.transform = `translateY(${(1 - k) * 20}px)`; });
        },
      };
    },
  };
})();
