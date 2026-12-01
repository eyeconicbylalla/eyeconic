/**
 * WhatsApp floating-pill verification (2026-12-01 polish pass).
 * The old 56px green circle (img[alt="WhatsApp"]) was replaced by a calm
 * dark pill: tiny WhatsApp glyph + "Connect one-on-one" + teal arrow.
 *  - Same wa.me link, prefilled text, target=_blank, rel=noopener, z-40.
 *  - Desktop 1440x900: pill shape/size, site colors, contrast >= 4.5,
 *    font >= 14px, no looping animations, hover lift (-2px) + arrow nudge
 *    under @media (hover: hover) emulation, focus-visible teal ring via a
 *    real Tab keypress (everything else inert), no horizontal overflow.
 *  - Reduced motion: hover produces NO movement.
 *  - Mobile 390x844: fits fully in viewport, >= 44px tap height, text not
 *    clipped, sane corner gaps, no horizontal scroll.
 *  - Old circle image absent from the DOM; zero console errors.
 * Screenshots saved to %TEMP%. Usage: CDP_PORT=9224 node scripts/verify-wa-pill.cdp.js
 */
const fs = require('fs');

const CDP = `http://127.0.0.1:${process.env.CDP_PORT || 9222}`;
const URL = process.env.VERIFY_URL || 'http://localhost:5173/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const tab = await (await fetch(`${CDP}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let seq = 0;
  const pending = new Map();
  const consoleErrors = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails.text);
    }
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
  const shot = async (name, clip, scale = 1) => {
    const s = await send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: false });
    const file = `${process.env.TEMP.replace(/\\/g, '/')}/wa-pill-${name}.png`;
    fs.writeFileSync(file, Buffer.from(s.data, 'base64'));
    console.log(`  screenshot: ${file}`);
  };
  // Close-up around the pill so the polish is actually visible in proof shots.
  const pillClip = async (name, pad = 240) => {
    const r = await evaluate(`(() => { const b = ${FIND_PILL}.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, cw: document.documentElement.clientWidth, vh: innerHeight }; })()`);
    await shot(name, { x: Math.max(0, r.x + r.w - pad), y: Math.max(0, r.y - 60), width: Math.min(pad + 40, r.cw), height: Math.min(r.h + 120, r.vh), scale: 2 });
  };

  await send('Page.enable');
  await send('Runtime.enable');

  const results = [];
  const check = (label, ok, detail) => {
    results.push({ label, ok });
    console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : ` → ${JSON.stringify(detail)}`}`);
  };
  const goHome = async () => {
    await send('Page.navigate', { url: URL });
    // Poll until the app shell is mounted — Vite dev cold load races a fixed sleep.
    for (let i = 0; i < 60; i++) {
      await sleep(500);
      const ready = await evaluate(`!!document.querySelector('footer') && !!document.querySelector('nav')`);
      if (ready) break;
    }
    await evaluate(`document.documentElement.style.scrollBehavior = 'auto'`);
    await sleep(400);
  };

  const FIND_PILL = `document.querySelector('a[aria-label*="WhatsApp"]')`;

  // ── Desktop 1440x900 ────────────────────────────────────────────────────
  console.log('\n== desktop 1440x900: structure, link, shape, colors, motion ==');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await goHome();

  let info = await evaluate(`(() => {
    const a = ${FIND_PILL};
    if (!a) return null;
    const cs = getComputedStyle(a);
    const r = a.getBoundingClientRect();
    const label = a.querySelector('span');
    const arrow = [...a.querySelectorAll('span')].pop();
    const glyph = a.querySelector('svg');
    return {
      href: a.href, target: a.target, rel: a.rel, zIndex: cs.zIndex, position: cs.position,
      display: cs.display, minHeight: cs.minHeight,
      radius: cs.borderRadius, height: r.height, width: r.width,
      rightGap: innerWidth - r.right, bottomGap: innerHeight - r.bottom,
      bg: cs.backgroundColor, border: cs.borderColor, color: label ? getComputedStyle(label).color : null,
      fontSize: label ? getComputedStyle(label).fontSize : null,
      animationName: cs.animationName,
      labelText: label ? label.textContent.trim() : null,
      arrowText: arrow ? arrow.textContent.trim() : null,
      arrowColor: arrow ? getComputedStyle(arrow).color : null,
      glyphSize: glyph ? glyph.getBoundingClientRect().width : null,
      glyphFill: glyph ? glyph.querySelector('path').getAttribute('fill') : null,
      oldCircleImg: !!document.querySelector('img[alt="WhatsApp"]'),
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      vh: innerHeight, vw: innerWidth, cw: document.documentElement.clientWidth,
    };
  })()`);

  check('pill anchor present with WhatsApp aria-label', !!info);
  if (info) {
    check(
      'link unchanged (number + prefilled mentorship text) and opens a new tab safely',
      info.href === 'https://wa.me/919116303037?text=Hey!%20I%20would%20like%20to%20know%20more%20about%20the%20mentorship%20program!' &&
        info.target === '_blank' && info.rel.includes('noopener') && info.rel.includes('noreferrer'),
      { href: info.href, target: info.target, rel: info.rel }
    );
    // rightGap vs clientWidth: a classic desktop scrollbar (~10px) sits between
    // the layout viewport and innerWidth — right-6 is 24px from the layout edge.
    check('fixed bottom-right, z-40 (under menus/modals)', info.position === 'fixed' && info.zIndex === '40' && (info.cw - (info.vw - info.rightGap)) <= 32 && (info.cw - (info.vw - info.rightGap)) >= 8 && info.bottomGap <= 32 && info.bottomGap >= 8, { rightGapFromLayout: info.cw - (info.vw - info.rightGap), bottomGap: info.bottomGap, z: info.zIndex });
    check('pill shape: fully rounded, inline-flex, >= 44px tall, not oversized', info.radius === '9999px' && info.display.includes('flex') && info.height >= 44 && info.width < 340, { radius: info.radius, h: info.height, w: info.width });
    check('label reads "Connect one-on-one" with a teal arrow', info.labelText === 'Connect one-on-one' && info.arrowText === '→' && info.arrowColor === 'rgb(24, 182, 164)', { labelText: info.labelText, arrowText: info.arrowText, arrowColor: info.arrowColor });
    check('tiny WhatsApp glyph (~20px, brand green) inside', info.glyphSize >= 18 && info.glyphSize <= 22 && info.glyphFill === '#25D366', { glyphSize: info.glyphSize, fill: info.glyphFill });
    check('old 56px green circle image is gone', info.oldCircleImg === false);
    check('site card surface + subtle border, not loud green', info.bg === 'rgba(24, 34, 46, 0.9)' && info.border.startsWith('rgba(255, 255, 255'), { bg: info.bg, border: info.border });
    check('text >= 14px primary white', parseInt(info.fontSize) >= 14 && info.color === 'rgb(248, 250, 252)', { fontSize: info.fontSize, color: info.color });
  }

  const contrast = await evaluate(`(() => {
    const a = ${FIND_PILL};
    const parse = (s) => s.match(/[\\d.]+/g).map(Number);
    const [tr, tg, tb] = parse(getComputedStyle(a.querySelector('span')).color);
    const [br, bg_, bb, ba] = parse(getComputedStyle(a).backgroundColor);
    const page = parse(getComputedStyle(document.documentElement).backgroundColor);
    const mix = (fg, pv, alpha) => fg * alpha + pv * (1 - alpha);
    const r = mix(br, page[0], ba), g = mix(bg_, page[1], ba), b = mix(bb, page[2], ba);
    const lum = (R, G, B) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(R) + 0.7152 * f(G) + 0.0722 * f(B); };
    const L1 = lum(tr, tg, tb), L2 = lum(r, g, b);
    return Math.round(((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)) * 100) / 100;
  })()`);
  check('text contrast on blended pill background >= 4.5', contrast >= 4.5, { contrast });

  const anims = await evaluate(`(() => { const a = ${FIND_PILL}; return { anims: a.getAnimations().length, name: getComputedStyle(a).animationName }; })()`);
  check('no looping animations (calm, nothing pulses)', anims.anims === 0 && anims.name === 'none', anims);

  check('no horizontal page overflow from the pill', (await evaluate(`document.documentElement.scrollWidth - document.documentElement.clientWidth`)) === 0);

  // ── Hover behavior (needs @media (hover: hover) emulation) ─────────────
  console.log('\n== desktop: hover lift + arrow nudge (hover:hover emulated) ==');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'hover' }] });
  const center = await evaluate(`(() => { const r = ${FIND_PILL}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: center.x, y: center.y, button: 'none', pointerType: 'mouse' });
  await sleep(450); // let the 200ms transition settle
  let hovered = await evaluate(`(() => {
    const a = ${FIND_PILL};
    const arrow = [...a.querySelectorAll('span')].pop();
    return { pill: getComputedStyle(a).transform, arrow: getComputedStyle(arrow).transform, isHover: a.matches(':hover') };
  })()`);
  check('hovered state reached', hovered.isHover === true);
  check('gentle 2px lift on hover (no bounce/scale)', hovered.pill === 'matrix(1, 0, 0, 1, 0, -2)', hovered.pill);
  check('arrow nudges 2px on hover', hovered.arrow === 'matrix(1, 0, 0, 1, 2, 0)', hovered.arrow);
  await pillClip('desktop-hover');

  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 8, y: 8, button: 'none', pointerType: 'mouse' });
  await sleep(350);
  const rested = await evaluate(`getComputedStyle(${FIND_PILL}).transform`);
  check('lift releases when the pointer leaves', rested === 'none', rested);

  // ── Reduced motion: hover must not move anything ───────────────────────
  console.log('\n== desktop: prefers-reduced-motion kills all movement ==');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'hover', value: 'hover' }] });
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: center.x, y: center.y, button: 'none', pointerType: 'mouse' });
  await sleep(350);
  const rm = await evaluate(`(() => {
    const a = ${FIND_PILL};
    const arrow = [...a.querySelectorAll('span')].pop();
    return { pill: getComputedStyle(a).transform, arrow: getComputedStyle(arrow).transform, hover: a.matches(':hover') };
  })()`);
  // Tailwind's motion-reduce:hover:translate-y-0 emits an IDENTITY matrix, not
  // `none` — both mean zero movement.
  const still = (t) => t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)';
  check('reduced-motion hover: pill stays perfectly still', rm.hover === true && still(rm.pill) && still(rm.arrow), rm);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }, { name: 'hover', value: 'hover' }] });

  // ── Keyboard focus ring (real Tab keypress; rest of page inert) ────────
  console.log('\n== desktop: keyboard focus-visible ring ==');
  await goHome();
  await evaluate(`(() => {
    const pill = ${FIND_PILL};
    // Chrome's sequential focus also lands in scrollable containers (e.g. the
    // testimonials frame) — inert those too, or Tab never reaches the pill.
    [...document.querySelectorAll('body *')]
      .filter((el) => {
        if (el === pill || pill.contains(el) || el.contains(pill)) return false;
        if (el.tabIndex >= 0) return true;
        const cs = getComputedStyle(el);
        return /(auto|scroll)/.test(cs.overflowY) || /(auto|scroll)/.test(cs.overflowX);
      })
      .forEach((el) => { el.inert = true; });
    document.activeElement && document.activeElement.blur();
  })()`);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
  await sleep(150);
  const focusState = await evaluate(`(() => {
    const a = ${FIND_PILL};
    return { focused: document.activeElement === a, visible: a.matches(':focus-visible'), shadow: getComputedStyle(a).boxShadow };
  })()`);
  check('Tab reaches the pill', focusState.focused === true);
  check('focus-visible shows the teal ring', focusState.visible === true && focusState.shadow.includes('24, 182, 164'), focusState);
  await pillClip('desktop-focus');

  // ── Resting desktop screenshot (fresh page, nothing hovered/inert) ─────
  await goHome();
  await sleep(600);
  await shot('desktop');
  await pillClip('desktop-closeup');

  // ── Mobile 390x844 ─────────────────────────────────────────────────────
  console.log('\n== mobile 390x844: fit, tap target, no clipping ==');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await goHome();
  const mob = await evaluate(`(() => {
    const a = ${FIND_PILL};
    const r = a.getBoundingClientRect();
    const label = a.querySelector('span');
    return {
      w: r.width, h: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      vw: innerWidth, vh: innerHeight,
      rightGap: innerWidth - r.right, bottomGap: innerHeight - r.bottom,
      labelClipped: label.scrollWidth > label.clientWidth + 1,
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  })()`);
  check('fully inside the phone viewport with sane gaps', mob.left >= 8 && mob.right <= mob.vw - 8 && mob.top >= 8 && mob.bottom <= mob.vh - 8 && mob.rightGap <= 32 && mob.bottomGap <= 32, mob);
  check('tap target >= 44px tall on phone', mob.h >= 44, { h: mob.h });
  check('label not clipped on phone width', mob.labelClipped === false);
  check('no horizontal scroll on phone', mob.overflowX === 0);
  await sleep(600);
  await shot('mobile');
  await pillClip('mobile-closeup', 200);

  // ── Wrap up ─────────────────────────────────────────────────────────────
  check('zero console errors', consoleErrors.length === 0, consoleErrors);

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  if (failed) { console.error(`${failed} FAILED`); process.exit(1); }
  ws.close();
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
