/* ==========================================================================
   aea: true-size geometry for the voiceless reach reels (no DOM).
   Every shape is projected with a Lambert azimuthal EQUAL-AREA projection centred on its own centre
   (the middle of its bounding box), so a kilometre is a kilometre everywhere on it. Shape A and
   region B are each projected on their own centre and then drawn at one shared scale (px per km).
   Distances are great-circle (spherical earth, R = 6371.0088 km), never read off the projection.
   ========================================================================== */
(function () {
  const R = 6371.0088, rad = Math.PI / 180, deg = 180 / Math.PI;

  // Lambert azimuthal equal-area about (lon0, lat0): [lon, lat] -> [x, y] km, y pointing down
  function aea(lon0, lat0) {
    const l0 = lon0 * rad, f0 = lat0 * rad, s0 = Math.sin(f0), c0 = Math.cos(f0);
    const f = (lon, lat) => {
      const ph = lat * rad, dl = lon * rad - l0, s = Math.sin(ph), c = Math.cos(ph), cd = Math.cos(dl);
      const k = Math.sqrt(2 / Math.max(1e-9, 1 + s0 * s + c0 * c * cd));
      return [R * k * c * Math.sin(dl), -R * k * (c0 * s - s0 * c * cd)];
    };
    f.inv = (x, y) => {
      y = -y;
      const rho = Math.hypot(x, y);
      if (rho < 1e-9) return [lon0, lat0];
      const c = 2 * Math.asin(Math.min(1, rho / (2 * R))), sc = Math.sin(c), cc = Math.cos(c);
      return [(l0 + Math.atan2(x * sc, rho * c0 * cc - y * s0 * sc)) * deg, Math.asin(cc * s0 + y * sc * c0 / rho) * deg];
    };
    return f;
  }
  // great-circle distance in km between [lon, lat] points
  function gc(a, b) {
    const p1 = a[1] * rad, p2 = b[1] * rad, dl = (b[0] - a[0]) * rad;
    const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  const bbox = rings => {
    let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18;
    rings.forEach(r => r.forEach(([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }));
    return [x0, y0, x1, y1];
  };
  const mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const ringCentre = r => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
  const inBox = (c, b) => c[0] >= b[0] && c[0] <= b[2] && c[1] >= b[1] && c[1] <= b[3];
  const ll = p => (Array.isArray(p) ? p : [p.lon, p.lat]);

  // the rings of a shape spec { iso | isos, box? } from the world data (box keeps the rings whose centre lies in it)
  function pick(W, spec) {
    const isos = spec.isos || [spec.iso], rings = [];
    let name = '';
    W.land.forEach(l => {
      if (isos.includes(l.iso) || isos.includes(l.iso2)) {
        name = name || l.name;
        l.rings.forEach(r => { if (!spec.box || inBox(ringCentre(r), spec.box)) rings.push(r); });
      }
    });
    return { rings, name, isos };
  }
  const pathOf = (rings, k, ox, oy) => rings.map(r => 'M' + r.map(([x, y]) => ((x - ox) * k).toFixed(1) + ' ' + ((y - oy) * k).toFixed(1)).join('L') + 'Z').join('');

  // sides of a lon/lat box sampled into points (for the extent of a focus region)
  function boxPoints(b) {
    const out = [];
    for (let i = 0; i <= 8; i++) { const a = b[0] + (b[2] - b[0]) * i / 8, c = b[1] + (b[3] - b[1]) * i / 8; out.push([a, b[1]], [a, b[3]], [b[0], c], [b[2], c]); }
    return out;
  }

  // ----- overlay layout: shape A lifted onto region B at one scale -----
  // d: { shape:{iso|isos,box,label}, over:{iso|isos,box,label,focus,at,nudge,fit}, rotate, measure:{from,to}, __diam:{shape,over} }
  function overlay(d, W, win) {
    const A = pick(W, d.shape), B = pick(W, d.over);
    if (!A.rings.length || !B.rings.length) throw new Error('overlay: shape or region has no rings');
    A.c = mid(bbox(A.rings));
    const focus = d.over.focus || null;
    B.c = focus ? mid(focus) : mid(bbox(B.rings));
    const pa = aea(A.c[0], A.c[1]), pb = aea(B.c[0], B.c[1]);
    A.km = A.rings.map(r => r.map(([x, y]) => pa(x, y)));
    B.km = B.rings.map(r => r.map(([x, y]) => pb(x, y)));
    A.box = bbox(A.km); A.off = mid(A.box);                       // pivot: the middle of A's box, km from A's projection centre
    const endpoints = (m, auto) => {
      if (!m) return null;
      const from = m.from === 'auto' ? auto && auto.from : ll(m.from), to = m.to === 'auto' ? auto && auto.to : ll(m.to);
      if (!from || !to) throw new Error('overlay: measure "auto" needs the diameter from build.js');
      return { from, to, km: gc(from, to), text: m.text };
    };
    A.meas = endpoints(d.measure, d.__diam && d.__diam.shape);
    B.meas = endpoints(d.over.measure, d.__diam && d.__diam.over);
    // placement of A on B: rotate about A's box middle by `rotate` degrees clockwise, or fit A's measured line onto a line of B
    let th = (d.rotate || 0) * rad, T;
    const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
    if (d.over.fit) {
      if (!A.meas) throw new Error('overlay: over.fit needs shape.measure');
      const fa = pa(...A.meas.from), ta = pa(...A.meas.to), fb = pb(...ll(d.over.fit.from)), tb = pb(...ll(d.over.fit.to));
      th = Math.atan2(tb[1] - fb[1], tb[0] - fb[0]) - Math.atan2(ta[1] - fa[1], ta[0] - fa[0]);
      const r0 = rot(fa, th); T = [fb[0] - r0[0], fb[1] - r0[1]];
    } else {
      const at = d.over.at ? pb(...ll(d.over.at)) : [0, 0], r0 = rot(A.off, th);
      T = [at[0] - r0[0], at[1] - r0[1]];
    }
    if (d.over.nudge) { T[0] += d.over.nudge[0]; T[1] += d.over.nudge[1]; }
    const toB = p => { const q = rot(p, th); return [q[0] + T[0], q[1] + T[1]]; };    // a point in A's km -> B's km
    const aFinal = A.km.map(r => r.map(toB));
    // extents
    const fp = focus ? boxPoints(focus).map(q => pb(...q)) : [];
    const bExt = focus ? bbox([fp]) : bbox(B.km);
    const fb = bbox(aFinal);
    const uni = [Math.min(bExt[0], fb[0]), Math.min(bExt[1], fb[1]), Math.max(bExt[2], fb[2]), Math.max(bExt[3], fb[3])];
    const view = mid(uni);
    const pad = d.pad != null ? d.pad : 64;
    const homeW = A.box[2] - A.box[0], homeH = A.box[3] - A.box[1];
    const k = d.scale || Math.min((win.w - 2 * pad) / Math.max(homeW, uni[2] - uni[0]), (win.h - 2 * pad) / Math.max(homeH, uni[3] - uni[1]));
    // context countries in each plane
    const ctx = (proj, c, off, skip) => {
      const out = [];
      W.land.forEach(l => {
        if (skip.some(i => i === l.iso || i === l.iso2)) return;
        l.rings.forEach(r => { if (gc(ringCentre(r), c) < 7000) out.push(r.map(([x, y]) => proj(x, y))); });
      });
      return out;
    };
    const skipA = A.isos, skipB = B.isos;
    // B's rings, plus the other countries of the region's neighbourhood
    const homeCtx = ctx(pa, A.c, A.off, A.isos);
    const awayCtx = ctx(pb, B.c, view, B.isos.concat(A.isos));
    return { k, A, B, th, T, toB, view, aFinal, homeCtx, awayCtx, pa, pb, uni, bExt, gc, km2mi: 0.621371, rot };
  }

  // a "nice" length (1, 2 or 5 times a power of ten) whose drawn width lands between lo and hi px
  function niceLen(pxPerUnit, lo, hi) {
    for (let e = -3; e < 8; e++) for (const m of [1, 2, 5]) { const v = m * Math.pow(10, e); if (v * pxPerUnit >= lo) return v * pxPerUnit <= hi ? v : v; }
    return 1;
  }
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const round10 = n => Math.round(n / 10) * 10;

  window.AEA = { R, aea, gc, bbox, mid, pick, pathOf, overlay, niceLen, fmt, round10, ringCentre, inBox, ll };
})();
