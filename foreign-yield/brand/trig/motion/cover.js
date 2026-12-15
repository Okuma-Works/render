/* Series cover. Three styles, picked per episode in reel.json ("coverStyle"):
     ink    paper type on a survey-ink ground
     paper  ink type on paper, the figure and the stamp in datum red
     map    the country outline large, a crosshair on the first point
   Everything important sits inside the grid crop (y 240-1680 of 1080x1920). */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const INK = '#14304A', RED = '#C8401E', PAPER = '#EEEBE3', LIFT = '#F2A083';
  const stage = document.getElementById('stage');
  const el = (cls, css, html, parent) => { const d = document.createElement('div'); d.className = cls || ''; d.style.cssText = css || ''; if (html != null) d.innerHTML = html; (parent || stage).appendChild(d); return d; };
  const sv = (parent, tag, a) => { const n = document.createElementNS(NS, tag); for (const k in a) n.setAttribute(k, a[k]); parent.appendChild(n); return n; };
  // set a one-line text so it is exactly `w` wide (within min/max font size)
  function fitW(e, w, min, max) {
    e.style.fontSize = '100px';
    const k = e.getBoundingClientRect().width / 100;
    e.style.fontSize = Math.max(min, Math.min(max, w / k)) + 'px';
  }

  // world cover (coverStyle "map" with cover.countries): the figure large, a line under it, the Mercator world with the listed
  // countries filled by verdict (ink = yes, red hatch = limits, red = no) and a survey triangle on each, then a small legend
  function worldCover(d, c) {
    const LAND = '#F4F2EB', U = 920 / 372;
    const merc = lat => { const f = Math.max(-80, Math.min(84, lat)) * Math.PI / 180; return Math.log(Math.tan(Math.PI / 4 + f / 2)) * 180 / Math.PI; };
    el('cv mono', `left:80px;top:376px;font-size:30px;font-weight:600;letter-spacing:0.09em;color:${c.soft}`, d.kicker || '');
    const fg2 = el('cv', `left:80px;top:424px;font-weight:420;font-stretch:100%;letter-spacing:-0.03em;color:${RED}`, d.figure);
    fitW(fg2, 880, 80, 420);
    const fh = parseFloat(fg2.style.fontSize);
    const ly = 424 + fh * 1.02;
    const ln = el('cv', `left:80px;top:${ly}px;font-size:52px;font-weight:560;line-height:1.08;letter-spacing:-0.012em;color:${INK}`, String(d.line || '').replace(/\n/g, '<br>'));
    const mh = 520, my = Math.max(ly + 52 * 2.16 + 56, 900), mx = 80;
    const ms = document.createElementNS(NS, 'svg'); ms.setAttribute('width', 1080); ms.setAttribute('height', 1920); ms.style.cssText = 'position:absolute;left:0;top:0'; stage.appendChild(ms);
    const defs = sv(ms, 'defs');
    const cp = sv(defs, 'clipPath', { id: 'wcc' }); sv(cp, 'rect', { x: mx, y: my, width: 920, height: mh });
    const pat = sv(defs, 'pattern', { id: 'wch', patternUnits: 'userSpaceOnUse', width: 9, height: 9, patternTransform: 'rotate(45)' });
    sv(pat, 'rect', { x: 0, y: 0, width: 9, height: 9, fill: RED, 'fill-opacity': 0.12 }); sv(pat, 'path', { d: 'M0 0V9', stroke: RED, 'stroke-width': 2.8 });
    sv(ms, 'rect', { x: mx, y: my, width: 920, height: mh, fill: '#CFE0E0' });
    const X = lo => mx + 460 + lo * U, Y = la => my + mh / 2 + (merc(28) - merc(la)) * U;
    const path = rs => rs.map(r => 'M' + r.map(([a, b]) => X(a).toFixed(1) + ' ' + Y(b).toFixed(1)).join('L') + 'Z').join('');
    const g = sv(ms, 'g', { 'clip-path': 'url(#wcc)' });
    const listed = new Map(d.countries.map(k => [k.iso, k]));
    d.world.land.forEach(l => {
      const k = listed.get(l.iso) || listed.get(l.iso2);
      if (!k) sv(g, 'path', { d: path(l.rings), fill: LAND, stroke: INK, 'stroke-opacity': 0.5, 'stroke-width': 1.3, 'stroke-linejoin': 'round' });
    });
    d.world.land.forEach(l => {
      const k = listed.get(l.iso) || listed.get(l.iso2);
      if (!k) return;
      sv(g, 'path', { d: path(l.rings), fill: k.verdict === 'yes' ? INK : k.verdict === 'no' ? RED : 'url(#wch)', stroke: INK, 'stroke-width': 3, 'stroke-linejoin': 'round' });
    });
    d.countries.forEach(k => {
      const l = d.world.land.find(x => x.iso === k.iso || x.iso2 === k.iso); if (!l) return;
      const lo = k.lon != null ? k.lon : l.label[0], la = k.lat != null ? k.lat : l.label[1];
      const t = sv(ms, 'g', { transform: `translate(${X(lo)} ${Y(la)})` });
      sv(t, 'path', { d: 'M0 -17L15 9H-15Z', fill: PAPER, stroke: INK, 'stroke-width': 3.5 }); sv(t, 'circle', { cx: 0, cy: 1, r: 4.2, fill: RED });
    });
    sv(ms, 'rect', { x: mx, y: my, width: 920, height: mh, fill: 'none', stroke: INK, 'stroke-width': 4 });
    // legend
    const lg = d.legend || { yes: 'Can own', limits: 'With limits', no: 'No foreign title' };
    let lx = 80;
    [['yes', INK, null], ['limits', 'url(#wch)', 1], ['no', RED, null]].forEach(([k, fill]) => {
      sv(ms, 'rect', { x: lx, y: my + mh + 30, width: 34, height: 34, fill, stroke: INK, 'stroke-width': 3 });
      const t = el('cv mono', `left:${lx + 46}px;top:${my + mh + 30}px;font-size:25px;letter-spacing:0.03em;line-height:34px;text-transform:uppercase;color:${INK}`, lg[k]);
      lx += 46 + t.getBoundingClientRect().width + 34;
    });
  }

  // true-size cover (reach reels): head line, the question, the map with the shape laid over the region at one scale, the figure
  function overlayCover(d, c) {
    const D = d.data, LAND = '#F4F2EB', SEA = '#CFE0E0';
    const WIN = { x: 80, y: 770, w: 920, h: 600 };
    el('cv mono', `left:80px;top:376px;font-size:32px;font-weight:600;letter-spacing:0.09em;color:${c.soft}`, d.head || 'TRUE SIZE');
    const q = el('cv', `left:80px;top:430px;font-weight:620;letter-spacing:-0.025em;line-height:0.97;color:${INK}`, String((D.texts && D.texts[0] ? D.texts[0].text : '')).replace(/\*([^*]+)\*/g, `<span style="color:${RED}">$1</span>`).replace(/\n/g, '<br>'));
    q.style.whiteSpace = 'nowrap'; q.style.fontSize = '118px';
    const L = AEA.overlay(D, d.world, { w: WIN.w, h: WIN.h }), k = L.k;
    const ms = document.createElementNS(NS, 'svg'); ms.setAttribute('width', 1080); ms.setAttribute('height', 1920); ms.style.cssText = 'position:absolute;left:0;top:0'; stage.appendChild(ms);
    const defs = sv(ms, 'defs'), cp = sv(defs, 'clipPath', { id: 'oc' }); sv(cp, 'rect', { x: WIN.x, y: WIN.y, width: WIN.w, height: WIN.h });
    sv(ms, 'rect', { x: WIN.x, y: WIN.y, width: WIN.w, height: WIN.h, fill: SEA });
    const g = sv(sv(ms, 'g', { 'clip-path': 'url(#oc)' }), 'g', { transform: `translate(${WIN.x + WIN.w / 2} ${WIN.y + WIN.h / 2})` });
    sv(g, 'path', { d: AEA.pathOf(L.awayCtx, k, L.view[0], L.view[1]), fill: LAND, stroke: INK, 'stroke-opacity': 0.55, 'stroke-width': 1.4, 'stroke-linejoin': 'round' });
    sv(g, 'path', { d: AEA.pathOf(L.B.km, k, L.view[0], L.view[1]), fill: '#FAF8F2', stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round' });
    sv(g, 'path', { d: AEA.pathOf(L.aFinal, k, L.view[0], L.view[1]), fill: RED, 'fill-opacity': 0.2, stroke: RED, 'stroke-width': 5, 'stroke-linejoin': 'round' });
    sv(ms, 'rect', { x: WIN.x, y: WIN.y, width: WIN.w, height: WIN.h, fill: 'none', stroke: INK, 'stroke-width': 4 });
    const km = L.A.meas ? AEA.round10(L.A.meas.km) : 0, kb = L.B.meas ? AEA.round10(L.B.meas.km) : 0;
    const fg2 = el('cv', `left:80px;top:1400px;font-weight:420;font-stretch:100%;letter-spacing:-0.03em;color:${RED}`, km ? AEA.fmt(km) + '<span style="font-size:0.38em;margin-left:0.1em;color:' + RED + '">km</span>' : '');
    fitW(fg2, 640, 80, 220);
    if (kb) el('cv mono', `left:80px;top:1400px;margin-top:${parseFloat(fg2.style.fontSize) + 14}px;font-size:28px;font-weight:600;letter-spacing:0.06em;color:${INK}`, (D.over.label || '').toUpperCase() + ' ' + AEA.fmt(kb) + ' KM');
  }

  // reach covers (choice, rules, oneIn): head line, the headline of the reel, and the picture the reel is about
  function outlineIn(world, spec, x, y, w, h, stroke) {
    const A = AEA.pick(world, spec);
    let rings = A.rings;
    if (spec.main) {
      const ar = r => Math.abs(r.reduce((s2, p, i) => s2 + (i ? r[i - 1][0] * p[1] - p[0] * r[i - 1][1] : 0), 0));
      const big = rings.reduce((a, r) => (ar(r) > ar(a) ? r : a), rings[0]), bc = AEA.ringCentre(big);
      rings = rings.filter(r => AEA.gc(AEA.ringCentre(r), bc) < spec.main);
    }
    const c = AEA.mid(AEA.bbox(rings)), pa = AEA.aea(c[0], c[1]), km = rings.map(r => r.map(([a, b]) => pa(a, b))), b = AEA.bbox(km);
    const k = Math.min(w / (b[2] - b[0]), h / (b[3] - b[1])), ox = x + (w - (b[2] - b[0]) * k) / 2 - b[0] * k, oy = y + (h - (b[3] - b[1]) * k) / 2 - b[1] * k;
    return km.map(r => 'M' + r.map(([a, bb]) => (a * k + ox).toFixed(1) + ' ' + (bb * k + oy).toFixed(1)).join('L') + 'Z').join('');
  }
  function reachCover(d, c) {
    const D = d.data, mark = t => String(t || '').replace(/\*([^*]+)\*/g, `<span style="color:${RED}">$1</span>`).replace(/\n/g, '<br>');
    el('cv mono', `left:80px;top:376px;font-size:32px;font-weight:600;letter-spacing:0.09em;color:${c.soft}`, d.head || '');
    const q = el('cv', `left:80px;top:430px;font-weight:620;letter-spacing:-0.025em;line-height:0.97;color:${INK};font-size:112px`, mark((D.texts && D.texts[0] ? D.texts[0].text : D.intro && D.intro.title) || ''));
    const qh = q.getBoundingClientRect().height, y0 = 430 + qh + 40;
    const ms = document.createElementNS(NS, 'svg'); ms.setAttribute('width', 1080); ms.setAttribute('height', 1920); ms.style.cssText = 'position:absolute;left:0;top:0'; stage.appendChild(ms);
    if (d.type === 'choice' || d.type === 'pick') {
      D.options.forEach((o, i) => {
        const y = y0 + i * 300, h = 270;
        sv(ms, 'rect', { x: 80, y, width: 920, height: h, fill: '#F8F6F0', stroke: INK, 'stroke-width': 4 });
        sv(ms, 'rect', { x: 100, y: y + 20, width: 52, height: 52, fill: INK });
        el('cv mono', `left:${100 + 13}px;top:${y + 30}px;font-size:30px;font-weight:700;color:${PAPER}`, 'AB'[i]);
        el('cv', `left:172px;top:${y + 22}px;font-size:46px;font-weight:680;letter-spacing:-0.02em;color:${INK}`, o.place);
        const f = el('cv', `left:98px;top:${y + 90}px;font-weight:420;letter-spacing:-0.03em;color:${INK}`, o.figure + (o.unit ? `<span style="font-size:0.38em">${o.unit.replace(/ /g, '&nbsp;')}</span>` : ''));
        fitW(f, 520, 60, 170);
        sv(ms, 'path', { d: outlineIn(d.world, { iso: o.iso, box: o.box, main: o.main || 1500 }, 640, y + 20, 330, h - 40), fill: RED, 'fill-opacity': 0.16, stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' });
      });
    } else if (d.type === 'rules') {
      D.items.slice().reverse().forEach((it, j) => {
        const x = 80 + j * 310;
        sv(ms, 'path', { d: outlineIn(d.world, { iso: it.iso, box: it.box, main: it.main || 1500 }, x, y0 + 20, 270, 330), fill: RED, 'fill-opacity': 0.16, stroke: INK, 'stroke-width': 4.5, 'stroke-linejoin': 'round' });
        el('cv', `left:${x}px;top:${y0 + 380}px;font-weight:420;font-size:190px;letter-spacing:-0.03em;color:${RED}`, it.n);
        el('cv mono', `left:${x + 130}px;top:${y0 + 470}px;font-size:26px;font-weight:650;letter-spacing:0.08em;color:${INK}`, it.place.toUpperCase());
      });
    } else if (d.type === 'guess') {
      sv(ms, 'rect', { x: 80, y: y0, width: 420, height: 700, fill: '#F8F6F0', stroke: INK, 'stroke-width': 4 });
      sv(ms, 'path', { d: outlineIn(d.world, { iso: D.iso, box: D.box, main: D.main || 1500 }, 100, y0 + 20, 380, 660), fill: RED, 'fill-opacity': 0.16, stroke: INK, 'stroke-width': 5, 'stroke-linejoin': 'round' });
      el('cv', `left:540px;top:${y0 - 40}px;font-weight:420;font-size:560px;letter-spacing:-0.03em;color:${RED}`, '?');
      el('cv mono', `left:540px;top:${y0 + 560}px;font-size:30px;font-weight:650;letter-spacing:0.08em;color:${INK}`, '3 CLUES');
      el('cv mono', `left:540px;top:${y0 + 610}px;font-size:30px;font-weight:650;letter-spacing:0.08em;color:${INK}`, '1 COUNTRY');
    } else if (d.type === 'zonemap') {
      sv(ms, 'rect', { x: 80, y: y0, width: 920, height: 700, fill: '#CFE0E0', stroke: INK, 'stroke-width': 4 });
      const mexP = outlineIn(d.world, { iso: D.iso }, 100, y0 + 20, 880, 660);
      sv(ms, 'path', { d: mexP, fill: '#FAF8F2', stroke: INK, 'stroke-width': 5, 'stroke-linejoin': 'round' });
      sv(ms, 'path', { d: mexP, fill: 'none', stroke: RED, 'stroke-width': 26, 'stroke-opacity': 0.5, 'stroke-linejoin': 'round' });
    } else if (d.type === 'oneIn') {
      const cols = D.cols || 21, rows = D.rows || 14, N = D.n || 7, pitchX = 920 / cols, pitchY = Math.min(pitchX * 1.25, (1560 - y0) / rows);
      const k = pitchX / 120, mid = Math.floor(rows / 2), cN = Math.floor(cols / 2) - Math.floor(N / 2) + N - 1;
      let o = '', lit = '', dk = '', roof = '';
      const rc = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;
      let n = 0, nTag = 0;
      for (let r = 0; r < rows; r++) for (let cc = 0; cc < cols; cc++) {
        const x = 80 + cc * pitchX + 14 * k, y = y0 + r * pitchY + 22 * k, w = 92 * k, h = 70 * k;
        o += `M${x} ${y + h}V${y + 22 * k}H${x + w}V${y + h}ZM${x - 8 * k} ${y + 26 * k}L${x + w / 2} ${y - 18 * k}L${x + w + 8 * k} ${y + 26 * k}`;
        const dark = (((cc - cN) - 3 * (r - mid)) % N + N) % N === 0;
        const ws = rc(x + 14 * k, y + 34 * k, 22 * k, 22 * k) + rc(x + w - 36 * k, y + 34 * k, 22 * k, 22 * k);
        if (dark) { dk += ws; n++; if (n % 7 < 4) { roof += `M${x - 8 * k} ${y + 26 * k}L${x + w / 2} ${y - 18 * k}L${x + w + 8 * k} ${y + 26 * k}Z`; nTag++; } } else lit += ws;
      }
      sv(ms, 'path', { d: o, fill: '#F8F6F0', stroke: INK, 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
      sv(ms, 'path', { d: lit, fill: RED }); sv(ms, 'path', { d: dk, fill: INK }); sv(ms, 'path', { d: roof, fill: RED });
    }
  }

  window.__cover = async function (d) {
    await Promise.all([document.fonts.load('620 100px Archivo', 'AaÅ€0123456789'), document.fonts.load('300 100px Archivo'), document.fonts.load('500 28px "Azeret Mono"', 'AaN')]);
    await document.fonts.ready;
    stage.innerHTML = '';
    const style = d.style || 'ink';
    const ink = style === 'ink';
    const bg = ink ? INK : PAPER, fg = ink ? PAPER : INK, acc = ink ? LIFT : RED, soft = ink ? 'rgba(238,235,227,0.72)' : '#45596B';
    stage.style.background = bg; stage.style.color = fg;
    // registration crosses at the corners of the grid crop
    const cs = document.createElementNS(NS, 'svg'); cs.setAttribute('width', 1080); cs.setAttribute('height', 1920); cs.style.cssText = 'position:absolute;left:0;top:0';
    stage.appendChild(cs);
    [[44, 330], [1036, 330], [44, 1690 - 60], [1036, 1690 - 60]].forEach(([x, y]) => sv(cs, 'path', { d: `M${x - 22} ${y}H${x + 22}M${x} ${y - 22}V${y + 22}`, stroke: fg, 'stroke-width': 2.5, fill: 'none' }));

    if (d.type === 'overlay') return overlayCover(d, { bg, fg, soft });
    if (['choice', 'rules', 'oneIn', 'guess', 'pick', 'zonemap'].includes(d.type)) return reachCover(d, { bg, fg, soft });
    if (d.world) return worldCover(d, { bg, fg, soft });

    // series name, small
    const ser =el('cv mono', `left:80px;top:376px;font-size:32px;font-weight:600;letter-spacing:0.09em;color:${soft}`, d.series);
    // EP 01, very large
    const ep = el('cv', `left:80px;top:432px;font-weight:300;font-stretch:125%;letter-spacing:-0.03em;color:${fg}`, d.ep);
    fitW(ep, 880, 100, 360);
    const epH = parseFloat(ep.style.fontSize);
    // PORTUGAL, very large
    const plY = 432 + epH * 0.98;
    const pl = el('cv', `left:80px;top:${plY}px;font-weight:680;font-stretch:125%;letter-spacing:-0.01em;color:${style === 'paper' ? INK : fg}`, d.place);
    fitW(pl, 920, 80, 240);
    const plH = parseFloat(pl.style.fontSize);
    let y = plY + plH * 1.12;

    if (style === 'map' && d.geo) {
      // the outline, plotted flat in ink with a crosshair on the first point
      const G = d.geo, cb = G.cbox, midLat = (cb[1] + cb[3]) / 2, kx = Math.cos(midLat * Math.PI / 180);
      const AH = 1560 - y - 40, AW = 920;
      const k = Math.min(AH / (cb[3] - cb[1]), AW / ((cb[2] - cb[0]) * kx));
      const ox = 80 + (AW - (cb[2] - cb[0]) * kx * k) / 2, oy = y + 20;
      const X = lo => ox + (lo - cb[0]) * kx * k, Y = la => oy + (cb[3] - la) * k;
      const ms = document.createElementNS(NS, 'svg'); ms.setAttribute('width', 1080); ms.setAttribute('height', 1920); ms.style.cssText = 'position:absolute;left:0;top:0'; stage.appendChild(ms);
      G.neighbours.forEach(n => n.rings.forEach(r => sv(ms, 'path', { d: 'M' + r.map(([a, b]) => X(a).toFixed(1) + ' ' + Y(b).toFixed(1)).join('L') + 'Z', fill: 'none', stroke: fg, 'stroke-opacity': 0.25, 'stroke-width': 2 })));
      G.country.rings.forEach(r => sv(ms, 'path', { d: 'M' + r.map(([a, b]) => X(a).toFixed(1) + ' ' + Y(b).toFixed(1)).join('L') + 'Z', fill: 'none', stroke: fg, 'stroke-width': 7, 'stroke-linejoin': 'round' }));
      if (d.point) {
        const px = X(d.point.lon), py = Y(d.point.lat);
        sv(ms, 'path', { d: `M${ox} ${py}H${px - 34}M${px + 34} ${py}H${ox + AW}M${px} ${oy}V${py - 34}M${px} ${py + 34}V${oy + AH}`, stroke: RED, 'stroke-width': 3, fill: 'none' });
        sv(ms, 'circle', { cx: px, cy: py, r: 26, fill: 'none', stroke: RED, 'stroke-width': 4 });
        sv(ms, 'circle', { cx: px, cy: py, r: 6, fill: RED });
      }
    }
    // the verdict stamp
    const SW = 640, SH = 232;
    const stY = style === 'map' ? 1330 : Math.max(y + 40, 960);
    const stX = style === 'map' ? 1000 - SW : 540 - SW / 2;
    const st = el('', `position:absolute;left:${stX}px;top:${stY}px;width:${SW}px;height:${SH}px;transform:rotate(-4deg);${style === 'map' ? `background:${PAPER};` : ''}`);
    const ss = document.createElementNS(NS, 'svg'); ss.setAttribute('width', SW); ss.setAttribute('height', SH); ss.style.cssText = 'position:absolute;left:0;top:0'; st.appendChild(ss);
    sv(ss, 'rect', { x: 6, y: 6, width: SW - 12, height: SH - 12, fill: 'none', stroke: acc, 'stroke-width': 11 });
    sv(ss, 'rect', { x: 28, y: 28, width: SW - 56, height: SH - 56, fill: 'none', stroke: acc, 'stroke-width': 4 });
    const vt = el('cv', `left:0;top:0;width:${SW}px;height:${SH}px;display:flex;align-items:center;justify-content:center;color:${acc};font-weight:800;font-stretch:112%;letter-spacing:-0.01em`, `<span>${d.verdict}</span>`, st);
    vt.style.fontSize = '150px';
    const sp = vt.firstChild; const w = sp.getBoundingClientRect().width; if (w > SW - 90) vt.style.fontSize = (150 * (SW - 90) / w) + 'px';
    // the figure
    const fy = stY + SH + 46;
    if (d.figure) {
      const fg2 = el('cv', `left:80px;top:${fy}px;font-weight:420;font-stretch:100%;letter-spacing:-0.03em;color:${acc};${style === 'map' ? `background:${PAPER};` : ''}`, d.figure);
      fitW(fg2, 840, 80, 300);
      if (style === 'map') { fg2.style.color = RED; }
    }
  };
})();
