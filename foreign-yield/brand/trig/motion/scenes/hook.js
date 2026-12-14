/* hook: frame one. Everything that matters is on screen at t = 0 (thumbnail),
   and already moving: a figure whose last digits are still rolling to a lock,
   a map backdrop mid-zoom with a crosshair closing on its first point.
   data (headline mode): { kicker, text: "Foreigners\n*can't own*\n*land* in\nThailand." }
   data (hero mode):     { figure: { text: "€45,000", locks: [0,0,260,440,620], size }, card: "...", small: "...", smallAt,
                           backdrop: { iso, points, zoom, tilt, view, ... } }
   *...* = datum red, \n = line break. */
(function () {
  const { p, el, sv, svgBox, draw, parseMarkup, kicker, typeBlock, counter } = TRIG.u;

  // shared by the closing scene, which returns to frame one
  TRIG.heroFrame = function (root, d, opts) {
    opts = opts || {};
    const V = d.__voice;
    const out = { renders: [], cues: [] };
    let map = null;
    if (d.backdrop) {
      const b = d.backdrop;
      if (b.countries) {                       // a world chart as the backdrop (all countries plotted by their own `at`)
        const wl = TRIG.worldLayer(root, Object.assign({
          frame: { x: 40, y: 300, w: 1000, h: 1040 }, sea: false, neatline: false, voice: V,
          view: { lon: 10, lat: 20, span: 360 },
        }, b, { world: b.__world }));
        out.renders.push(t => wl.render(opts.freezeMap ? 0 : t));
        out.cues = out.cues.concat(opts.freezeMap ? [] : wl.cues);
        out.map = wl;
      } else {
        map = TRIG.mapLayer(root, Object.assign({
          frame: { x: 40, y: 300, w: 1000, h: 1040 }, sea: false, neatline: false, cartouche: null, scaleBar: false, names: false,
          view: { cy: 0.74, fill: 0.5 }, zoom: { from: 0.2, to: 1, s: 0, d: 3600 }, tilt: { deg: 36, s: 1500, d: 1900 },
          ink: null, armLen: 300, voice: V,
        }, b, { geo: b.__geo }));
        out.renders.push(t => map.render(opts.freezeMap ? 0 : t));
        out.cues = out.cues.concat(opts.freezeMap ? [] : map.cues);
        out.map = map;
      }
    }
    const f = d.figure;
    if (f) {
      const nd = f.text.replace(/\D/g, '').length;
      const cnt = counter(root, {
        text: f.text, left: 80, top: f.top || 318, size: f.size || 230, fitW: 840, fillW: true,
        stretch: f.stretch || 100, weight: f.weight || 420, color: '#C8401E', z: 2,
        locks: opts.locked ? new Array(nd).fill(0) : f.locks, staticsPresent: true, hero: true, ls: f.ls,
      });
      out.counter = cnt;
      out.renders.push(t => cnt.render(t, 0));
      if (!opts.locked) out.cues.push({ t: cnt.lockEnd, event: 'counter-landing ' + f.text });
      out.figBottom = (f.top || 318) + cnt.size;
    }
    let y = out.figBottom ? out.figBottom + 6 : 330;
    if (d.card) {
      const c = typeBlock(root, { markup: d.card, left: 80, top: y, size: 48, lh: 1.08, cls: 'body', css: 'font-weight:520;color:#45596B;letter-spacing:-0.01em', fitW: 840, maxSize: 56, present: true, underline: false, z: 2 });
      out.renders.push(t => c.render(t));
      y += c.height + 14;
    }
    if (d.small) {
      const sm = typeBlock(root, {
        markup: d.small, left: 80, top: y, size: 56, lh: 1.05, cls: 'h', fitW: 840, maxSize: 64,
        at: opts.locked ? undefined : (d.smallAt != null ? d.smallAt : 1200), present: !!opts.locked, voice: V, underline: false, z: 2,
      });
      out.renders.push(t => sm.render(t));
      out.smallBottom = y + sm.height;
    }
    return out;
  };

  TRIG.scenes.hook = {
    build(root, d, ctx) {
      const V = d.__voice;
      if (d.figure) {
        const h = TRIG.heroFrame(root, d, {});
        return { render(t) { h.renders.forEach(r => r(t)); }, cues: h.cues };
      }
      // ---- headline mode: the text is set from t = 0, the accent is underlined as it is spoken
      const flat = parseMarkup(d.text || '').flat();
      const times = TRIG.matchWords(flat.map(w => w.w), V, 250, 260);
      let lastEm = -1; flat.forEach((w, i) => { if (w.em) lastEm = i; });
      const ulAt = lastEm >= 0 ? times[lastEm] + 250 : 600;
      const tb = typeBlock(root, { markup: d.text || '', left: 80, top: 0, size: 160, lh: 0.94, fitW: 840, minSize: 110, maxSize: 175, present: true, ulAt, underline: true });
      const bottom = d.bottom || 1290;
      const top = bottom - tb.height;
      tb.box.style.top = top + 'px';
      tb.box.setAttribute('data-hero', '');
      const kick = d.kicker ? kicker(root, d.kicker, top - 78) : null;
      // survey mark with a bearing line sweeping round its datum dot
      const mw = Math.max(160, Math.min(360, top - 120 - 330)), mx = 920 - mw + 20, my = Math.max(330, top - 100 - mw);
      const s0 = svgBox(root, `left:${mx}px;top:${my}px`, mw, mw);
      s0.setAttribute('viewBox', '0 0 100 100'); s0.setAttribute('data-bleed', '');
      const tri = sv(s0, 'path', { d: 'M50 9 L92 83 L8 83 Z', fill: 'none', stroke: '#14304A', 'stroke-width': 1.6 });
      const med = ['M50 83 V9', 'M8 83 L71 46', 'M92 83 L29 46'].map(dd => sv(s0, 'path', { d: dd, stroke: '#14304A', 'stroke-width': 0.5, fill: 'none', opacity: 0.55 }));
      const sweep = sv(s0, 'path', { d: 'M50 58.3 L50 4', stroke: '#C8401E', 'stroke-width': 0.7, fill: 'none' });
      sv(s0, 'circle', { cx: 50, cy: 58.3, r: 4.4, fill: '#C8401E' });
      const brg = el(root, 'abs mono', `left:${mx - 232}px;top:${my + mw / 2 - 14}px;font-size:28px;color:#C8401E;font-weight:600;letter-spacing:0.04em`, '');
      brg.setAttribute('data-lint', '');
      return {
        cues: [{ t: 0, event: 'line-draw-start (survey mark)' }, { t: ulAt, event: 'line-draw-start (accent underline)' }],
        render(t) {
          draw(tri, p(t, -200, 700, 'inOut'));
          med.forEach((m, i) => draw(m, p(t, 200 + i * 90, 500)));
          const ang = (Math.max(0, t) * 0.028 + 37) % 360;                       // bearing sweep, deg from north
          sweep.setAttribute('transform', `rotate(${ang.toFixed(2)} 50 58.3)`);
          brg.textContent = 'BRG ' + String(Math.floor(ang)).padStart(3, '0') + '.' + String(Math.floor((ang % 1) * 10)) + '°';
          if (kick) kick.render(t, -100);
          tb.render(t);
        },
      };
    },
  };
})();
