/* ==========================================================================
   map layer: a real country (Natural Earth) as a survey chart you fly into.
   Start wide with a graticule, push in to the country while its outline inks
   in (a pen dot leads), tilt the plane into perspective (CSS 3D), then drop
   crosshairs on named points with their coordinates ticking.
   The plane is tilted; everything you read (names, pins, coordinates, scale
   bar) is a flat overlay, projected with the same matrix (LESSONS.md, 2026-11-27).
   cfg: { geo, frame:{x,y,w,h}, sea, neatline, cartouche:{name}|null, scaleBar,
          view:{cy, fill}, zoom:{from, to, s, d}, tilt:{deg, s, d}, wideShift:[lon,lat], focusShift:[lon,lat],
          ink:{s,d}|null (null = already inked), points:[{name,lat,lon,at,side,dx,dy}], armLen, voice, freeze }
   ========================================================================== */
(function () {
  const { p, clamp, lerp, ease, el, sv, svgBox, draw, pen } = TRIG.u;
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3';
  const D = 1500;                                  // perspective distance, px

  function dms(v) {
    const a = Math.abs(v), d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf), s = Math.round((mf - m) * 60);
    return s === 60 ? { d, m: m + 1, s: 0 } : { d, m, s };
  }
  const f2 = n => String(Math.round(n)).padStart(2, '0');
  const dmsText = (v, pad, pos, neg, k) => { const o = dms(v); return `${String(Math.round(o.d * k)).padStart(pad, '0')}°${f2(o.m * k)}′${f2(o.s * k)}″${v >= 0 ? pos : neg}`; };

  TRIG.mapLayer = function (parent, cfg) {
    const G = cfg.geo, F = cfg.frame, cb = G.cbox, bb = G.bbox;
    const view = Object.assign({ cy: 0.55, fill: 0.7 }, cfg.view || {});
    const midLat = (cb[1] + cb[3]) / 2, kx = Math.cos(midLat * Math.PI / 180);
    const PPD = view.fill * F.h / (cb[3] - cb[1]);                 // px per degree of latitude at z = 1
    const X = lon => (lon - bb[0]) * kx * PPD, Y = lat => (bb[3] - lat) * PPD;
    const PW = (bb[2] - bb[0]) * kx * PPD, PH = (bb[3] - bb[1]) * PPD;
    const cC = [(cb[0] + cb[2]) / 2 + ((cfg.focusShift || [0, 0])[0]), (cb[1] + cb[3]) / 2 + ((cfg.focusShift || [0, 0])[1])];
    const ws = cfg.wideShift || [8, 6];
    const f1 = [X(cC[0]), Y(cC[1])], f0 = [X(cC[0] + ws[0]), Y(cC[1] + ws[1])];
    const Z = Object.assign({ from: 0.2, to: 1, s: 0, d: 3400 }, cfg.zoom || {});
    const TL = Object.assign({ deg: 34, s: 1400, d: 1800 }, cfg.tilt || {});
    const oX = F.w / 2;
    const FH = cfg.clipH || F.h;                   // visible height of the window (the layout still uses F.h)
    const pts = cfg.points || [];

    // ----- DOM: frame (clip) > plane (svg) ; overlays in panel coordinates
    const frame = el(parent, 'abs', `z-index:1;left:${F.x}px;top:${F.y}px;width:${F.w}px;height:${FH}px;overflow:hidden;${cfg.sea ? 'background:#CFE0E0' : ''}`);
    const plane = el(frame, 'abs', `left:0;top:0;width:${PW}px;height:${PH}px;transform-origin:0 0`);
    const S = svgBox(plane, 'left:0;top:0', PW, PH);
    const ring = r => 'M' + r.map(([lo, la]) => X(lo).toFixed(1) + ' ' + Y(la).toFixed(1)).join('L') + 'Z';
    const open = r => 'M' + r.map(([lo, la]) => X(lo).toFixed(1) + ' ' + Y(la).toFixed(1)).join('L');
    const gDepth = sv(S, 'g', { fill: 'none', stroke: INK, 'stroke-linejoin': 'round' });
    const gLand = sv(S, 'g', { fill: 'none', stroke: INK, 'stroke-linejoin': 'round' });
    const gGrat = sv(S, 'g', { fill: 'none', stroke: INK });
    const gRiv = sv(S, 'g', { fill: 'none', stroke: INK, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    const gCountry = sv(S, 'g', { fill: 'none', stroke: INK, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    // depth contours: the real 200 m and 1000 m lines, engraved offshore
    const dep = [];
    [[200, 0.34], [1000, 0.22]].forEach(([d, o]) => (G.depth[d] || []).forEach(l => dep.push(sv(gDepth, 'path', { d: open(l), 'stroke-opacity': o }))));
    // neighbours
    G.neighbours.forEach(n => n.rings.forEach(r => sv(gLand, 'path', { d: ring(r), fill: cfg.sea ? '#E6E3DA' : '#E7E4DB', 'stroke-opacity': 0.55 })));
    // graticule: coarse every 5 deg, fine every 1 deg
    const grat = { coarse: sv(gGrat, 'g', {}), fine: sv(gGrat, 'g', {}) };
    const gl = (g, step) => {
      for (let lo = Math.ceil(bb[0] / step) * step; lo <= bb[2]; lo += step) sv(g, 'path', { d: `M${X(lo)} 0V${PH}` });
      for (let la = Math.ceil(bb[1] / step) * step; la <= bb[3]; la += step) sv(g, 'path', { d: `M0 ${Y(la)}H${PW}` });
    };
    gl(grat.coarse, 5); gl(grat.fine, 1);
    // rivers
    G.rivers.forEach(l => sv(gRiv, 'path', { d: open(l), 'stroke-opacity': 0.5 }));
    // the country, inked line by line, longest ring first
    const rings = G.country.rings.filter(r => r.length > 3).map(r => ({ path: sv(gCountry, 'path', { d: ring(r), fill: '#F4F2EB', 'fill-opacity': 0 }), r }));
    rings.forEach(x => { x.len = x.path.getTotalLength(); });
    rings.sort((a, b) => b.len - a.len);
    const totalLen = rings.reduce((s, x) => s + x.len, 0);
    let acc = 0; rings.forEach(x => { x.s = acc; acc += x.len; });

    // ----- zone: the restricted strip (cfg.zone = { coastKm, borderKm, at, ms, style }), plotted inward from the edge
    let zone = null;
    if (cfg.zone && !G.zone) TRIG.warn('map zone needs the coastline data in the geo (build.js asks for it when the data has a zone)');
    if (cfg.zone && G.zone) {
      const Zc = Object.assign({ coastKm: 50, borderKm: 100, at: 0, ms: 1200, style: 'hatch' }, cfg.zone);
      const zid = 'zn' + Math.floor(Math.random() * 1e9);
      const pxKm = PPD / 111.32;                    // plane px per km (the latitude scale, exact everywhere; the lon scale is exact at the mid latitude)
      const defs = sv(S, 'defs');
      const clip = sv(defs, 'clipPath', { id: zid + 'c' });
      sv(clip, 'path', { d: G.country.rings.filter(r => r.length > 3).map(ring).join('') });
      const hatch = sv(defs, 'pattern', { id: zid + 'h', patternUnits: 'userSpaceOnUse', width: 10, height: 10, patternTransform: 'rotate(45)' });
      const hTint = sv(hatch, 'rect', { x: 0, y: 0, width: 10, height: 10, fill: RED, 'fill-opacity': 0.2 });
      const hLine = sv(hatch, 'path', { d: 'M0 0V10', stroke: RED, 'stroke-width': 3 });
      const mask = sv(defs, 'mask', { id: zid + 'm', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: PW, height: PH });
      const mg = sv(mask, 'g', { fill: 'none', stroke: '#fff', 'stroke-linejoin': 'round' });
      const mCoast = sv(mg, 'path', { d: G.zone.coast.map(open).join('') });
      const mBorder = sv(mg, 'path', { d: G.zone.border.map(open).join('') });
      const gZone = sv(S, 'g', { 'clip-path': `url(#${zid}c)` });
      sv(gZone, 'rect', { x: 0, y: 0, width: PW, height: PH, fill: Zc.style === 'flat' ? RED : `url(#${zid}h)`, mask: `url(#${zid}m)`, opacity: Zc.style === 'flat' ? 0.55 : 1 });
      zone = { Zc, pxKm, hatch, hTint, hLine, mCoast, mBorder, at: TRIG.at(Zc.at, cfg.voice, 0, 'map zone') };
    }
    // outline again above the strip so the ink line stays crisp
    const gTop = zone ? sv(S, 'g', { fill: 'none', stroke: INK, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }) : null;
    if (zone) rings.forEach(x => { x.top = sv(gTop, 'path', { d: ring(x.r) }); });

    // ----- overlays (flat, upright)
    const ovs = svgBox(parent, 'left:0;top:0;z-index:3;will-change:transform', 1080, 1920);
    const nl = cfg.neatline ? sv(ovs, 'path', { d: `M${F.x} ${F.y}H${F.x + F.w}V${F.y + FH}H${F.x}Z`, fill: 'none', stroke: INK, 'stroke-width': 3.5 }) : null;
    const penDot = pen(parent, false); penDot.style.background = RED; penDot.style.zIndex = 4; penDot.style.willChange = 'transform';
    const nbLabels = [];
    if (cfg.names !== false) G.neighbours.forEach(n => {
      if (!n.label || n.label[0] == null) return;
      const lo = n.label[0], la = n.label[1];
      if (lo < cC[0] - 6 || lo > cC[0] + 6 || la < cC[1] - 6 || la > cC[1] + 6) return;
      nbLabels.push({ lo, la, e: el(parent, 'abs mono', `z-index:4;will-change:transform;font-size:26px;color:#45596B;letter-spacing:0.12em;white-space:nowrap;transform:translate(-50%,-50%);opacity:0`, n.name) });
    });
    // point marks
    const marks = pts.map((pt, i) => {
      const at = TRIG.at(pt.at, cfg.voice, 450 + i * 900, 'map point ' + pt.name);
      const arms = [0, 1, 2, 3].map(() => sv(ovs, 'path', { fill: 'none', stroke: RED, 'stroke-width': 2.5 }));
      const rg = sv(ovs, 'circle', { r: 90, fill: 'none', stroke: RED, 'stroke-width': 3, opacity: 0 });
      const tri = sv(ovs, 'path', { d: 'M0 -15L13 8H-13Z', fill: PAPER, stroke: INK, 'stroke-width': 3, opacity: 0 });
      const dot = sv(ovs, 'circle', { r: 3.8, fill: RED, opacity: 0 });
      const side = pt.side || 'right';
      const lab = el(parent, 'abs', `background:${PAPER};border:2.5px solid ${INK};padding:9px 14px 10px;white-space:nowrap;opacity:0;${side === 'left' ? 'text-align:right;' : ''}`,
        `<div data-lint style="font-weight:680;font-size:38px;letter-spacing:-0.015em;line-height:1">${pt.name}</div>` +
        `<div class="mono" data-lint style="font-size:26px;letter-spacing:0.03em;color:${RED};font-weight:600;margin-top:8px;line-height:1.15"><span class="la"></span><br><span class="lo"></span></div>`);
      lab.setAttribute('data-overlap-ok', ''); lab.style.zIndex = 4; lab.style.willChange = 'transform';
      return { pt, at, arms, rg, tri, dot, lab, la: lab.querySelector('.la'), lo: lab.querySelector('.lo'), side, loc: [X(pt.lon), Y(pt.lat)] };
    });
    // cartouche (top left): name, live centre coordinates, live scale
    let cart = null;
    if (cfg.cartouche) {
      const c = el(parent, 'abs', `left:${F.x + 20}px;top:${F.y + 20}px;background:${PAPER};border:2.5px solid ${INK};padding:12px 16px 14px;width:370px`,
        `<div data-lint style="font-weight:680;font-size:50px;letter-spacing:-0.02em;line-height:1">${cfg.cartouche.name}</div>` +
        `<div class="mono" data-lint style="font-size:26px;letter-spacing:0.02em;margin-top:10px;line-height:1.2;color:#45596B"><span class="cc"></span><br><span class="cs"></span></div>`);
      c.setAttribute('data-overlap-ok', ''); c.style.zIndex = 4; c.style.willChange = 'transform';
      cart = { e: c, cc: c.querySelector('.cc'), cs: c.querySelector('.cs') };
    }
    // scale bar (bottom left) and north arrow
    let sb = null;
    if (cfg.scaleBar) {
      const bx = F.x + 24, by = F.y + F.h - 64;
      sb = { bx, by, r1: sv(ovs, 'rect', { y: by, height: 14, fill: INK, stroke: INK, 'stroke-width': 2.5 }), r2: sv(ovs, 'rect', { y: by, height: 14, fill: PAPER, stroke: INK, 'stroke-width': 2.5 }),
        t0: el(parent, 'abs mono', `z-index:5;will-change:transform;left:${bx}px;top:${by + 22}px;font-size:26px;letter-spacing:0.02em`, '0'),
        t1: el(parent, 'abs mono', `z-index:5;top:${by + 22}px;font-size:26px;letter-spacing:0.02em;transform:translateX(-50%)`, ''),
        t2: el(parent, 'abs mono', `z-index:5;will-change:transform;top:${by + 22}px;font-size:26px;letter-spacing:0.02em;transform:translateX(-100%)`, '') };
      sb.t0.setAttribute('data-lint', ''); sb.t1.setAttribute('data-lint', ''); sb.t2.setAttribute('data-lint', '');
      sb.plate = el(parent, 'abs', `z-index:4;will-change:transform;left:${bx - 12}px;top:${by - 14}px;width:380px;height:92px;background:${PAPER};border:2.5px solid ${INK};z-index:0`); parent.insertBefore(sb.plate, sb.t0);
      const nx = F.x + F.w - 56, ny = F.y + 36;
      sb.n1 = sv(ovs, 'path', { d: `M${nx} ${ny + 88}V${ny + 20}`, stroke: INK, 'stroke-width': 3.5, fill: 'none' });
      sb.n2 = sv(ovs, 'path', { d: `M${nx} ${ny}L${nx + 12} ${ny + 28}H${nx - 12}Z`, fill: INK });
      sb.n3 = el(parent, 'abs mono', `z-index:5;will-change:transform;left:${nx - 36}px;top:${ny + 6}px;font-size:28px;font-weight:600`, 'N');
    }
    // zone note, bottom right: a key swatch, the two distances, and the caveat the law forces on us
    let zNote = null;
    if (zone) {
      const zc = zone.Zc;
      const e = el(parent, 'abs mono', `z-index:5;will-change:transform;background:${PAPER};border:2.5px solid ${INK};padding:9px 14px 10px 54px;font-size:21px;line-height:1.28;letter-spacing:0.02em;white-space:nowrap;color:#45596B;opacity:0`,
        `<span data-lint style="color:${INK};font-weight:600">${zc.coastKm} KM COAST · ${zc.borderKm} KM BORDER</span><br><span data-lint>STRIP DRAWN FROM THE<br>COASTLINE, INDICATIVE</span>`);
      e.setAttribute('data-overlap-ok', '');
      const sw = svgBox(e, 'left:12px;top:11px', 30, 30);
      sv(sw, 'rect', { x: 1, y: 1, width: 28, height: 28, fill: RED, 'fill-opacity': 0.2, stroke: RED, 'stroke-width': 2 });
      [8, 15, 22].forEach(c => sv(sw, 'path', { d: `M${c} 29L29 ${c}`, stroke: RED, 'stroke-width': 2.4 }));
      parent.appendChild(e);
      e.style.left = (Math.min(F.x + F.w - 24, 916) - e.offsetWidth) + 'px';
      e.style.top = (F.y + FH - 28 - e.offsetHeight) + 'px';
      zNote = e;
    }
    const cues = [];
    if (zone) cues.push({ t: zone.at, event: 'zone-plot (restricted strip grows inward from the coast)' });

    // ----- pose
    function poseAt(t) {
      const zk = ease.inOut(clamp((t - Z.s) / Z.d));
      let z = Math.exp(lerp(Math.log(Z.from), Math.log(Z.to), zk));
      z *= 1 + 0.03 * clamp((t - Z.s - Z.d) / 7000);
      const tk = ease.inOut(clamp((t - TL.s) / TL.d));
      const a = TL.deg * tk + 2.5 * clamp((t - TL.s - TL.d) / 7000);
      const fx = lerp(f0[0], f1[0], zk), fy = lerp(f0[1], f1[1], zk);
      const oy = F.h * lerp(view.cy0 != null ? view.cy0 : view.cy, view.cy, zk);
      return { z, a, fx, fy, zk, oy };
    }
    function project(x, y, P) {
      const u = (x - P.fx) * P.z, v = (y - P.fy) * P.z, ar = P.a * Math.PI / 180;
      const yy = v * Math.cos(ar), zz = v * Math.sin(ar), w = 1 - zz / D;
      return { x: F.x + oX + u / w, y: F.y + P.oy + yy / w, f: P.z / w };
    }
    function unproject(sx, sy, P) {   // the point of the plane under frame coordinates (sx, sy)
      const ar = P.a * Math.PI / 180;
      const dx = sx - oX, dy = sy - P.oy;
      // y' = v cos / w, w = 1 - v sin / D  =>  v = dy / (cos + dy sin / D)
      const v = dy / (Math.cos(ar) + dy * Math.sin(ar) / D);
      const w = 1 - v * Math.sin(ar) / D;
      return { x: P.fx + dx * w / P.z, y: P.fy + v / P.z };
    }
    const lonOf = x => bb[0] + x / (kx * PPD), latOf = y => bb[3] - y / PPD;

    const ink = cfg.ink === undefined ? { s: 300, d: 1700 } : cfg.ink;
    if (ink) { cues.push({ t: ink.s, event: 'line-draw-start (country outline)' }); }
    marks.forEach(m => cues.push({ t: m.at, event: 'crosshair-lock ' + m.pt.name }));

    return {
      cues, project, poseAt, marks,
      render(t) {
        if (cfg.freeze != null) t = cfg.freeze;
        const P = poseAt(t);
        const tr = `translate(${oX}px,${P.oy}px) perspective(${D}px) rotateX(${P.a}deg) scale(${P.z}) translate(${-P.fx}px,${-P.fy}px)`;
        plane.style.transform = tr;
        const z = P.z;
        // constant on-screen line weights
        gDepth.setAttribute('stroke-width', 1.4 / z);
        gLand.setAttribute('stroke-width', 1.6 / z);
        gRiv.setAttribute('stroke-width', 1.6 / z);
        gCountry.setAttribute('stroke-width', 4.6 / z);
        gGrat.setAttribute('stroke-width', 1.4 / z);
        const fineVis = clamp((z - 0.28) / 0.35);
        grat.coarse.setAttribute('stroke-opacity', 0.3);
        grat.fine.setAttribute('stroke-opacity', 0.22 * fineVis);
        // ink the country
        let k = 1;
        if (ink) k = p(t, ink.s, ink.d, 'inOut');
        rings.forEach(x => {
          const kk = clamp((k * totalLen - x.s) / x.len);
          draw(x.path, kk); if (x.top) draw(x.top, kk);
          x.path.setAttribute('fill-opacity', ink ? p(t, ink.s + ink.d * 0.9, 500, 'linear') : 1);
        });
        // the pen dot leads the outline
        if (ink && k > 0 && k < 1) {
          const x = rings.find(r => k * totalLen >= r.s && k * totalLen <= r.s + r.len) || rings[0];
          const pt = x.path.getPointAtLength(clamp((k * totalLen - x.s) / x.len) * x.len);
          const q = project(pt.x, pt.y, P);
          penDot.style.left = q.x + 'px'; penDot.style.top = q.y + 'px'; penDot.style.opacity = 1;
        } else penDot.style.opacity = 0;
        if (nl) draw(nl, p(t, -250, 600, 'inOut'));
        // neighbour names, once we are close enough to read them
        nbLabels.forEach(n => {
          const q = project(X(n.lo), Y(n.la), P);
          n.e.style.left = q.x + 'px'; n.e.style.top = q.y + 'px';
          const inside = q.x > F.x + 90 && q.x < F.x + F.w - 90 && q.y > F.y + 120 && q.y < F.y + F.h - 120;
          n.e.style.opacity = inside ? p(t, Z.s + Z.d * 0.7, 500, 'linear') * 0.9 : 0;
        });
        // the restricted strip grows inward from the edge
        if (zone) {
          const kz = cfg.locked ? 1 : p(t, zone.at, zone.Zc.ms, 'out');
          zone.mCoast.setAttribute('stroke-width', 2 * zone.Zc.coastKm * zone.pxKm * kz);
          zone.mBorder.setAttribute('stroke-width', 2 * zone.Zc.borderKm * zone.pxKm * kz);
          const hs = 9 / z;                                  // hatch pitch stays 9 px on screen
          zone.hatch.setAttribute('width', hs); zone.hatch.setAttribute('height', hs);
          zone.hTint.setAttribute('width', hs); zone.hTint.setAttribute('height', hs);
          zone.hLine.setAttribute('d', `M0 0V${hs}`); zone.hLine.setAttribute('stroke-width', 2.6 / z);
          zNote.style.opacity = cfg.locked ? 1 : p(t, zone.at + 200, 400);
        }
        if (gTop) gTop.setAttribute('stroke-width', 4.6 / z);
        // points: crosshair arms close, ring shrinks, coordinates tick
        marks.forEach(m => {
          const q = project(m.loc[0], m.loc[1], P);
          const kl = cfg.locked ? 1 : p(t, m.at, 640, 'inOut');
          const far = cfg.armLen || 1e4;
          const clampX0 = F.x, clampX1 = F.x + F.w, clampY0 = F.y, clampY1 = F.y + FH;
          const ends = [[Math.max(clampX0, q.x - far), q.y], [Math.min(clampX1, q.x + far), q.y], [q.x, Math.max(clampY0, q.y - far)], [q.x, Math.min(clampY1, q.y + far)]];
          m.arms.forEach((a, i) => {
            const [ex, ey] = ends[i];
            const cx = lerp(ex, q.x, kl), cy = lerp(ey, q.y, kl);
            const gap = 20 * kl;                    // stop short of the ring
            const dxn = Math.sign(q.x - ex) * (i < 2 ? 1 : 0), dyn = Math.sign(q.y - ey) * (i < 2 ? 0 : 1);
            a.setAttribute('d', `M${ex} ${ey}L${cx - dxn * gap} ${cy - dyn * gap}`);
            a.setAttribute('opacity', kl > 0 ? 1 : 0);
          });
          m.rg.setAttribute('cx', q.x); m.rg.setAttribute('cy', q.y);
          m.rg.setAttribute('r', cfg.locked ? 24 : lerp(110, 24, ease.out(clamp((t - m.at) / 760))));
          m.rg.setAttribute('opacity', kl > 0 ? 1 : 0);
          const kd = cfg.locked ? 1 : p(t, m.at + 540, 200);
          m.tri.setAttribute('transform', `translate(${q.x} ${q.y})`); m.tri.setAttribute('opacity', kd);
          m.dot.setAttribute('cx', q.x); m.dot.setAttribute('cy', q.y + 1.5); m.dot.setAttribute('opacity', kd);
          // label beside the pin
          const kc = cfg.locked ? 1 : ease.quint(clamp((t - (m.at + 300)) / 1000));
          m.la.textContent = dmsText(m.pt.lat, 2, 'N', 'S', kc);
          m.lo.textContent = dmsText(m.pt.lon, 3, 'E', 'W', kc);
          const lw = m.lab.offsetWidth, lh = m.lab.offsetHeight;
          const dx = (m.pt.dx != null ? m.pt.dx : 46), dy = (m.pt.dy != null ? m.pt.dy : 0);
          m.lab.style.left = (m.side === 'left' ? q.x - dx - lw : q.x + dx) + 'px';
          m.lab.style.top = (q.y - lh / 2 + dy) + 'px';
          const kq = cfg.locked ? 1 : p(t, m.at + 260, 380);
          m.lab.style.opacity = kq; m.lab.style.transform = `translateY(${(1 - kq) * 14}px)`;
          if (cfg.clipH && q.y > F.y + FH - 40) {              // below the window (the closing's text block): hide the whole pin
            m.arms.forEach(a => a.setAttribute('opacity', 0)); m.rg.setAttribute('opacity', 0); m.tri.setAttribute('opacity', 0); m.dot.setAttribute('opacity', 0); m.lab.style.opacity = 0;
          }
        });
        // cartouche: centre of the frame as lon/lat, and the scale denominator, both ticking with the camera
        const cu = unproject(oX, P.oy, P);
        if (cart) {
          const kc = p(t, -150, 400);
          cart.e.style.opacity = kc;
          const lat = latOf(cu.y), lon = lonOf(cu.x);
          cart.cc.textContent = `${Math.abs(lat).toFixed(3)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(3)}°${lon >= 0 ? 'E' : 'W'}`;
          const kmPerPx = 111.32 / (PPD * P.z) / Math.max(0.6, 1);    // km per screen px at the focus
          const denom = Math.round(kmPerPx * 1e6 / 0.2646 / 1000) * 1000;
          cart.cs.textContent = '1 : ' + denom.toLocaleString('en-US');
        }
        if (sb) {
          const kmPerPx = 111.32 / (PPD * P.z);
          const nice = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
          let km = nice[0]; nice.forEach(nv => { if (nv / kmPerPx <= 330) km = nv; });
          const w = km / kmPerPx, ks = p(t, 100, 500);
          sb.r1.setAttribute('x', sb.bx); sb.r1.setAttribute('width', w / 2 * ks);
          sb.r2.setAttribute('x', sb.bx + w / 2 * ks); sb.r2.setAttribute('width', w / 2 * ks);
          sb.t2.style.left = (sb.bx + w) + 'px'; sb.t2.style.transform = 'translateX(-50%)';
          sb.t1.textContent = ''; sb.t2.textContent = km + ' km';
          sb.plate.style.width = (w + 100) + 'px';
          [sb.t0, sb.t1, sb.t2, sb.plate, sb.n3].forEach(e => { e.style.opacity = ks; });
          sb.n1.setAttribute('opacity', ks); sb.n2.setAttribute('opacity', ks);
        }
      },
    };
  };
})();
