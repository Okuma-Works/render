/* ==========================================================================
   world layer: a Mercator survey chart on which listed countries are plotted one
   after another, each when its name is spoken: outline inked, fill swept in, a
   survey triangle on its label point, a flat label with a short verdict word.
   A camera of stops (centre, span) pushes in to regions as they are named.
   Mercator keeps shapes true at every zoom, so one plane serves the world view and a
   close push on a single country. Names, markers and readouts are flat overlays.
   cfg: { world:{land:[{iso,iso2,name,label,rings}]}, frame:{x,y,w,h}, sea, neatline, readout,
          view:{lon,lat,span}, stops:[{lon,lat,span,at,ms}], voice, locked,
          countries:[{iso,name,verdict:"yes"|"limits"|"no",label,at,side,dx,dy,lat,lon}] }
   Fills: yes = solid ink, limits = red hatch, no = solid datum red (the label carries the word too).
   Not wrapped at the antimeridian. Antarctica is left out.
   ========================================================================== */
(function () {
  const { p, clamp, lerp, ease, el, sv, svgBox, draw, pen } = TRIG.u;
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3', LAND = '#F4F2EB';
  const U = 4;                                           // plane px per degree of longitude
  const merc = lat => { const f = Math.max(-80, Math.min(84, lat)) * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + f / 2)) * 180 / Math.PI; };
  const unmerc = m => (2 * Math.atan(Math.exp(m * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI;
  const PX = lon => lon * U, PY = lat => -merc(lat) * U;
  const VCOL = { yes: INK, limits: RED, no: RED };
  const WORD = { yes: 'Yes', limits: 'Limits', no: 'No' };
  let uid = 0;

  // legend: a swatch and a label per verdict, plus "not yet surveyed", two by two; returns { render(t, at) }
  function swatch(kind) {
    const s = svgBox(document.createElement('div'), '', 36, 36);
    s.style.cssText = 'position:relative;flex:none;overflow:visible';
    const r = (fill, stroke, extra) => sv(s, 'rect', Object.assign({ x: 1.5, y: 1.5, width: 33, height: 33, fill, stroke, 'stroke-width': 3 }, extra || {}));
    if (kind === 'yes') r(INK, INK);
    else if (kind === 'no') r(RED, INK);
    else if (kind === 'limits') {
      r(RED, INK, { 'fill-opacity': 0.12 });
      [9, 18, 27, 36, 45, 54].forEach(c => sv(s, 'path', { d: c <= 33 ? `M${c} 1.5L1.5 ${c}` : `M33 ${c - 33}L${c - 33} 33`, stroke: RED, 'stroke-width': 2.6, fill: 'none' }));
    } else r(LAND, INK);
    return s;
  }
  TRIG.worldLegend = function (parent, y, legend) {
    const lg = Object.assign({ yes: 'Foreigners can own', limits: 'With limits', no: 'No foreign title', none: 'Not yet surveyed' }, legend || {});
    const items = ['yes', 'limits', 'no', 'none'].map((k, i) => {
      const e = el(parent, 'abs', `left:${80 + (i % 2) * 430}px;top:${y + Math.floor(i / 2) * 48}px;display:flex;align-items:center;gap:14px;opacity:0`);
      e.appendChild(swatch(k));
      const t = el(e, 'mono', 'font-size:24px;letter-spacing:0.03em;white-space:nowrap;text-transform:uppercase', lg[k]);
      t.setAttribute('data-lint', '');
      return e;
    });
    return { render(t, at) { items.forEach((e, i) => { const q = p(t, at + i * 110, 360); e.style.opacity = q; e.style.transform = `translateY(${(1 - q) * 10}px)`; }); } };
  };

  TRIG.worldLayer = function (parent, cfg) {
    const F = cfg.frame, W = cfg.world, V = cfg.voice, id = 'wl' + (++uid);
    const view = Object.assign({ lon: 10, lat: 20, span: 360 }, cfg.view || {});
    const FH = cfg.clipH || F.h;
    const LS = cfg.labelSpan || 150;                       // plates are fully visible while the span is at most this many degrees
    const OY = F.h * (view.cy != null ? view.cy : 0.5);   // where the view centre sits in the window
    const mk = o => ({ x: PX(o.lon), y: PY(o.lat), lz: Math.log(F.w / (o.span * U)) });
    const poses = [Object.assign(mk(view), { at: -1e9, ms: 1 })];
    (cfg.stops || []).map((s, i) => Object.assign(mk(s), { at: TRIG.at(s.at, V, 1200 + i * 1500, 'world stop ' + (i + 1)), ms: s.ms || 1100 }))
      .sort((a, b) => a.at - b.at).forEach(s => poses.push(s));
    function poseAt(t) {
      let cur = poses[0];
      for (let i = 1; i < poses.length; i++) {
        const a = poses[i - 1], b = poses[i];
        if (t <= b.at) break;
        const k = ease.inOut(clamp((t - b.at) / b.ms));
        cur = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), lz: lerp(a.lz, b.lz, k) };
        if (k < 1) break;
      }
      return cur;
    }

    // ----- DOM: frame (clip) > svg > plane group
    const frame = el(parent, 'abs', `z-index:1;left:${F.x}px;top:${F.y}px;width:${F.w}px;height:${FH}px;overflow:hidden;${cfg.sea ? 'background:#CFE0E0' : ''}`);
    const S = svgBox(frame, 'left:0;top:0;overflow:hidden', F.w, F.h);
    const defs = sv(S, 'defs');
    const hatch = sv(defs, 'pattern', { id: id + 'h', patternUnits: 'userSpaceOnUse', width: 10, height: 10, patternTransform: 'rotate(45)' });
    const hTint = sv(hatch, 'rect', { x: 0, y: 0, width: 10, height: 10, fill: RED, 'fill-opacity': 0.12 });
    const hLine = sv(hatch, 'path', { d: 'M0 0V10', stroke: RED, 'stroke-width': 3 });
    const plane = sv(S, 'g', {});
    const dpath = rings => rings.map(r => 'M' + r.map(([lo, la]) => PX(lo).toFixed(1) + ' ' + PY(la).toFixed(1)).join('L') + 'Z').join('');
    const gBase = sv(plane, 'g', { fill: LAND, stroke: INK, 'stroke-linejoin': 'round' });
    const gGrat = sv(plane, 'g', { fill: 'none', stroke: INK });
    const gCt = sv(plane, 'g', { 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    const isoOf = c => c.iso;
    const find = iso => W.land.find(x => x.iso === iso || x.iso2 === iso);
    const listed = (cfg.countries || []).map((c, i) => {
      const g = find(c.iso);
      if (!g) { TRIG.warn('world: country not found in Natural Earth: ' + c.iso); return null; }
      return { c, g, i };
    }).filter(Boolean);
    const listedIso = new Set(listed.map(x => x.g.iso));
    W.land.forEach(g => { if (!listedIso.has(g.iso)) sv(gBase, 'path', { d: dpath(g.rings), 'stroke-opacity': 0.5 }); });
    for (let lo = -180; lo <= 180; lo += 30) sv(gGrat, 'path', { d: `M${PX(lo)} ${PY(-58)}V${PY(80)}` });
    for (let la = -30; la <= 60; la += 30) sv(gGrat, 'path', { d: `M${PX(-180)} ${PY(la)}H${PX(180)}` });
    sv(gGrat, 'path', { d: `M${PX(-180)} 0H${PX(180)}`, 'stroke-opacity': 0 });

    // ----- listed countries: fill (swept in) + outline (inked)
    const ovs = svgBox(parent, 'left:0;top:0;z-index:3;will-change:transform', 1080, 1920);
    const nl = cfg.neatline ? sv(ovs, 'path', { d: `M${F.x} ${F.y}H${F.x + F.w}V${F.y + FH}H${F.x}Z`, fill: 'none', stroke: INK, 'stroke-width': 3.5 }) : null;
    const items = listed.map(({ c, g, i }) => {
      const d = dpath(g.rings);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      g.rings.forEach(r => r.forEach(([lo, la]) => { x0 = Math.min(x0, PX(lo)); x1 = Math.max(x1, PX(lo)); y0 = Math.min(y0, PY(la)); y1 = Math.max(y1, PY(la)); }));
      const cp = sv(defs, 'clipPath', { id: `${id}c${i}` });
      const rect = sv(cp, 'rect', { x: x0 - 1, y: y0 - 1, width: 0, height: y1 - y0 + 2 });
      const fg = sv(gCt, 'g', { 'clip-path': `url(#${id}c${i})` });
      const v = c.verdict || 'limits';
      if (v !== 'pending') sv(fg, 'path', { d, fill: v === 'yes' ? INK : v === 'no' ? RED : `url(#${id}h)`, stroke: 'none' });   // pending: outlined, not yet filled
      const out = sv(gCt, 'path', { d, fill: 'none', stroke: INK });
      const at = TRIG.at(c.at, V, 600 + i * 1400, 'world country ' + (c.name || c.iso));
      // survey triangle on the label point
      const ll = [c.lon != null ? c.lon : g.label[0], c.lat != null ? c.lat : g.label[1]];
      const ring = sv(ovs, 'circle', { r: 70, fill: 'none', stroke: RED, 'stroke-width': 3, opacity: 0 });
      const lead = sv(ovs, 'path', { d: 'M0 0', fill: 'none', stroke: INK, 'stroke-width': 2.5, opacity: 0 });
      const tri = sv(ovs, 'path', { d: 'M0 -15L13 8H-13Z', fill: PAPER, stroke: INK, 'stroke-width': 3, opacity: 0 });
      const dot = sv(ovs, 'circle', { r: 3.8, fill: RED, opacity: 0 });
      const word = (c.label != null ? c.label : (cfg.words && cfg.words[v]) || WORD[v]);
      const lab = el(parent, 'abs', `background:${PAPER};border:2.5px solid ${INK};padding:8px 13px 9px;white-space:nowrap;opacity:0;z-index:4;will-change:transform`,
        `<div data-lint style="font-weight:680;font-size:36px;letter-spacing:-0.015em;line-height:1">${c.name || g.name}</div>` +
        (v === 'pending' ? '' : `<div class="mono" data-lint style="font-size:24px;letter-spacing:0.05em;color:${VCOL[v]};font-weight:650;margin-top:6px;line-height:1.1;text-transform:uppercase">${word}</div>`));
      lab.setAttribute('data-overlap-ok', '');
      return { c, v, d, x0, x1, y0, y1, rect, out, at, ll, mx: PX(ll[0]), my: PY(ll[1]), ring, lead, tri, dot, lab, side: c.side || 'right' };
    });
    // readout (centre coordinates and span, ticking with the camera)
    let ro = null;
    if (cfg.readout) {
      const e = el(parent, 'abs', `z-index:4;left:${F.x + 16}px;top:${F.y + FH - 90}px;background:${PAPER};border:2.5px solid ${INK};padding:9px 14px 10px;opacity:0`,
        `<div class="mono" data-lint style="font-size:23px;letter-spacing:0.03em;line-height:1.25;color:#45596B"><span class="rc"></span><br><span class="rs"></span></div>`);
      e.setAttribute('data-overlap-ok', '');
      ro = { e, rc: e.querySelector('.rc'), rs: e.querySelector('.rs') };
    }
    const cues = [];
    items.forEach(it => cues.push({ t: it.at, event: 'country-plotted ' + (it.c.name || it.c.iso) + ' (' + it.v + ')' }));
    poses.slice(1).forEach((s, i) => cues.push({ t: s.at, event: 'camera-move to stop ' + (i + 1) }));

    return {
      cues, poseAt, items,
      render(t) {
        if (cfg.freeze != null) t = cfg.freeze;
        const P = poseAt(t), z = Math.exp(P.lz);
        plane.setAttribute('transform', `translate(${F.w / 2} ${OY}) scale(${z}) translate(${-P.x} ${-P.y})`);
        const sx = x => F.x + F.w / 2 + (x - P.x) * z, sy = y => F.y + OY + (y - P.y) * z;
        gBase.setAttribute('stroke-width', 1.3 / z);
        gGrat.setAttribute('stroke-width', 1.3 / z); gGrat.setAttribute('stroke-opacity', 0.26);
        gCt.setAttribute('stroke-width', 3 / z);
        const labelK = clamp((LS * 1.5 - F.w / (z * U)) / (LS * 0.5));   // plates fade out when the camera is pulled far back
        const hs = 9 / z;
        hatch.setAttribute('width', hs); hatch.setAttribute('height', hs);
        hTint.setAttribute('width', hs); hTint.setAttribute('height', hs);
        hLine.setAttribute('d', `M0 0V${hs}`); hLine.setAttribute('stroke-width', 2.8 / z);
        if (nl) draw(nl, p(t, -250, 600, 'inOut'));
        items.forEach(it => {
          const lk = cfg.locked;
          const ko = lk ? 1 : p(t, it.at, 520, 'inOut');
          draw(it.out, ko);
          const kf = lk ? 1 : p(t, it.at + 240, 640, 'inOut');
          it.rect.setAttribute('width', (it.x1 - it.x0 + 2) * kf);
          // marker, ring, leader, label
          const qx = sx(it.mx), qy = sy(it.my);
          const m = 22;
          const vf = clamp(Math.min(qx - (F.x + m), F.x + F.w - m - qx, qy - (F.y + m), F.y + FH - m - qy) / 30);
          const kd = lk ? 1 : p(t, it.at + 160, 220);
          it.tri.setAttribute('transform', `translate(${qx} ${qy})`); it.tri.setAttribute('opacity', kd * vf);
          it.dot.setAttribute('cx', qx); it.dot.setAttribute('cy', qy + 1.5); it.dot.setAttribute('opacity', kd * vf);
          const kr = lk ? 0 : (t > it.at ? 1 - p(t, it.at + 900, 400, 'linear') : 0);
          it.ring.setAttribute('cx', qx); it.ring.setAttribute('cy', qy);
          it.ring.setAttribute('r', lerp(80, 20, ease.out(clamp((t - it.at) / 700))));
          it.ring.setAttribute('opacity', kr * vf);
          const lw = it.lab.offsetWidth, lh = it.lab.offsetHeight;
          const dx = it.c.dx != null ? it.c.dx : 40, dy = it.c.dy != null ? it.c.dy : 0;
          let lx, ly;
          if (it.side === 'left') { lx = qx - dx - lw; ly = qy - lh / 2 + dy; }
          else if (it.side === 'up') { lx = qx - lw / 2 + (it.c.dx || 0); ly = qy - 34 - lh + dy; }
          else if (it.side === 'down') { lx = qx - lw / 2 + (it.c.dx || 0); ly = qy + 34 + dy; }
          else { lx = qx + dx; ly = qy - lh / 2 + dy; }
          lx = clamp(lx, 84, 916 - lw); ly = clamp(ly, F.y + 6, F.y + FH - 6 - lh);
          it.lab.style.left = lx + 'px'; it.lab.style.top = ly + 'px';
          const kq = (lk ? 1 : p(t, it.at + 220, 380)) * labelK;
          it.lab.style.opacity = kq * vf; it.lab.style.transform = `translateY(${(1 - kq) * 12}px)`;
          // leader from the triangle to the nearest point of the plate
          const nx = clamp(qx, lx, lx + lw), ny = clamp(qy, ly, ly + lh);
          const dist = Math.hypot(nx - qx, ny - qy);
          if (dist > 24) {
            const ux = (nx - qx) / dist, uy = (ny - qy) / dist;
            it.lead.setAttribute('d', `M${qx + ux * 18} ${qy + uy * 18}L${nx} ${ny}`);
            it.lead.setAttribute('opacity', kq * vf);
          } else it.lead.setAttribute('opacity', 0);
        });
        if (ro) {
          ro.e.style.opacity = p(t, -150, 400);
          const lat = unmerc(-P.y / U), lon = P.x / U;
          ro.rc.textContent = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;
          ro.rs.textContent = `SPAN ${(F.w / (z * U)).toFixed(0)}°`;
        }
      },
    };
  };
})();
