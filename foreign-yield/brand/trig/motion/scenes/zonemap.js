/* zonemap: a country with its restricted strip plotted on it. The reel opens tight on one famous place ("Can a foreigner own this
   plot?"), pulls back while a red strip runs along the coast and then the land borders, towns lighting up as the strip reaches them,
   and ends on the way in (a bank trust, up to 50 years). Equal-area projection (aea.js); the strip is built from the real
   coastline and border lines, 50 km and 100 km wide at the map's own scale (tools/reel/geo.js chartFor with zone). The reel loops.
   data: { iso, texts:[{text,at,out}], towns:[{name,lat,lon,inside}], start:{lat,lon,z}, coastKm, borderKm,
           lease:{label,renew,at,out,years}, t:{strip:[a,b],border:[a,b],pull:[a,b],ret} } */
(function () {
  const { clamp, lerp, ease, el, sv, svgBox, draw } = TRIG.u;
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3', LAND = '#F4F2EB', SEA = '#CFE0E0', MUTED = '#45596B';
  const seg = (t, a, b, e) => ease[e || 'inOut'](clamp((t - a) / (b - a)));
  const WIN = { x: 80, y: 640, w: 840, h: 740 };
  let uid = 0;

  TRIG.scenes.zonemap = {
    build(root, d, ctx) {
      const G = d.__geo, D = d.__dur, id = 'zm' + (++uid);
      if (!G) throw new Error('zonemap needs data.__geo (build.js adds it)');
      const tl = Object.assign({ pre: 700, strip: [2300, 6500], border: [6700, 8600], pull: [1800, 5000], ret: 15500 }, d.t || {});
      const R0 = tl.ret, need = R0 + 2200 + tl.pre;
      if (Math.abs(need - D) > 150) TRIG.warn(`zonemap: the timeline needs ${need} ms but the scene lasts ${D} ms`);
      const cues = [];
      const cue = (t, type, text) => cues.push({ t, type, event: type + (text ? ': ' + text : '') });
      const st = TRIG.reach.stages(root, d.texts, { top: 318, size: 100, maxSize: 106 });
      const cb = G.cbox, c0 = [(cb[0] + cb[2]) / 2, (cb[1] + cb[3]) / 2], pa = AEA.aea(c0[0], c0[1]);
      const proj = r => r.map(([x, y]) => pa(x, y));
      const rings = G.country.rings.map(proj), box = AEA.bbox(rings), mid = AEA.mid(box);
      const k = Math.min(WIN.w * 0.95 / (box[2] - box[0]), WIN.h * 0.95 / (box[3] - box[1]));
      const P = ([x, y]) => [x * k, y * k], PL = ([lo, la]) => P(pa(lo, la));
      const pathOfLL = rs => rs.map(r => 'M' + r.map(q => PL(q).map(v => v.toFixed(1)).join(' ')).join('L')).join('');
      const win = el(root, 'abs', `left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WIN.h}px;overflow:hidden;background:${SEA}`);
      const S = svgBox(win, 'left:0;top:0;overflow:hidden', WIN.w, WIN.h);
      const defs = sv(S, 'defs'), cp = sv(defs, 'clipPath', { id: id + 'c' });
      const plane = sv(S, 'g', {});
      const cpath = pathOfLL(G.country.rings);
      sv(cp, 'path', { d: cpath });
      sv(plane, 'path', { d: G.neighbours.map(n => pathOfLL(n.rings)).join(''), fill: LAND, stroke: INK, 'stroke-opacity': 0.5, 'stroke-linejoin': 'round', class: 'nb' });
      const land = sv(plane, 'path', { d: cpath, fill: '#FAF8F2', stroke: INK, 'stroke-linejoin': 'round' });
      // the strip: the real coast and border lines, stroked as wide as the strip, clipped to the country
      const clipG = sv(plane, 'g', { 'clip-path': `url(#${id}c)`, opacity: 0.5 });
      const mkRuns = (lines, km) => lines.filter(r => r.length > 1).map(r => ({ el: sv(clipG, 'path', { d: pathOfLL([r]), fill: 'none', stroke: RED, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-width': 2 * km * k }), len: 0, pts: r }));
      const sc0 = d.start || { lat: 21.17, lon: -86.83, z: 7 }, sp0 = PL([sc0.lon, sc0.lat]);
      const cp2 = sv(defs, 'clipPath', { id: id + 'r' }); const rc = sv(cp2, 'circle', { cx: sp0[0], cy: sp0[1], r: 450 * k });
      const localG = sv(sv(plane, 'g', { 'clip-path': `url(#${id}c)`, opacity: 0.5 }), 'g', { 'clip-path': `url(#${id}r)` });
      G.zone.coast.filter(r => r.length > 1).forEach(r => sv(localG, 'path', { d: pathOfLL([r]), fill: 'none', stroke: RED, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-width': 2 * (d.coastKm || 50) * k }));
      const coast = mkRuns(G.zone.coast, d.coastKm || 50), border = mkRuns(G.zone.border, d.borderKm || 100);
      [coast, border].forEach(rs => rs.forEach(r => { r.len = r.el.getTotalLength(); }));
      const totalC = coast.reduce((a, r) => a + r.len, 0), totalB = border.reduce((a, r) => a + r.len, 0);
      // where along the strip each town sits (so it lights as the strip reaches it)
      const towns = (d.towns || []).map(tw => {
        const q = PL([tw.lon, tw.lat]); let best = null, cum = 0;
        coast.forEach(r => { r.pts.forEach((pt, i) => { const dd = AEA.gc([tw.lon, tw.lat], pt); if (!best || dd < best.d) best = { d: dd, f: (cum + r.len * i / (r.pts.length - 1)) / totalC }; }); cum += r.len; });
        const at = tw.at != null ? tw.at : tw.inside === false ? tl.border[1] + 200 : lerp(tl.strip[0], tl.strip[1], best.f);
        const tri = sv(plane, 'path', { d: 'M0 -15L13 8H-13Z', fill: PAPER, stroke: INK, opacity: 0 }), dot = sv(plane, 'circle', { r: 3.8, fill: tw.inside === false ? INK : RED, opacity: 0 });
        const lab = el(win, 'abs', `background:${PAPER};border:2.5px solid ${INK};padding:6px 12px 8px;white-space:nowrap;opacity:0;z-index:4`,
          `<div data-lint style="font-weight:680;font-size:34px;letter-spacing:-0.015em;line-height:1">${tw.name}</div><div class="mono" data-lint style="font-size:26px;font-weight:650;letter-spacing:0.03em;color:${tw.inside === false ? INK : RED};margin-top:5px;line-height:1">${tw.sub || (tw.inside === false ? 'OUTSIDE THE STRIP' : 'INSIDE THE STRIP')}</div>`);
        lab.setAttribute('data-overlap-ok', '');
        cue(at, tw.inside === false ? 'tick' : 'lock', tw.name);
        return { tw, q, at, tri, dot, lab };
      });
      const ring = sv(plane, 'circle', { fill: 'none', stroke: RED, opacity: 0 });
      const neat = svgBox(root, 'left:0;top:0;z-index:3', 1080, 1920);
      sv(neat, 'path', { d: `M${WIN.x} ${WIN.y}H${WIN.x + WIN.w}V${WIN.y + WIN.h}H${WIN.x}Z`, fill: 'none', stroke: INK, 'stroke-width': 3.5 });
      // scale bar and readout
      const sb = el(root, 'abs', `left:${WIN.x + WIN.w - 316}px;top:${WIN.y + 16}px;width:300px;height:124px;background:${PAPER};border:2.5px solid ${INK};z-index:4`);
      sb.setAttribute('data-overlap-ok', '');
      const sbS = svgBox(sb, 'left:0;top:0', 300, 124), barKm = sv(sbS, 'path', { stroke: INK, 'stroke-width': 3, fill: 'none' }), barMi = sv(sbS, 'path', { stroke: RED, 'stroke-width': 3, fill: 'none' });
      const lblKm = el(sb, 'mono', 'position:absolute;left:16px;top:6px;font-size:27px;color:#14304A;white-space:nowrap', ''), lblMi = el(sb, 'mono', 'position:absolute;left:16px;top:64px;font-size:27px;color:#C8401E;white-space:nowrap', '');
      const nice = (px, lo) => { for (let e = -2; e < 7; e++) for (const m of [1, 2, 5]) { const v = m * Math.pow(10, e); if (v * px >= lo) return v; } return 1; };
      const scaleBar = z => { const ppk = k * z, vk = nice(ppk, 90), vm = nice(ppk / 0.621371, 90), wk = vk * ppk, wm = vm * ppk / 0.621371; barKm.setAttribute('d', `M16 48H${16 + wk}M16 41V55M${16 + wk} 41V55`); barMi.setAttribute('d', `M16 108H${16 + wm}M16 101V115M${16 + wm} 101V115`); lblKm.textContent = '0 – ' + AEA.fmt(vk) + ' km'; lblMi.textContent = '0 – ' + AEA.fmt(vm) + ' mi'; };
      // the way in: a bar of years
      let ls = null;
      if (d.lease) {
        const LY = 1462, lz = svgBox(root, 'left:0;top:0;z-index:2', 1080, 1920), yrs = d.lease.years || 50, PXY = 600 / yrs;
        const solid = sv(lz, 'rect', { x: 80, y: LY, width: 0, height: 38, fill: INK });
        const ext = sv(lz, 'rect', { x: 80 + 600 + 4, y: LY + 2, width: 232, height: 34, fill: 'none', stroke: INK, 'stroke-width': 4, 'stroke-dasharray': '14 10', opacity: 0 });
        let td = ''; for (let q = 0; q <= yrs; q += 10) td += `M${80 + q * PXY} ${LY - 12}V${LY + 50}`;
        const ticks = sv(lz, 'path', { d: td, stroke: RED, 'stroke-width': 4, fill: 'none', opacity: 0 });
        const l1 = el(root, 'mono', `position:absolute;left:80px;top:${LY - 52}px;font-size:30px;font-weight:700;letter-spacing:0.06em;color:${INK};white-space:nowrap;opacity:0`, d.lease.label);
        const l2 = el(root, 'mono', `position:absolute;left:${80 + 600 + 14}px;top:${LY - 52}px;font-size:28px;font-weight:700;letter-spacing:0.06em;color:${RED};white-space:nowrap;opacity:0`, d.lease.renew || 'RENEWABLE');
        l1.setAttribute('data-lint', ''); l2.setAttribute('data-lint', '');
        ls = { solid, ext, ticks, l1, l2, at: d.lease.at, out: d.lease.out, PXY };
        for (let q = 1; q <= 5; q++) cue(ls.at + 1300 * q / 5, 'tick', 'trust year ' + q * 10);
      }
      cue(tl.strip[0], 'line-draw', 'the red strip along the coast'); cue(tl.border[0], 'zone-plot', 'the strip along the borders'); cue(tl.pull[0] + 80, 'camera-move', 'pull back');
      cue(R0 + 100, 'camera-move', 'back to the beach'); cue(D - 120, 'lock', 'frame one');
      const sc = d.start || { lat: 21.17, lon: -86.83, z: 7 }, sp = PL([sc.lon, sc.lat]), ec = P(mid);
      return {
        cues,
        render(t0) {
          const u = t0 >= D - tl.pre ? t0 - D : t0;
          st.render(u);
          const kp = seg(u, tl.pull[0], tl.pull[1], 'inOut') * (1 - seg(u, R0 + 300, R0 + 1900, 'inOut'));
          const z = Math.pow(sc.z, 1 - kp) * (1 + 0.012 * (0.5 - 0.5 * Math.cos(2 * Math.PI * clamp((u + tl.pre) / D))));
          // the opening place keeps travelling straight to its spot on the full map, so the camera never swings over empty water
          const cx = sp[0] - (sp[0] - ec[0]) * kp / z, cy = sp[1] - (sp[1] - ec[1]) * kp / z;
          plane.setAttribute('transform', `translate(${WIN.w / 2} ${WIN.h / 2}) scale(${z}) translate(${-cx} ${-cy})`);
          land.setAttribute('stroke-width', 3.5 / z); plane.querySelectorAll('.nb').forEach(e => e.setAttribute('stroke-width', 1.4 / z));
          // the strip, drawn by a pen: coast runs one after another, then the borders; rubbed out on the way home
          const kc = seg(u, tl.strip[0], tl.strip[1], 'inOut') * (1 - seg(u, R0 + 200, R0 + 1400, 'in')), kb = seg(u, tl.border[0], tl.border[1], 'inOut') * (1 - seg(u, R0 + 200, R0 + 1400, 'in'));
          let cum = 0; coast.forEach(r => { draw(r.el, clamp((kc * totalC - cum) / r.len)); cum += r.len; });
          cum = 0; border.forEach(r => { draw(r.el, clamp((kb * totalB - cum) / r.len)); cum += r.len; });
          // towns and the first lock
          localG.parentNode.setAttribute('opacity', 0.5 * (1 - seg(u, tl.strip[1] - 400, tl.strip[1])));
          const rl = clamp((u + tl.pre) / 160) * (u < 0 ? 1 : 1 - seg(u, 0, 300)), rr = lerp(120, 26, ease.out(clamp((u + tl.pre) / (tl.pre - 60))));
          ring.setAttribute('cx', sp[0]); ring.setAttribute('cy', sp[1]); ring.setAttribute('r', rr / z); ring.setAttribute('stroke-width', 3.5 / z); ring.setAttribute('opacity', rl);
          towns.forEach(t => {
            const v = seg(u, t.at, t.at + 350, 'out') * (1 - seg(u, R0, R0 + 500, 'in'));
            t.lab.children[1].style.display = (t.tw.inside === false || z > 2.2) ? 'block' : 'none';
            t.tri.setAttribute('transform', `translate(${t.q[0]} ${t.q[1]}) scale(${1 / z})`); t.tri.setAttribute('stroke-width', 3); t.tri.setAttribute('opacity', v);
            t.dot.setAttribute('cx', t.q[0]); t.dot.setAttribute('cy', t.q[1] + 1.5 / z); t.dot.setAttribute('r', 3.8 / z); t.dot.setAttribute('opacity', v);
            const sx = WIN.w / 2 + (t.q[0] - cx) * z, sy = WIN.h / 2 + (t.q[1] - cy) * z, w = t.lab.offsetWidth, h = t.lab.offsetHeight;
            const lx = clamp((t.tw.side === 'left' ? sx - 36 - w : sx + 36) + (t.tw.dx || 0), 8, WIN.w - w - 90), ly = clamp(sy - h / 2 + (t.tw.dy || 0) * Math.min(1, 1.5 / z), 12, WIN.h - h - 12);
            t.lab.style.left = lx + 'px'; t.lab.style.top = ly + 'px'; t.lab.style.opacity = (sx < -10 || sx > WIN.w + 10 || sy < -10 || sy > WIN.h + 10) ? 0 : v; t.lab.style.transform = `translateY(${(1 - v) * 10}px)`;
          });
          scaleBar(z);
          if (ls) {
            const k1 = seg(u, ls.at, ls.at + 1300, 'inOut'), vo = 1 - seg(u, ls.out, ls.out + 350, 'in');
            ls.solid.setAttribute('width', 600 * k1 * vo); ls.ticks.setAttribute('opacity', (k1 > 0 ? 1 : 0) * vo); ls.ext.setAttribute('opacity', seg(u, ls.at + 1400, ls.at + 1800) * vo);
            ls.l1.style.opacity = seg(u, ls.at - 100, ls.at + 300) * vo; ls.l2.style.opacity = seg(u, ls.at + 1500, ls.at + 1900) * vo;
          }
        },
      };
    },
  };
})();
