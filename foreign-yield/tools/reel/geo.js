// Map data for the locator layer, from Natural Earth (public domain):
//   admin-0 countries 1:50m, rivers 1:50m, bathymetry 200 m and 1000 m contours 1:10m,
//   populated places 1:10m (only to check point coordinates).
// chartFor('PRT', { bbox?, wide? }) ->
//   { iso, name, bbox:[w,s,e,n] (plane extent), cbox (country box), country:{rings},
//     neighbours:[{name,label,rings}], rivers:[line], depth:{200:[line],1000:[line]} }
// Data files live in tools/geo/data/ (node tools/geo/fetch-countries.js --all).
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'geo', 'data');
const cache = {};

function load(name, optional) {
  if (cache[name]) return cache[name];
  const f = path.join(DIR, name + '.geojson');
  if (!fs.existsSync(f)) { if (optional) return (cache[name] = []); throw new Error(`Natural Earth file missing: ${name}. Run: node tools/geo/fetch-countries.js --all`); }
  return (cache[name] = JSON.parse(fs.readFileSync(f, 'utf8')).features);
}
const polyRings = g => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []).map(p => p[0]);
const lines = g => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
const rbox = r => r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);
const round = (r, d = 3) => r.map(([x, y]) => [+x.toFixed(d), +y.toFixed(d)]);
const hit = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

// Douglas-Peucker, tolerance in degrees
function simplify(pts, eps) {
  if (pts.length < 4 || !eps) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = 0, mi = -1;
    const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = pts[i];
      let t = L ? ((x - x1) * dx + (y - y1) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
      if (d > md) { md = d; mi = i; }
    }
    if (md > eps && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// clip a polyline to a rectangle (Liang-Barsky per segment), returns polylines
function clipLine(pts, b) {
  const out = []; let cur = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const dx = x1 - x0, dy = y1 - y0; let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, x0 - b[0]], [dx, b[2] - x0], [-dy, y0 - b[1]], [dy, b[3] - y0]]) {
      if (p === 0) { if (q < 0) { ok = false; break; } }
      else { const r = q / p; if (p < 0) { if (r > t1) { ok = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { ok = false; break; } if (r < t1) t1 = r; } }
    }
    if (!ok) { cur = null; continue; }
    const a = [x0 + t0 * dx, y0 + t0 * dy], c = [x0 + t1 * dx, y0 + t1 * dy];
    if (!cur || t0 > 0) { cur = [a]; out.push(cur); }
    cur.push(c);
    if (t1 < 1) cur = null;
  }
  return out;
}

// ---- restricted-strip lines: which stretches of a country's edge are coast and which are land border.
// A grid index over the country's own ring segments answers "is this point within eps degrees of the edge".
function edgeIndex(rings, eps) {
  const C = 0.5, grid = new Map();
  rings.forEach(r => {
    for (let k = 0; k < r.length - 1; k++) {
      const [x0, y0] = r[k], [x1, y1] = r[k + 1];
      const i0 = Math.floor((Math.min(x0, x1) - eps) / C), i1 = Math.floor((Math.max(x0, x1) + eps) / C);
      const j0 = Math.floor((Math.min(y0, y1) - eps) / C), j1 = Math.floor((Math.max(y0, y1) + eps) / C);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const key = i + ',' + j; (grid.get(key) || grid.set(key, []).get(key)).push([x0, y0, x1, y1]); }
    }
  });
  return (x, y) => {
    const cell = grid.get(Math.floor(x / C) + ',' + Math.floor(y / C));
    if (!cell) return false;
    for (const [ax, ay, bx, by] of cell) {
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
      if (Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) <= eps) return true;
    }
    return false;
  };
}
// the runs of a polyline whose vertices all lie near the edge (a coastline or boundary line also runs past the country)
function nearRuns(pts, near) {
  const out = []; let cur = [];
  pts.forEach(([x, y]) => { if (near(x, y)) cur.push([x, y]); else { if (cur.length > 1) out.push(cur); cur = []; } });
  if (cur.length > 1) out.push(cur);
  return out;
}
function zoneLines(allRings) {
  const box = rbox(allRings.reduce((a, r) => a.concat(r), []));
  const pad = [box[0] - 0.2, box[1] - 0.2, box[2] + 0.2, box[3] + 0.2];
  const coastNear = edgeIndex(allRings, 0.12), borderNear = edgeIndex(allRings, 0.03);
  const coast = [], border = [];
  load('ne_50m_coastline').forEach(ft => lines(ft.geometry).forEach(l => { if (hit(rbox(l), pad)) nearRuns(l, coastNear).forEach(r => coast.push(round(r, 3))); }));
  load('ne_50m_admin_0_boundary_lines_land').forEach(ft => lines(ft.geometry).forEach(l => { if (hit(rbox(l), pad)) nearRuns(l, borderNear).forEach(r => border.push(round(r, 3))); }));
  return { coast, border };
}

// the whole world for the world layer: every country as simplified rings (Antarctica left out), with the
// Natural Earth label point. opts.eps = simplification tolerance in degrees (default 0.05).
function worldFor(opts = {}) {
  const eps = opts.eps || 0.05;
  const land = [];
  load('ne_50m_admin_0_countries').forEach(f => {
    if (f.properties.ADM0_A3 === 'ATA') return;
    const rings = polyRings(f.geometry).filter(r => r.length >= 4).map(r => round(simplify(r, eps), 2)).filter(r => r.length >= 4);
    if (!rings.length) return;
    land.push({ iso: f.properties.ADM0_A3, iso2: f.properties.ISO_A3, name: f.properties.NAME, label: [f.properties.LABEL_X, f.properties.LABEL_Y], rings });
  });
  return { land };
}

function chartFor(iso, opts = {}) {
  const feats = load('ne_50m_admin_0_countries');
  const f = feats.find(x => x.properties.ADM0_A3 === iso || x.properties.ISO_A3 === iso);
  if (!f) throw new Error('country not found in Natural Earth: ' + iso);
  const cr = polyRings(f.geometry).filter(r => r.length >= 4);
  const big = cr.reduce((a, r) => (r.length > a.length ? r : a), cr[0]);
  const cbox = rbox(big);                    // the mainland: islands do not size the frame
  const wx = opts.wide != null ? opts.wide : 22;     // plane extent: the country box plus this many degrees
  const bbox = opts.bbox || [cbox[0] - wx, cbox[1] - wx * 0.9, cbox[2] + wx, cbox[3] + wx * 0.9];
  const out = {
    iso, name: f.properties.NAME, bbox, cbox,
    country: { rings: cr.filter(r => hit(rbox(r), bbox)).map(r => round(simplify(r, 0.002), 3)) },
    neighbours: [], rivers: [], depth: {},
  };
  for (const g of feats) {
    if (g === f) continue;
    const rs = polyRings(g.geometry).filter(r => r.length >= 4 && hit(rbox(r), bbox));
    if (!rs.length) continue;
    const near = rs.some(r => hit(rbox(r), [cbox[0] - 3, cbox[1] - 3, cbox[2] + 3, cbox[3] + 3]));
    out.neighbours.push({ name: g.properties.NAME, label: [g.properties.LABEL_X, g.properties.LABEL_Y], rings: rs.map(r => round(simplify(r, near ? 0.002 : 0.03), 3)) });
  }
  if (opts.zone) out.zone = zoneLines(cr);
  const riv = [];
  load('ne_50m_rivers_lake_centerlines', true).forEach(r => lines(r.geometry).forEach(l => {
    clipLine(l, bbox).forEach(c => { if (c.length > 1) riv.push(round(simplify(c, 0.01), 3)); });
  }));
  out.rivers = riv;
  [[200, 'ne_10m_bathymetry_K_200'], [1000, 'ne_10m_bathymetry_J_1000']].forEach(([d, file]) => {
    const ls = [];
    load(file, true).forEach(ft => polyRings(ft.geometry).forEach(r => {
      if (!hit(rbox(r), bbox)) return;
      clipLine(r, bbox).forEach(c => { if (c.length > 1) ls.push(round(simplify(c, 0.04), 2)); });
    }));
    out.depth[d] = ls;
  });
  return out;
}

// populated-place coordinates (Natural Earth), to check or source a point
function place(name, adm0) {
  const all = load('ne_10m_populated_places_simple', true).filter(x => x.properties.name === name && (!adm0 || x.properties.adm0name === adm0));
  // Many towns share a name (Sydney is also in Canada, Melbourne also in Florida): always pass the country.
  if (all.length > 1) console.warn(`place("${name}") is ambiguous: ${all.map(x => x.properties.adm0name).join(', ')}. Pass the country as the second argument.`);
  const p = all[0];
  return p ? { name, lon: p.geometry.coordinates[0], lat: p.geometry.coordinates[1] } : null;
}
// ---- true-size reels: full-resolution rings of a shape spec { iso | isos, box? } and their farthest pair
function shapeRings(spec) {
  const isos = spec.isos || [spec.iso], out = [];
  load('ne_50m_admin_0_countries').forEach(f => {
    if (!isos.includes(f.properties.ADM0_A3) && !isos.includes(f.properties.ISO_A3)) return;
    polyRings(f.geometry).forEach(r => {
      if (r.length < 4) return;
      const cx = r.reduce((s, p) => s + p[0], 0) / r.length, cy = r.reduce((s, p) => s + p[1], 0) / r.length;
      if (!spec.box || (cx >= spec.box[0] && cx <= spec.box[2] && cy >= spec.box[1] && cy <= spec.box[3])) out.push(r);
    });
  });
  return out;
}
const R_EARTH = 6371.0088;
function greatCircle(a, b) {
  const rad = Math.PI / 180, p1 = a[1] * rad, p2 = b[1] * rad, dl = (b[0] - a[0]) * rad;
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}
// the two vertices farthest apart (great-circle), pruned by the convex-ish extremes first so thousands of points stay quick
function diameter(rings) {
  const pts = rings.flat();
  let best = { km: 0, from: null, to: null };
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const d = greatCircle(pts[i], pts[j]);
    if (d > best.km) best = { km: d, from: pts[i], to: pts[j] };
  }
  return best;
}
module.exports = { chartFor, place, worldFor, shapeRings, diameter, greatCircle };
