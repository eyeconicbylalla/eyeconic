/**
 * Site-wide mobile responsiveness audit (CDP).
 * For every listed route at 390px and 320px viewports:
 *  - page-level horizontal overflow (documentElement.scrollWidth vs
 *    clientWidth), measured at several scroll depths so lazy/carousel
 *    sections are caught too,
 *  - the offending elements (visible, extending past the viewport), with a
 *    note when they live inside an intentional overflow-x scroller,
 *  - screenshots for eyeballing (home gets full-page captures).
 * Usage: CDP_PORT=9222 node scripts/audit-mobile-responsive.cdp.js
 */
const fs = require('fs');

const CDP = `http://127.0.0.1:${process.env.CDP_PORT || 9222}`;
const BASE = process.env.AUDIT_URL || 'http://localhost:5173';
const ROUTES = process.env.AUDIT_ROUTES
  ? process.env.AUDIT_ROUTES.split(',')
  : ['/', '/app-link', '/blogs', '/privacy-policy', '/terms-and-conditions', '/refund-policy', '/disclaimer', '/no-such-page', '/dashboard', '/predictor'];
const WIDTHS = [[390, 844], [320, 568]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const tab = await (await fetch(`${CDP}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = ++seq;
      pending.set(id, (msg) => (msg.error ? rej(new Error(msg.error.message)) : res(msg.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async (name, fullPage) => {
    const s = await send('Page.captureScreenshot', fullPage
      ? { format: 'png', captureBeyondViewport: true }
      : { format: 'png' });
    const file = `${process.env.TEMP.replace(/\\/g, '/')}/audit-${name}.png`;
    fs.writeFileSync(file, Buffer.from(s.data, 'base64'));
    console.log(`    screenshot: ${file}`);
  };

  await send('Page.enable');
  await send('Runtime.enable');

  const MEASURE = `(() => {
    const de = document.documentElement;
    return { scrollW: de.scrollWidth, clientW: de.clientWidth, scrollH: de.scrollHeight };
  })()`;

  const OFFENDERS = `(() => {
    const vw = document.documentElement.clientWidth;
    const out = [];
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.right > vw + 1 || r.left < -1) {
        // is it inside an intentional horizontal scroller?
        let p = el.parentElement, scroller = null;
        while (p && p !== document.body) {
          const pcs = getComputedStyle(p);
          if (/(auto|scroll|hidden)/.test(pcs.overflowX)) { scroller = p; break; }
          p = p.parentElement;
        }
        out.push({
          tag: el.tagName.toLowerCase(),
          id: el.id || undefined,
          cls: (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '')
            .toString().split(/\\s+/).slice(0, 4).join('.').slice(0, 70),
          rect: { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width) },
          inScroller: scroller ? ((scroller.className || '').toString().split(/\\s+/)[0] || scroller.tagName).slice(0, 40) : null,
        });
      }
      if (out.length >= 10) break;
    }
    return out;
  })()`;

  let clean = 0, flagged = 0;
  for (const [w, h] of WIDTHS) {
    console.log(`\n================ viewport ${w}x${h} ================`);
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    for (const route of ROUTES) {
      await send('Page.navigate', { url: BASE + route });
      let ready = false;
      for (let i = 0; i < 40 && !ready; i++) {
        await sleep(400);
        ready = await evaluate(`!!document.querySelector('nav') && !!document.querySelector('main > *')`);
      }
      await sleep(1200);
      // Measure at several scroll depths to wake lazy sections and carousels.
      let worst = null;
      for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
        await evaluate(`window.scrollTo(0, (document.documentElement.scrollHeight - window.innerHeight) * ${frac})`);
        await sleep(350);
        const m = await evaluate(MEASURE);
        if (!worst || m.scrollW > worst.scrollW) worst = m;
      }
      await evaluate(`window.scrollTo(0, 0)`);
      await sleep(250);
      const overflow = worst.scrollW > worst.clientW + 1;
      console.log(`${overflow ? 'FAIL' : 'ok  '}  ${route.padEnd(24)} scrollW ${worst.scrollW} / clientW ${worst.clientW} (pageH ${worst.scrollH})`);
      if (overflow) {
        flagged++;
        const offenders = await evaluate(OFFENDERS);
        offenders.slice(0, 6).forEach((o) =>
          console.log(`       ✗ <${o.tag}${o.id ? '#' + o.id : ''}${o.cls ? '.' + o.cls : ''}> rect ${o.rect.l}..${o.rect.r} (w ${o.rect.w})${o.inScroller ? ` — inside scroller .${o.inScroller}` : ''}`));
        await shot(`${w}-${route.replace(/[^a-z0-9]+/gi, '-')}`, false);
      } else {
        clean++;
      }
      if (route === '/' && w === 390) await shot(`home-390-fullpage`, true);
      if (route === '/' && w === 320) await shot(`home-320-fullpage`, true);
    }
  }
  console.log(`\n==== ${clean} clean, ${flagged} flagged ====`);
  ws.close();
}

main().catch((err) => { console.error(err); process.exit(1); });
