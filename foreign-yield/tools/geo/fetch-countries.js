// Downloads the Natural Earth admin-0 country outlines (public domain) into tools/geo/data/.
// usage: node tools/geo/fetch-countries.js [50m|110m|10m] [--all]     (default 50m)
// Source: Natural Earth, https://www.naturalearthdata.com/ , via the nvkelso/natural-earth-vector GeoJSON mirror.
// Licence: public domain. No attribution required; the reels credit "Natural Earth" anyway.
const fs = require('fs'), path = require('path');
// --all also fetches rivers (1:50m), bathymetry 200 m and 1000 m (1:10m) and populated places (1:10m), used by the locator,
// plus the 1:50m coastline and land boundary lines, which the map layer's `zone` (restricted strip) needs to tell coast from border.
// --only <name> fetches a single file (for example --only ne_50m_coastline) instead of the set.
const all = process.argv.includes('--all');
const scale = process.argv.slice(2).find(a => /^\d+m$/.test(a)) || '50m';
let names = [`ne_${scale}_admin_0_countries`];
if (all) names.push('ne_50m_rivers_lake_centerlines', 'ne_10m_bathymetry_K_200', 'ne_10m_bathymetry_J_1000', 'ne_10m_populated_places_simple', 'ne_50m_coastline', 'ne_50m_admin_0_boundary_lines_land');
const only = process.argv.indexOf('--only');
if (only > 0) names = [process.argv[only + 1]];
(async () => {
  fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
  for (const n of names) {
    const url = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/${n}.geojson`;
    const out = path.join(__dirname, 'data', n + '.geojson');
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    fs.writeFileSync(out, Buffer.from(await r.arrayBuffer()));
    console.log('wrote', out);
  }
})().catch(e => { console.error(e); process.exit(1); });
