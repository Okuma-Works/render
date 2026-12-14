/* stamp: the series question, set large, then the verdict lands like a survey stamp.
   Verdicts across the series are one of YES / YES, BUT / LEASE ONLY / NO.
   data: { question: "Can a foreigner\n*own it?*", verdict: "YES", verdictAt: "Yes", small: "Constitution art. 15: ...", smallAt, kicker } */
(function () {
  const { p, el, sv, svgBox, draw, kicker, rail, typeBlock, clamp, ease, lerp } = TRIG.u;

  TRIG.scenes.stamp = {
    build(root, d, ctx) {
      const V = d.__voice;
      const kick = d.kicker ? kicker(root, d.kicker, 330) : null;
      const q = typeBlock(root, { markup: d.question || '', left: 80, top: 360, size: 150, lh: 0.95, fitW: 840, maxSize: 175, voice: V, underline: false });
      const qBottom = 360 + q.height;
      q.box.setAttribute('data-hero', '');
      const vAt = TRIG.at(d.verdictAt, V, 1500, 'stamp verdict');
      // the stamp: a ruled red box with the verdict set in it, a little off square, as if pressed by hand
      const SW = 780, SH = 320, sx = 540 - SW / 2 - 20, sy = Math.round(qBottom + 70);
      const stamp = el(root, 'abs', `left:${sx}px;top:${sy}px;width:${SW}px;height:${SH}px;transform-origin:50% 50%;opacity:0`);
      const ss = svgBox(stamp, 'left:0;top:0', SW, SH);
      ss.setAttribute('data-bleed', '');
      sv(ss, 'rect', { x: 6, y: 6, width: SW - 12, height: SH - 12, fill: 'none', stroke: '#C8401E', 'stroke-width': 12 });
      sv(ss, 'rect', { x: 30, y: 30, width: SW - 60, height: SH - 60, fill: 'none', stroke: '#C8401E', 'stroke-width': 4 });
      const vt = el(stamp, 'abs', `left:0;top:0;width:${SW}px;height:${SH}px;display:flex;align-items:center;justify-content:center;color:#C8401E;font-weight:800;font-stretch:112%;letter-spacing:-0.01em;line-height:1;white-space:nowrap;font-size:230px`, d.verdict || 'YES');
      vt.setAttribute('data-lint', '');
      fit(vt, SW - 90);
      function fit(e, maxW) { const inner = document.createElement('span'); inner.innerHTML = e.innerHTML; e.innerHTML = ''; e.appendChild(inner); const w = inner.offsetWidth; if (w > maxW) e.style.fontSize = (230 * maxW / w) + 'px'; }
      const ANG = -3.5;
      const smTop = sy + SH + 56;
      const sm = d.small ? typeBlock(root, { markup: d.small, left: 80, top: smTop, size: 42, lh: 1.18, cls: 'body', css: 'font-weight:480;color:#45596B;white-space:normal;width:840px', wrapW: 840, at: TRIG.at(d.smallAt, V, vAt + 500, 'stamp small'), voice: V, underline: false, stagger: 55 }) : null;
      return {
        cues: [{ t: vAt, event: 'stamp lands ' + (d.verdict || 'YES') }],
        render(t) {
          if (kick) kick.render(t, -100);
          q.render(t);
          const k = clamp((t - vAt) / 210);
          if (k <= 0) stamp.style.opacity = 0;
          else {
            // the stamp comes down from above (scale 1.28 -> 1) and settles with a short rotate; no bounce
            const e = ease.in(k), e2 = ease.out(clamp((t - vAt) / 520));
            const sc = lerp(1.28, 1, e);
            stamp.style.opacity = 1;
            stamp.style.transform = `rotate(${lerp(-7, ANG, e2)}deg) scale(${sc})`;
          }
          if (sm) sm.render(t);
        },
      };
    },
  };
})();
