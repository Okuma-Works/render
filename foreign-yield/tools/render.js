// Renders HTML files to PNG at their declared canvas size.
// usage: node render.js file.html[:WxH] ...   (default 1080x1350)
function loadPlaywright() {
  for (const t of [process.env.PLAYWRIGHT, 'playwright', 'C:/Users/matte/Documents/Claude/Projects/Sitehuus/node_modules/playwright'].filter(Boolean)) {
    try { return require(t); } catch (e) {}
  }
  throw new Error('Playwright not found. Set PLAYWRIGHT=<path to node_modules/playwright>.');
}
const { chromium } = loadPlaywright();
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  for (const arg of process.argv.slice(2)) {
    const [file, size] = arg.split(/:(?=\d+x\d+$)/);
    const [w, h] = (size || '1080x1350').split('x').map(Number);
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const abs = path.resolve(file);
    await page.goto(require('url').pathToFileURL(abs).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished)));
    await page.waitForTimeout(250);
    const out = abs.replace(/\.html$/, '.png');
    await page.screenshot({ path: out, clip: { x: 0, y: 0, width: w, height: h } });
    // overflow / min-size audit
    const issues = await page.evaluate(([W, H]) => {
      const res = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
        if (hasText && parseFloat(cs.fontSize) < 28 && !el.closest('[data-allow-small]')) res.push('small ' + cs.fontSize + ': ' + el.textContent.trim().slice(0, 40));
        if (hasText && (el.scrollWidth > el.clientWidth + 1) && cs.overflow !== 'visible') res.push('overflow-x: ' + el.textContent.trim().slice(0, 40));
        if (hasText && !el.closest('.progress, .photo, [data-allow-unsafe]')) {
          const r = el.getBoundingClientRect();
          const top = H > 1500 ? 250 : 150, bottom = H > 1500 ? 1600 : 1200;
          if (r.bottom > bottom + 1 || r.top < top - 1) res.push('outside safe zone (' + Math.round(r.top) + '-' + Math.round(r.bottom) + '): ' + el.textContent.trim().slice(0, 40));
        }
      }
      return res.slice(0, 12);
    }, [w, h]);
    console.log(path.basename(out), issues.length ? '\n  ' + issues.join('\n  ') : 'ok');
    await page.close();
  }
  await browser.close();
})();
