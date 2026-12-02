// Grava o jogo quadro a quadro com relógio controlado (rAF/timers/now falsos), 540x960 @2x.
// uso: node rec2.cjs <outdir> <arena> <p1> <seedTag> [maxSec] [bots-level]
const { chromium } = require('playwright');
const fs = require('fs');
const [out, arena, p1, tag, maxSecArg, level] = process.argv.slice(2);
const maxSec = Number(maxSecArg || 100);
fs.mkdirSync(out, { recursive: true });
let n = 0;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript((t) => {
    globalThis.__autoplay = true;
    let s = 0; for (const c of t) s = (s * 31 + c.charCodeAt(0)) >>> 0;
    Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    let T = 0; let rafQ = []; let rafId = 1; const timers = new Map(); let tid = 1;
    performance.now = () => T; const D0 = Date.now(); Date.now = () => D0 + T;
    window.requestAnimationFrame = (cb) => { const id = rafId++; rafQ.push([id, cb]); return id; };
    window.cancelAnimationFrame = (id) => { rafQ = rafQ.filter((x) => x[0] !== id); };
    window.setTimeout = (cb, ms = 0, ...a) => { const id = tid++; timers.set(id, { t: T + Math.max(0, +ms || 0), cb, a }); return id; };
    window.clearTimeout = (id) => { timers.delete(id); };
    window.setInterval = (cb, ms = 0, ...a) => { const id = tid++; const arm = () => timers.set(id, { t: T + Math.max(1, +ms || 0), cb: () => { arm(); cb(...a); }, a: [] }); arm(); return id; };
    window.clearInterval = window.clearTimeout;
    window.__tick = (ms) => {
      const end = T + ms;
      for (;;) {
        let best = null;
        for (const [id, x] of timers) if (x.t <= end && (!best || x.t < best[1].t)) best = [id, x];
        if (!best) break;
        T = Math.max(T, best[1].t); timers.delete(best[0]);
        try { if (typeof best[1].cb === 'function') best[1].cb(...best[1].a); } catch (e) { console.error(e); }
      }
      T = end; const q = rafQ; rafQ = [];
      for (const [, cb] of q) { try { cb(T); } catch (e) { console.error(e); } }
    };
  }, tag);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.error('pageerror', e.message));
  const cdp = await ctx.newCDPSession(p);
  await p.goto('http://localhost:8099/');
  const tick = (k = 1) => p.evaluate((k) => { for (let i = 0; i < k; i++) window.__tick(1000 / 30); }, k);
  const shot = async () => { const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 }); fs.writeFileSync(`${out}/f${String(n++).padStart(5, '0')}.jpg`, Buffer.from(data, 'base64')); };
  const frames = async (count) => { for (let i = 0; i < count; i++) { await tick(); await shot(); } };
  const warm = async (count) => { for (let i = 0; i < count; i++) { await tick(); await p.waitForTimeout(15); } };
  await warm(60);
  const marks = {};
  marks.title = n; await frames(120);
  await p.click('#btn-play', { noWaitAfter: true }); marks.setup = n; await frames(10);
  await p.evaluate(({ arena, p1, level }) => {
    const set = (name, v) => { const el = document.querySelector(`#setup-form input[name="${name}"][value="${v}"]`); if (el) { el.click(); } };
    set('p1', p1); set('botCount', '3'); if (level) set('bots', level); set('arena', arena);
  }, { arena, p1, level });
  await frames(50);
  await p.click('#btn-start', { noWaitAfter: true });
  await warm(4);
  marks.game = n;
  let ended = false;
  for (let i = 0; i < maxSec * 30; i++) {
    await frames(1);
    if (i % 150 === 0) console.log(i, await p.evaluate(() => document.querySelector('#hud-timer').textContent));
    if (i % 10 === 0) {
      const vis = await p.evaluate(() => { const r = document.querySelector('#ov-result'); return r && !r.hidden; });
      if (vis) { ended = true; marks.result = n; break; }
    }
  }
  await frames(150);
  marks.end = n;
  marks.resultText = await p.evaluate(() => document.querySelector('#result-h')?.textContent + ' | ' + document.querySelector('#result-sub')?.textContent);
  fs.writeFileSync(`${out}/marks.json`, JSON.stringify(marks));
  console.log(JSON.stringify(marks), 'ended', ended);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
