/* world: a Mercator survey chart where countries are plotted one by one as they are named, each
   filled by verdict, with camera stops that push in to a region and pull back out.
   data: { kicker, title: "Can a foreigner\n*own the land here?*",
           countries: [ { iso, name, verdict: "yes"|"limits"|"no"|"pending", label, at, side, dx, dy, lat, lon } ],
           legend: { yes, limits, no, none }, view: { lon, lat, span, cy }, stops: [ { lon, lat, span, at, ms } ],
           labelSpan (plates show while the span is at most this many degrees; default 150),
           note: "small line under the map", noteAt, sources: [ {n, text} ], sourceAt, readout: true, locked: true }
   span = degrees of longitude across the map window. Countries not listed stay plain paper ("not yet surveyed").
   The geometry arrives as data.__world, filled in by tools/reel/build.js. */
(function () {
  const { p, kicker, typeBlock, rail } = TRIG.u;

  TRIG.scenes.world = {
    build(root, d, ctx) {
      const W = d.__world;
      if (!W) throw new Error('world needs data.__world (build.js adds it)');
      const V = d.__voice;
      const kick = d.kicker ? kicker(root, d.kicker, 330) : null;
      let top = d.kicker ? 410 : 346, tb = null;
      if (d.title) {
        tb = typeBlock(root, { markup: d.title, left: 80, top, size: 96, lh: 0.97, fitW: 840, maxSize: 104, minSize: 56, present: true, underline: true, ulAt: d.titleAt != null ? d.titleAt : 300, voice: V });
        tb.box.setAttribute('data-hero', '');
        top += tb.height;
      } else top = 330;
      const fy = Math.round(top + 34), fb = d.note ? 1098 : 1166;
      const map = TRIG.worldLayer(root, {
        world: W, frame: { x: 80, y: fy, w: 920, h: fb - fy }, sea: true, neatline: true, readout: d.readout !== false,
        view: d.view, stops: d.stops, countries: d.countries, voice: V, labelSpan: d.labelSpan, locked: d.locked,
      });
      const note = d.note ? typeBlock(root, { markup: d.note, left: 80, top: fb + 18, size: 32, lh: 1.1, cls: 'body', css: 'font-weight:520;color:#45596B;white-space:nowrap', fitW: 840, maxSize: 32, minSize: 24, warnBelow: 24, present: true, underline: false }) : null;
      const lg = TRIG.worldLegend(root, d.note ? fb + 74 : 1190, d.legend);
      const src = rail(root, d.sources || [{ text: 'Natural Earth 1:50m · public domain' }], d.note ? 1290 : 1300);
      const srcAt = TRIG.at(d.sourceAt, V, 500, 'world sources');
      return {
        cues: map.cues,
        render(t) {
          if (kick) kick.render(t, -100);
          if (tb) tb.render(t);
          map.render(t);
          if (note) note.render(t);
          lg.render(t, 250);
          src.render(t, srcAt);
        },
      };
    },
  };
})();
