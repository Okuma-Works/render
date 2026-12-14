/* locator: a real zoom. Start wide on a graticule, push in to the country as its
   outline inks in, tilt the plane into perspective, then drop crosshairs on named
   points with their coordinates ticking. Names, pins and readouts stay flat.
   data: { iso, name, points: [ { name, lat, lon, at, side } ], point (single, old form),
           zone: { coastKm, borderKm, at, ms, style: "hatch"|"flat" } the restricted strip, plotted inward from the coast and borders
           (needs the coastline files: node tools/geo/fetch-countries.js --all), seas: not used now, sources: [ {text} ], zoom, tilt, view, ink, lockAt (old) }
   The geometry arrives as data.__geo, filled in by tools/reel/build.js. */
(function () {
  const { rail, kicker, p } = TRIG.u;

  TRIG.scenes.locator = {
    build(root, d, ctx) {
      const G = d.__geo;
      if (!G) throw new Error('locator needs data.__geo (build.js adds it from the iso code)');
      const V = d.__voice;
      const pts = (d.points || (d.point ? [Object.assign({ at: d.lockAt != null ? d.lockAt : 2900 }, d.point)] : [])).map(x => Object.assign({}, x));
      const map = TRIG.mapLayer(root, Object.assign({
        geo: G, frame: { x: 80, y: 316, w: 920, h: 960 }, sea: true, neatline: true,
        cartouche: { name: d.name || G.name }, scaleBar: true, names: true,
        view: { cy: 0.6, fill: 0.62 }, zoom: { from: 0.2, to: 1, s: -250, d: 2400 }, tilt: { deg: 40, s: 1100, d: 1800 },
        ink: { s: 350, d: 1700 }, points: pts, voice: V, zone: d.zone,
      }, d.map || {}, d.zoom ? { zoom: Object.assign({ from: 0.2, to: 1, s: -250, d: 2400 }, d.zoom) } : {}, d.tilt ? { tilt: Object.assign({ deg: 30, s: 1200, d: 1700 }, d.tilt) } : {}));
      const src = rail(root, d.sources || [{ text: 'Natural Earth 1:50m · public domain' }], 1300);
      const srcAt = TRIG.at(d.sourceAt, V, 500, 'locator sources');
      return {
        cues: map.cues,
        render(t) { map.render(t); src.render(t, srcAt); },
      };
    },
  };
})();
