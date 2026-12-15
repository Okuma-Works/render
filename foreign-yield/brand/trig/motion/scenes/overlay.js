/* overlay: true size. Country A is lifted off its own map, carried across the sheet to region B and laid over it at the SAME
   scale in real kilometres (each shape on an equal-area projection centred on itself, brand/trig/motion/aea.js), so the
   viewer sees how big it really is. The reel loops: the last frame is the pre-roll of the first.
   data: { texts: [{ text, at, out }]            the headline slot, words rise in and out (first one is on screen at t = 0)
           shape: { iso|isos, box?, label }, over: { iso|isos, box?, label, focus?, at?, nudge?, fit?, measure? },
           rotate (deg, clockwise), measure: { from, to, text }   from/to = {lat,lon} or "auto" (farthest pair),
           the km figure is COMPUTED by great-circle distance, never typed;  text: "{km} km" template
           zoom: { at:{lat,lon}, label, z, t:[ms,ms], back:[ms,ms] }   optional push-in on one place of A
           sources: [{n,text}], sourceAt, sourceOut, hold, t: { overrides of the timeline } }
   Timeline (ms, scene time u; the last `pre` ms are the lead-in of frame one):
     lift, carry, anchorLine (B's measure line), land, measure (A's measure line), ret (return flight starts). */
(function () {
  const { p, clamp, lerp, ease, el, sv, svgBox, draw, typeBlock, counter, rail } = TRIG.u;
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3', LAND = '#F4F2EB', SEA = '#CFE0E0', MUTED = '#45596B';
  const WIN = { x: 80, y: 676, w: 920, h: 700 };
  const seg = (t, a, b, e) => ease[e || 'inOut'](clamp((t - a) / (b - a)));
  const mod = (a, n) => ((a % n) + n) % n;
  let uid = 0;

  TRIG.scenes.overlay = {
    build(root, d, ctx) {
      const W = d.__world, D = d.__dur, id = 'ov' + (++uid);
      if (!W) throw new Error('overlay needs data.__world (build.js adds it)');
      const tl = Object.assign({ pre: 700, lift: [0, 800], carry: [700, 2500], anchorLine: [2800, 3700], land: [4400, 5200], measure: [5400, 7000], ret: 15000 }, d.t || {});
      const R0 = tl.ret, retLift = [R0, R0 + 600], retCarry = [R0 + 450, R0 + 2200], retLand = [R0 + 1900, R0 + 2500];
      const need = R0 + 2500 + tl.pre;
      if (Math.abs(need - D) > 120) TRIG.warn(`overlay: the timeline needs ${need} ms but the scene lasts ${D} ms: set the scene's end to ${need}`);
      const L = AEA.overlay(d, W, { w: WIN.w, h: WIN.h });
      const k = L.k, A = L.A, B = L.B, GAP = WIN.w + 760;
      const cues = [];
      const cue = (t, type, text) => cues.push({ t, type, event: type + (text ? ': ' + text : '') });

      // ---- the window: sea, paper marks that move slower than the map (parallax), the plane
      const win = el(root, 'abs', `left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WIN.h}px;overflow:hidden;background:${SEA}`);
      const S = svgBox(win, 'left:0;top:0;overflow:hidden', WIN.w, WIN.h);
      const defs = sv(S, 'defs');
      const hatch = sv(defs, 'pattern', { id: id + 'h', patternUnits: 'userSpaceOnUse', width: 12, height: 12, patternTransform: 'rotate(45)' });
      sv(hatch, 'path', { d: 'M0 0V12', stroke: INK, 'stroke-width': 2.2, 'stroke-opacity': 0.4 });
      const marks = sv(S, 'path', { d: '', stroke: INK, 'stroke-width': 2, 'stroke-opacity': 0.3, fill: 'none' });
      const plane = sv(S, 'g', {});
      const home = sv(plane, 'g', {}), away = sv(plane, 'g', { transform: `translate(${GAP} 0)` });
      const km2px = (rings, off) => AEA.pathOf(rings, k, off[0], off[1]);
      // home: neighbours, A's own land, its footprint once it has left
      const hCtx = sv(home, 'path', { d: km2px(L.homeCtx, A.off), fill: LAND, stroke: INK, 'stroke-opacity': 0.55, 'stroke-linejoin': 'round' });
      const hLand = sv(home, 'path', { d: km2px(A.km, A.off), fill: LAND, stroke: INK, 'stroke-opacity': 0.8, 'stroke-linejoin': 'round' });
      const foot = sv(home, 'g', { opacity: 0 });
      const footFill = sv(foot, 'path', { d: km2px(A.km, A.off), fill: `url(#${id}h)`, stroke: 'none' });
      const footLine = sv(foot, 'path', { d: km2px(A.km, A.off), fill: 'none', stroke: INK, 'stroke-linejoin': 'round' });
      // away: neighbours, region B (outlined hard)
      const aCtx = sv(away, 'path', { d: km2px(L.awayCtx, L.view), fill: LAND, stroke: INK, 'stroke-opacity': 0.55, 'stroke-linejoin': 'round' });
      const bLand = sv(away, 'path', { d: km2px(B.km, L.view), fill: '#FAF8F2', stroke: INK, 'stroke-linejoin': 'round' });
      const gM = sv(plane, 'g', {});                                     // measure lines, in plane coordinates
      // A: a group carried and turned as one
      const aG = sv(plane, 'g', {});
      const hx = sv(defs, 'pattern', { id: id + 'x', patternUnits: 'userSpaceOnUse', width: 14, height: 14, patternTransform: 'rotate(45)' });
      const hxLine = sv(hx, 'path', { d: 'M0 0V14', stroke: INK, 'stroke-width': 3 });
      const aPath = sv(aG, 'path', { d: AEA.pathOf(A.km, k, 0, 0), fill: RED, 'fill-opacity': 0.16, stroke: RED, 'stroke-linejoin': 'round' });
      const aHatch = sv(aG, 'path', { d: AEA.pathOf(A.km, k, 0, 0), fill: `url(#${id}x)`, stroke: 'none', opacity: 0 });
      const ring = sv(plane, 'circle', { fill: 'none', stroke: RED, opacity: 0 });
      const ping = sv(plane, 'circle', { fill: 'none', stroke: RED, opacity: 0 });
      const crossH = sv(plane, 'path', { stroke: RED, fill: 'none', opacity: 0 });
      const neat = svgBox(root, 'left:0;top:0;z-index:3', 1080, 1920);
      sv(neat, 'path', { d: `M${WIN.x} ${WIN.y}H${WIN.x + WIN.w}V${WIN.y + WIN.h}H${WIN.x}Z`, fill: 'none', stroke: INK, 'stroke-width': 3.5 });

      // ---- geometry of the placed shape in plane px
      const hp = (q, off) => [(q[0] - off[0]) * k, (q[1] - off[1]) * k];
      const fin = [GAP + (L.T[0] + L.rot(A.off, L.th)[0] - L.view[0]) * k, (L.T[1] + L.rot(A.off, L.th)[1] - L.view[1]) * k];   // where A's box middle lands
      const thDeg = L.th * 180 / Math.PI;
      const placed = q => { const r = L.rot([q[0] - A.off[0], q[1] - A.off[1]], L.th); return [fin[0] + r[0] * k, fin[1] + r[1] * k]; };   // a point of A (km from A's centre) once landed, plane px
      const bPlane = q => [GAP + (q[0] - L.view[0]) * k, (q[1] - L.view[1]) * k];
      const pulses = d.pulse && A.meas ? [placed(L.pa(...A.meas.from)), placed(L.pa(...A.meas.to))].map(q => ({ q, el: sv(plane, 'circle', { cx: q[0], cy: q[1], fill: 'none', stroke: RED, opacity: 0 }) })) : [];
      const halfH = (A.box[3] - A.box[1]) / 2 * k;

      // ---- dimension lines: extension lines, a ruled line with end bars, a pen dot at its head
      function dimension(P, Q, side, color, label, off, tick) {
        let [x1, y1] = P, [x2, y2] = Q;
        if (x2 < x1) { [x1, y1, x2, y2] = [x2, y2, x1, y1]; }
        const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len, nx = -uy * side, ny = ux * side;
        off = off || 52; const a = [x1 + nx * off, y1 + ny * off], b = [x2 + nx * off, y2 + ny * off];
        const g = sv(gM, 'g', { opacity: 0 });
        const ext = sv(g, 'path', { d: `M${x1} ${y1}L${a[0]} ${a[1]}M${x2} ${y2}L${b[0]} ${b[1]}`, stroke: color, fill: 'none', 'stroke-opacity': 0.8 });
        const main = sv(g, 'path', { d: `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`, stroke: color, fill: 'none', 'stroke-linecap': 'butt' });
        const tk = tick || 22, bar = (c) => `M${c[0] - ny * tk} ${c[1] + nx * tk}L${c[0] + ny * tk} ${c[1] - nx * tk}`;
        const bars = sv(g, 'path', { d: bar(a) + bar(b), stroke: color, fill: 'none' });
        const dot = sv(g, 'circle', { fill: color, opacity: 0 });
        return { g, ext, main, bars, dot, a, b, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], len: Math.hypot(b[0] - a[0], b[1] - a[1]), label };
      }
      const wid = (m, z) => { m.ext.setAttribute('stroke-width', 2 / z); m.main.setAttribute('stroke-width', 4.5 / z); m.bars.setAttribute('stroke-width', 4.5 / z); m.dot.setAttribute('r', 8 / z); };
      function dimDraw(m, kk) {
        m.g.setAttribute('opacity', kk > 0 ? 1 : 0);
        draw(m.ext, clamp(kk * 6));
        const mk = clamp((kk - 0.12) / 0.88);
        draw(m.main, ease.inOut(mk));
        m.bars.setAttribute('opacity', mk > 0.02 ? 1 : 0);
        const hx = lerp(m.a[0], m.b[0], ease.inOut(mk)), hy = lerp(m.a[1], m.b[1], ease.inOut(mk));
        m.dot.setAttribute('cx', hx); m.dot.setAttribute('cy', hy); m.dot.setAttribute('opacity', mk > 0 && mk < 1 ? 1 : 0);
      }
      const mA = A.meas ? dimension(placed(L.pa(...A.meas.from)), placed(L.pa(...A.meas.to)), -1, RED) : null;
      const mB = B.meas ? dimension(bPlane(L.pb(...B.meas.from)), bPlane(L.pb(...B.meas.to)), 1, INK) : null;
      const kmA = A.meas ? AEA.round10(A.meas.km) : 0, kmB = B.meas ? AEA.round10(B.meas.km) : 0;
      const miOf = n => AEA.round10(n * L.km2mi);

      // ---- zoom target (a place of A, e.g. Bali): the ring that contains the point, measured west to east between its own extremes
      let zm = null;
      if (d.zoom) {
        const zz = d.zoom, c0 = [zz.at.lon, zz.at.lat];
        const inside = (r, q) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a1 = r[i], b1 = r[j]; if ((a1[1] > q[1]) !== (b1[1] > q[1]) && q[0] < (b1[0] - a1[0]) * (q[1] - a1[1]) / (b1[1] - a1[1]) + a1[0]) c = !c; } return c; };
        let ringLL = A.rings.find(r => inside(r, c0));
        if (!ringLL) { let best = null; A.rings.forEach(r => { const dd = AEA.gc(AEA.ringCentre(r), c0); if (!best || dd < best.d) best = { d: dd, r }; }); ringLL = best.r; }
        const west = ringLL.reduce((a1, q) => (q[0] < a1[0] ? q : a1)), east = ringLL.reduce((a1, q) => (q[0] > a1[0] ? q : a1));
        const km = AEA.gc(west, east);
        const ctr = placed(L.pa(...AEA.ringCentre(ringLL)));
        const dm = dimension(placed(L.pa(...west)), placed(L.pa(...east)), 1, INK, null, 6, 4.5);
        const pts = ringLL.map(q => placed(L.pa(...q)));
        const hl = sv(plane, 'path', { d: 'M' + pts.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + 'Z', fill: 'none', stroke: INK, 'stroke-linejoin': 'round', opacity: 0 });
        zm = { z: zz.z || 9, ctr, km: AEA.round10(km), dm, hl, t: zz.t, back: zz.back, label: zz.label || 'Place' };
        cues.push({ t: zz.t[0], type: 'camera-move', event: 'camera-move: push in to ' + zm.label });
        cues.push({ t: zz.t[0] + 900, type: 'line-draw', event: 'line-draw: ' + zm.label + ' length' });
      }
      zm && (zm.dm.g.setAttribute('opacity', 0));

      // ---- labels (flat plates, so no map line runs behind a word)
      function plate(name, color, fig) {
        const e = el(root, 'abs', `left:0;top:0;background:${PAPER};border:2.5px solid ${INK};padding:8px 13px 9px;white-space:nowrap;opacity:0;z-index:4;will-change:transform`,
          `<div data-lint style="font-weight:680;font-size:38px;letter-spacing:-0.015em;line-height:1;color:${INK}">${name}</div>` +
          (fig ? `<div class="mono" data-lint style="font-size:27px;letter-spacing:0.03em;color:${color};font-weight:650;margin-top:6px;line-height:1.1">&nbsp;</div>` : ''));
        e.setAttribute('data-overlap-ok', '');
        win.appendChild(e);
        return { e, fig: e.querySelector('.mono') };
      }
      const labA = plate(d.shape.label || A.name, RED, true), labB = plate(d.over.label || B.name, INK, !!B.meas), labZ = zm ? plate(zm.label, INK, true) : null;
      const figText = (m, km) => (m && m.text ? m.text : '{km} km · {mi} mi').replace('{km}', AEA.fmt(km)).replace('{mi}', AEA.fmt(miOf(km))).toUpperCase();
      if (labA.fig) labA.fig.textContent = figText(d.measure, kmA);
      if (labB.fig && B.meas) labB.fig.textContent = figText(d.over.measure, kmB);
      if (labZ) labZ.fig.textContent = figText({ text: '{km} km' }, zm.km) + ' WIDE';

      // ---- scale bar: recomputed as the camera moves
      const sb = el(root, 'abs', `left:${d.scalePos === 'bl' ? WIN.x + 16 : WIN.x + WIN.w - 316}px;top:${d.scalePos === 'bl' ? WIN.y + WIN.h - 140 : WIN.y + 16}px;width:300px;height:124px;background:${PAPER};border:2.5px solid ${INK};z-index:4`);
      sb.setAttribute('data-overlap-ok', '');
      const sbS = svgBox(sb, 'left:0;top:0', 300, 124);
      const barKm = sv(sbS, 'path', { d: '', stroke: INK, 'stroke-width': 3, fill: 'none' });
      const barMi = sv(sbS, 'path', { d: '', stroke: RED, 'stroke-width': 3, fill: 'none' });
      const lblKm = el(sb, 'mono', 'position:absolute;left:16px;top:6px;font-size:27px;color:#14304A;white-space:nowrap', '');
      const lblMi = el(sb, 'mono', 'position:absolute;left:16px;top:64px;font-size:27px;color:#C8401E;white-space:nowrap', '');
      function scaleBar(z) {
        const ppk = k * z;
        const nice = (px, lo, hi) => { for (let e = -2; e < 7; e++) for (const m of [1, 2, 5]) { const v = m * Math.pow(10, e); if (v * px >= lo) return v; } return 1; };
        const vk = nice(ppk, 90, 230), vm = nice(ppk / L.km2mi, 90, 230);
        const wk = vk * ppk, wm = vm * ppk / L.km2mi;
        barKm.setAttribute('d', `M16 48H${16 + wk}M16 41V55M${16 + wk} 41V55M${16 + wk / 2} 44V52`);
        barMi.setAttribute('d', `M16 108H${16 + wm}M16 101V115M${16 + wm} 101V115M${16 + wm / 2} 104V112`);
        lblKm.textContent = '0 – ' + AEA.fmt(vk) + ' km'; lblMi.textContent = '0 – ' + AEA.fmt(vm) + ' mi';
      }

      const st = TRIG.reach.stages(root, d.texts, { top: 318, size: 112, maxSize: 118 });

      // ---- counters: the anchor's figure, then A's rolling in over it
      const ctrAt = (txt, color, size, locks, unit) => counter(root, { text: txt, left: 80, top: 1408, size, fitW: 600, fillW: false, color, unit: unit != null ? unit : ' km', unitColor: color, stretch: 100, weight: 420, locks, staticsPresent: true, ls: -0.03, z: 2 });
      const cB = mB ? ctrAt(AEA.fmt(kmB), INK, 168, [0, 700, 850, 1000].slice(0, AEA.fmt(kmB).replace(/\D/g, '').length)) : null;
      const cA = mA ? ctrAt(AEA.fmt(kmA), RED, 168, [0, 700, 850, 1000].slice(0, AEA.fmt(kmA).replace(/\D/g, '').length)) : null;
      [cB, cA].forEach(c => c && (c.box.style.opacity = 0, c.box.style.transformOrigin = 'left bottom'));
      if (cB) { cues.push({ t: tl.anchorLine[0] + 150, type: 'counter-roll', event: 'counter-roll: ' + (d.over.label || 'region') }); cues.push({ t: tl.anchorLine[0] + 150 + cB.lockEnd, type: 'counter-landing', event: 'counter-landing: ' + AEA.fmt(kmB) }); }
      if (cA) { cues.push({ t: tl.measure[0] + 100, type: 'counter-roll', event: 'counter-roll: ' + (d.shape.label || 'shape') }); cues.push({ t: tl.measure[0] + 100 + cA.lockEnd, type: 'counter-landing', event: 'counter-landing: ' + AEA.fmt(kmA) }); }
      const cZ = zm ? ctrAt(AEA.fmt(zm.km), RED, 168, [0, 700, 850, 1000].slice(0, AEA.fmt(zm.km).replace(/\D/g, '').length)) : null;
      if (cZ) { cZ.box.style.opacity = 0; cues.push({ t: zm.t[0] + 1050, type: 'counter-roll', event: 'counter-roll: ' + zm.label }); cues.push({ t: zm.t[0] + 1050 + cZ.lockEnd, type: 'counter-landing', event: 'counter-landing: ' + AEA.fmt(zm.km) }); }
      const cT = d.twist ? ctrAt(d.twist.text, RED, 190, [0, 700, 850, 1000].slice(0, d.twist.text.replace(/\D/g, '').length), d.twist.unit) : null;
      if (cT) { cT.box.style.opacity = 0; cues.push({ t: d.twist.at + 100, type: 'counter-roll', event: 'counter-roll: ' + d.twist.text }); cues.push({ t: d.twist.at + 100 + cT.lockEnd, type: 'counter-landing', event: 'counter-landing: ' + d.twist.text }); }
      // real towns, plotted where they are on the region
      const towns = (d.towns || []).map(tw => {
        const q = bPlane(L.pb(tw.lon, tw.lat)), tri = sv(plane, 'path', { d: 'M0 -15L13 8H-13Z', fill: PAPER, stroke: INK, opacity: 0 }), dot = sv(plane, 'circle', { r: 3.8, fill: RED, opacity: 0 });
        return { q, tri, dot, lab: plate(tw.name, INK, false), at: tw.at != null ? tw.at : tl.land[1] + 300 };
      });
      // a drawn bar for what you CAN hold (a lease in years, with its renewal)
      let ls = null;
      if (d.lease) {
        const LY = 1462, lz = svgBox(root, 'left:0;top:0;z-index:2', 1080, 1920), yrs = d.lease.years || 30, PXY = 600 / yrs;
        const solid = sv(lz, 'rect', { x: 80, y: LY, width: 0, height: 38, fill: INK });
        const ext = sv(lz, 'rect', { x: 80 + 600 + 4, y: LY + 2, width: 232, height: 34, fill: 'none', stroke: INK, 'stroke-width': 4, 'stroke-dasharray': '14 10', opacity: 0 });
        let td = ''; for (let q = 0; q <= yrs; q += 5) td += `M${80 + q * PXY} ${LY - 12}V${LY + 50}`;
        const ticks = sv(lz, 'path', { d: td, stroke: RED, 'stroke-width': 4, fill: 'none', opacity: 0 });
        const l1 = el(root, 'mono', `position:absolute;left:80px;top:${LY - 52}px;font-size:30px;font-weight:700;letter-spacing:0.06em;color:${INK};white-space:nowrap;opacity:0`, d.lease.label);
        const l2 = el(root, 'mono', `position:absolute;left:${80 + 600 + 14}px;top:${LY - 52}px;font-size:28px;font-weight:700;letter-spacing:0.06em;color:${RED};white-space:nowrap;opacity:0`, d.lease.renew || 'RENEWABLE');
        l1.setAttribute('data-lint', ''); l2.setAttribute('data-lint', '');
        ls = { solid, ext, ticks, l1, l2, at: d.lease.at, out: d.lease.out, PXY, yrs };
        for (let q = 1; q <= 6; q++) cues.push({ t: ls.at + 1300 * q / 6, type: 'tick', event: 'tick: lease year ' + q * 5 });
      }
      const src = d.sources ? rail(root, d.sources, 1522) : null;

      cue(tl.lift[0] + 120, 'lift', (d.shape.label || 'shape') + ' leaves its map');
      cue(tl.carry[0] + 80, 'camera-move', 'carried across the sheet');
      if (mB) { cue(tl.anchorLine[0], 'line-draw', 'ruled line across ' + (d.over.label || 'region')); cue(tl.anchorLine[1], 'tick', 'line closes'); }
      cue(tl.land[1] - 60, 'land', (d.shape.label || 'shape') + ' lands');
      if (mA) { cue(tl.measure[0], 'line-draw', 'its own line'); cue(tl.measure[1], 'tick', 'line closes'); }
      if (d.hatch) cue(d.hatch[0] + 100, 'stamp', 'freehold: hatched');
      (d.pulse || []).forEach(t1 => cue(t1, 'tick', 'it sticks out past the coast'));
      cue(R0 + 120, 'lift', 'lifts again');
      cue(R0 + 600, 'camera-move', 'flies home');
      cue(retLand[1] - 60, 'land', 'back home');
      cue(D - 120, 'lock', 'frame one');

      // ---- per frame
      return {
        cues,
        render(t0) {
          const u = t0 >= D - tl.pre ? t0 - D : t0;                    // the last `pre` ms play before frame one
          const up1 = seg(u, tl.lift[0], tl.lift[1], 'out'), dn1 = seg(u, tl.land[0], tl.land[1], 'in');
          const up2 = seg(u, retLift[0], retLift[1], 'out'), dn2 = seg(u, retLand[0], retLand[1], 'in');
          const dip = (u0, u1, uu) => -0.2 * Math.sin(Math.PI * clamp((uu - u0) / ((u1 - u0) * 0.3)));     // a small crouch before each lift
          const lf = up1 * (1 - dn1) + up2 * (1 - dn2) + (u > tl.lift[0] && u < tl.lift[0] + 240 ? dip(tl.lift[0], tl.lift[1], u) * (1 - up1) : 0) + (u > R0 && u < R0 + 240 ? dip(R0, R0 + 600, u) * (1 - up2) : 0);
          const m = seg(u, tl.carry[0], tl.carry[1]) * (1 - seg(u, retCarry[0], retCarry[1]));
          const cm = seg(u, tl.carry[0] + 160, tl.carry[1] + 140) * (1 - seg(u, retCarry[0] + 160, retCarry[1] + 140));
          const rt = seg(u, tl.carry[0] + 500, tl.land[1]) * (1 - seg(u, R0 + 400, retLand[1]));
          const thud = u > tl.land[1] ? Math.exp(-(u - tl.land[1]) / 240) : (u > retLand[1] ? Math.exp(-(u - retLand[1]) / 240) : 0);
          let ez = 0;
          if (zm) ez = seg(u, zm.t[0], zm.t[1]) * (1 - seg(u, zm.back[0], zm.back[1]));
          const breath = 0.5 - 0.5 * Math.cos(2 * Math.PI * clamp((u + tl.pre) / D));
          const z = (1 + 0.025 * breath) * (1 + ((zm ? zm.z : 1) - 1) * ez);
          let cx = lerp(0, GAP, cm), cy = 0;
          if (zm) { cx = lerp(cx, zm.ctr[0], ez); cy = lerp(cy, zm.ctr[1], ez); }
          plane.setAttribute('transform', `translate(${WIN.w / 2} ${WIN.h / 2}) scale(${z}) translate(${-cx} ${-cy})`);
          const sx = x => WIN.w / 2 + (x - cx) * z, sy = y => WIN.h / 2 + (y - cy) * z;
          // paper marks at 0.45 of the map's speed
          let md = ''; const SP = 170;
          for (let i = -1; i <= Math.ceil(WIN.w / SP) + 1; i++) for (let j = -1; j <= Math.ceil(WIN.h / SP) + 1; j++) {
            const x = i * SP - mod(cx * 0.45 * z, SP) + SP / 2, y = j * SP - mod(cy * 0.45 * z, SP) + SP / 2;
            md += `M${x.toFixed(1)} ${(y - 9).toFixed(1)}V${(y + 9).toFixed(1)}M${(x - 9).toFixed(1)} ${y.toFixed(1)}H${(x + 9).toFixed(1)}`;
          }
          marks.setAttribute('d', md);
          // strokes keep their width on screen
          [hCtx, aCtx].forEach(e => e.setAttribute('stroke-width', 1.3 / z));
          hLand.setAttribute('stroke-width', 1.8 / z); bLand.setAttribute('stroke-width', 4 / z);
          footLine.setAttribute('stroke-width', 3 / z); footLine.setAttribute('stroke-dasharray', `${14 / z} ${10 / z}`);
          foot.setAttribute('opacity', seg(u, tl.lift[0] + 100, tl.lift[0] + 500) * (1 - seg(u, retLand[1] - 200, retLand[1])));
          if (d.hatch) { hx.setAttribute('width', 14 / z); hx.setAttribute('height', 14 / z); hxLine.setAttribute('d', `M0 0V${14 / z}`); hxLine.setAttribute('stroke-width', 3.4 / z); aHatch.setAttribute('opacity', seg(u, d.hatch[0], d.hatch[0] + 450) * (1 - seg(u, d.hatch[1], d.hatch[1] + 300))); }
          aPath.setAttribute('stroke-width', (4.5 + 5 * thud + 1.5 * lf) / z);
          aPath.setAttribute('fill-opacity', 0.16 + 0.2 * thud + 0.1 * (1 - lf));
          // A: its box middle rides on a path, lifted off the sheet while it travels
          const px = lerp(0, fin[0], m), py = lerp(0, fin[1], m) - 62 * lf;
          aG.setAttribute('transform', `translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(${(thDeg * rt).toFixed(3)}) translate(${(-A.off[0] * k).toFixed(2)} ${(-A.off[1] * k).toFixed(2)})`);
          // lock ring and crosshair on A at home, the landing ping, the return ping
          const rl = clamp((u + tl.pre) / 160) * (u < 0 ? 1 : 1 - seg(u, 0, 260));
          const rr = lerp(130, 30, ease.out(clamp((u + tl.pre) / (tl.pre - 60))));
          ring.setAttribute('cx', 0); ring.setAttribute('cy', 0); ring.setAttribute('r', rr / z); ring.setAttribute('stroke-width', 3.5 / z); ring.setAttribute('opacity', rl);
          { const q = rr / z, e1 = 34 / z, e0 = 12 / z; crossH.setAttribute('d', `M${-q - e1} 0H${-q + e0}M${q - e0} 0H${q + e1}M0 ${-q - e1}V${-q + e0}M0 ${q - e0}V${q + e1}`); }
          crossH.setAttribute('stroke-width', 3 / z); crossH.setAttribute('opacity', rl);
          let pq = seg(u, tl.land[1] - 80, tl.land[1] + 800, 'out'), pc = [fin[0], fin[1]];
          if (u > retCarry[1]) { pq = seg(u, retLand[1] - 80, retLand[1] + 700, 'out'); pc = [0, 0]; }
          ping.setAttribute('cx', pc[0]); ping.setAttribute('cy', pc[1]); ping.setAttribute('r', lerp(40, 300, pq) / z);
          ping.setAttribute('stroke-width', (4 * (1 - pq) + 0.5) / z); ping.setAttribute('opacity', pq > 0 && pq < 1 ? 0.9 * (1 - pq) : 0);
          pulses.forEach((pl, i) => {
            const t1 = d.pulse[i], kk = seg(u, t1, t1 + 700, 'out'), on = u > t1 && u < t1 + 700;
            pl.el.setAttribute('r', lerp(10, 70, kk) / z); pl.el.setAttribute('stroke-width', 5 * (1 - kk) / z + 0.5 / z); pl.el.setAttribute('opacity', on ? 1 - kk : 0);
          });
          // measure lines
          const retire = 1 - seg(u, R0 - 500, R0 - 100);
          const rB = 1 - seg(u, (tl.retractB || [3900, 4400])[0], (tl.retractB || [3900, 4400])[1], 'inOut');
          if (mB) { wid(mB, z); dimDraw(mB, seg(u, tl.anchorLine[0], tl.anchorLine[1], 'inOut') * retire * rB * (1 - ez)); }
          if (mA) { wid(mA, z); dimDraw(mA, seg(u, tl.measure[0], tl.measure[1], 'inOut') * retire * (1 - seg(u, (zm ? zm.t[0] : R0) - 100, (zm ? zm.t[0] : R0) + 300))); }
          if (zm) { wid(zm.dm, z); dimDraw(zm.dm, seg(u, zm.t[0] + 900, zm.t[0] + 1700) * (1 - seg(u, zm.back[0] - 300, zm.back[0]))); zm.hl.setAttribute('stroke-width', 3.5 / z); zm.hl.setAttribute('opacity', seg(u, zm.t[0] + 500, zm.t[0] + 900) * (1 - seg(u, zm.back[0] - 300, zm.back[0]))); }
          // plates
          const place = (lab, x, y, vis, anchor) => {
            const w = lab.e.offsetWidth, h = lab.e.offsetHeight;
            let lx = clamp(sx(x) - w / 2, 8, WIN.w - w - 90), ly = clamp(sy(y) - h / 2, 12, WIN.h - h - 12);
            lab.e.style.left = lx + 'px'; lab.e.style.top = ly + 'px';
            lab.e.style.opacity = vis; lab.e.style.transform = `translateY(${(1 - vis) * 12}px)`;
          };
          const aTop = d.platePos ? [px + d.platePos[0], py + d.platePos[1]] : [px, py + halfH + 54];
          const showA = (1 - seg(u, tl.carry[0] - 100, tl.carry[0] + 200)) * 1 + seg(u, tl.land[1], tl.land[1] + 300) * (1 - seg(u, R0 - 200, R0));
          const aVis = clamp(Math.max(showA, u < 0 ? 1 : 0)) * (1 - ez) * clamp((u + tl.pre) / 200 + 0.0);
          const aVis2 = u > retCarry[0] && u < retLand[1] - 100 ? 0 : aVis;
          if (labA.fig) { const fv = A.meas ? seg(u, tl.measure[1] - 500, tl.measure[1]) * (1 - seg(u, R0 - 500, R0 - 100)) : 0; labA.fig.style.display = fv > 0.01 ? 'block' : 'none'; labA.fig.style.opacity = fv; }
          place(labA, aTop[0], aTop[1], aVis2, 0);
          if (mB) place(labB, mB.mid[0] + 0, mB.mid[1] + 36, seg(u, tl.anchorLine[1] - 400, tl.anchorLine[1]) * retire * (1 - ez) * rB, 0);
          else place(labB, bPlane([L.bExt[0], L.bExt[3]])[0] + 120, bPlane([L.bExt[0], L.bExt[3]])[1] + 10, seg(u, tl.land[0], tl.land[1]) * retire * (1 - ez), 0);
          if (labZ) place(labZ, zm.ctr[0], zm.ctr[1] - 100 / z, seg(u, zm.t[0] + 1500, zm.t[0] + 1900) * (1 - seg(u, zm.back[0] - 300, zm.back[0])), 0);
          towns.forEach((tw, i) => {
            const v = seg(u, tw.at + i * 250, tw.at + i * 250 + 350, 'out') * retire * (1 - ez);
            tw.tri.setAttribute('transform', `translate(${tw.q[0]} ${tw.q[1]}) scale(${1 / z})`); tw.tri.setAttribute('stroke-width', 3); tw.tri.setAttribute('opacity', v);
            tw.dot.setAttribute('cx', tw.q[0]); tw.dot.setAttribute('cy', tw.q[1] + 1.5 / z); tw.dot.setAttribute('r', 3.8 / z); tw.dot.setAttribute('opacity', v);
            place(tw.lab, tw.q[0] + 120 / z, tw.q[1] - 8 / z, v, 0);
          });
          scaleBar(z);
          // counters and the source rail
          const vis = (c, a, b, o0, o1) => seg(u, a, b, 'out') * (1 - seg(u, o0, o1, 'in'));
          const cOut = zm ? zm.t[0] + 500 : (d.counterOut || R0 - 700);
          if (cB) {
            const toSmall = seg(u, tl.land[1] - 400, tl.land[1] + 200);
            const vB = seg(u, tl.anchorLine[0] + 100, tl.anchorLine[0] + 400, 'out') * (1 - seg(u, cOut, cOut + 400, 'in'));
            cB.box.style.opacity = vB;
            cB.box.style.transform = `translate(${lerp(0, 640, toSmall)}px,${lerp(0, 0, toSmall) + (1 - vB) * 40}px) scale(${lerp(1, 0.36, toSmall)})`;
            cB.render(u, tl.anchorLine[0] + 150);
          }
          if (cA) {
            const vA = seg(u, tl.measure[0] + 80, tl.measure[0] + 350, 'out') * (1 - seg(u, cOut, cOut + 400, 'in'));
            cA.box.style.opacity = vA; cA.box.style.transform = `translateY(${(1 - vA) * 40}px)`;
            cA.render(u, tl.measure[0] + 100);
          }
          if (cZ) {
            const vZ = seg(u, zm.t[0] + 1000, zm.t[0] + 1250, 'out') * (1 - seg(u, d.counterOut || R0 - 700, (d.counterOut || R0 - 700) + 400, 'in'));
            cZ.box.style.opacity = vZ; cZ.box.style.transform = `translateY(${(1 - vZ) * 40}px)`; cZ.render(u, zm.t[0] + 1050);
          }
          if (cT) {
            const vT = seg(u, d.twist.at, d.twist.at + 250, 'out') * (1 - seg(u, d.twist.out, d.twist.out + 400, 'in'));
            cT.box.style.opacity = vT; cT.box.style.transform = `translateY(${(1 - vT) * 40}px)`; cT.render(u, d.twist.at + 100);
          }
          if (ls) {
            const k1 = seg(u, ls.at, ls.at + 1300, 'inOut'), vo = 1 - seg(u, ls.out, ls.out + 350, 'in');
            ls.solid.setAttribute('width', 600 * k1 * vo); ls.ticks.setAttribute('opacity', (k1 > 0 ? 1 : 0) * vo);
            ls.ext.setAttribute('opacity', seg(u, ls.at + 1400, ls.at + 1800) * vo);
            ls.l1.style.opacity = seg(u, ls.at - 100, ls.at + 300) * vo; ls.l2.style.opacity = seg(u, ls.at + 1500, ls.at + 1900) * vo;
          }
          st.render(u);
          if (src) {
            const at = d.sourceAt != null ? d.sourceAt : tl.land[1], so = d.sourceOut != null ? d.sourceOut : R0 - 300;
            src.render(u, at);
            const v = 1 - seg(u, so, so + 300, 'in');
            src.ln.rule.style.opacity = v; src.tx.style.opacity = parseFloat(src.tx.style.opacity) * v;
          }
        },
      };
    },
  };
})();
