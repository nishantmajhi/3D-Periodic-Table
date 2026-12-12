#!/usr/bin/env node
// The app, built, in a real browser engine.
//
//   node tests/browser/run.js              vite build, serve dist/, check it in headless Chrome
//   node tests/browser/run.js --no-build   the same against the existing dist/
//   node tests/browser/run.js --app        the built desktop app itself (Windows):
//                                          src-tauri/target/release/periodic-table-3d.exe
//
// The page is driven through the DevTools protocol with Node's own WebSocket:
// real mouse events on the hit layer, real key events, and the accessible
// buttons the app renders for keyboard users. State is read back from the
// HUD, the detail panel and the address bar. GPU resources are counted by
// wrapping WebGL's create/delete calls before the page loads. Any request
// for something the app does not serve itself is refused and reported, so
// the run is the same offline. In Chrome, WebGL runs on SwiftShader.
//
// --app starts the release executable with WebView2's DevTools port open
// (WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS) and a throwaway WebView2 profile,
// and runs the same checks inside the Tauri window: the same page, served by
// Tauri at http://tauri.localhost/ instead of by Vite. Build it first with
// `npm run tauri build`.
//
// Prints SKIP and exits 0 if there is no Chrome (or, with --app, no built
// executable or not Windows), which is why this is not part of `npm test`.
// Checks named "regression:" guard a defect that was once in the app; the
// 2026-10-01 section of review.md says which.

import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { buildOverview, firstHit, hiddenPillarPoints, overviewCamera, tileCenterOnScreen } from '../scene.js';
import { hittable } from '../../src/store/registry.js';
import { useCameraStore, applyCameraState } from '../../src/store/cameraStore.js';
import { LANTHANIDES } from '../../src/data/elements.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const APP = process.argv.includes('--app');
const NO_BUILD = process.argv.includes('--no-build');
const APP_EXE = path.join(ROOT, 'src-tauri', 'target', 'release', process.platform === 'win32' ? 'periodic-table-3d.exe' : 'periodic-table-3d');
const W = 1280, H = 800;
const WORK = process.env.PT_WORK_DIR || path.join(ROOT, '.cache');
const APP_ORIGIN = 'http://tauri.localhost';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CHROME = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean).find((c) => fs.existsSync(c));

// --------------------------------------------------------------- the app ---

const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

function build() {
  process.stdout.write('building... ');
  const t = Date.now();
  execFileSync(process.execPath, [viteBin, 'build'], { cwd: ROOT, stdio: 'ignore' });
  console.log(`${((Date.now() - t) / 1000).toFixed(0)} s`);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

// vite preview serves dist/ and answers any other path with index.html, as
// Tauri does, so /element/fe loads the app.
async function serve() {
  const port = await freePort();
  const child = spawn(process.execPath, [viteBin, 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'],
  });
  // Vite refuses to start a second preview of one project (another
  // `npm run preview` still open, say) and says so on stderr.
  let stderr = '', exited = false;
  child.stderr.on('data', (d) => { stderr += d; });
  child.once('exit', () => { exited = true; });
  for (const deadline = Date.now() + 30000; Date.now() < deadline && !exited; await sleep(200)) {
    try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) return { origin: `http://127.0.0.1:${port}`, stop: () => child.kill() }; } catch { /* not up */ }
  }
  child.kill();
  throw new Error(`vite preview never answered${stderr ? `:\n${stderr.trim()}` : ''}`);
}

// The page target of the DevTools endpoint on this port.
async function pageTarget(port, timeoutMs) {
  for (const deadline = Date.now() + timeoutMs; Date.now() < deadline; await sleep(100)) {
    try {
      const ws = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl;
      if (ws) return ws;
    } catch { /* not up */ }
  }
  throw new Error(`no DevTools page on port ${port}`);
}

// What went on when the app's DevTools port never answered: whether the app
// is still running, which WebView2 processes exist and with what arguments,
// and what WebView2 wrote to the profile folder.
function startupReport(port, profile, exit, waited) {
  const lines = [`app start-up report (waited ${(waited / 1000).toFixed(0)} s for port ${port}):`];
  lines.push(exit ? `  the app exited after ${exit.after} ms, code ${exit.code}, signal ${exit.signal}` : '  the app is still running');
  try {
    const ps = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'msedgewebview2|periodic-table' } | ForEach-Object { $_.ProcessId.ToString() + ' ' + $_.Name + ' ' + $_.CommandLine }"],
      { encoding: 'utf8', timeout: 30000 });
    const procs = ps.trim().split(/\r?\n/).filter(Boolean);
    lines.push('  processes:', ...procs.map((l) => `    ${l.slice(0, 200)}`));
    const browser = procs.find((l) => /msedgewebview2/.test(l) && !/--type=/.test(l));
    if (browser) lines.push(`  browser process, in full: ${browser}`);
    lines.push(`  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS as the test sets it: --remote-debugging-port=${port}`);
  } catch (e) { lines.push(`  could not list processes: ${e.message}`); }
  try {
    const pol = execFileSync('powershell.exe', ['-NoProfile', '-Command',
      "foreach ($k in 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Edge','HKLM:\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2','HKCU:\\SOFTWARE\\Policies\\Microsoft\\Edge','HKCU:\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2') { if (Test-Path $k) { $k; Get-Item $k | Select-Object -ExpandProperty Property | ForEach-Object { '  ' + $_ + ' = ' + (Get-ItemPropertyValue $k $_) }; Get-ChildItem $k | ForEach-Object { '  [' + $_.PSChildName + '] ' + (($_.Property | ForEach-Object { $_ }) -join ', ') } } }; Get-ChildItem env: | Where-Object Name -match 'WEBVIEW2' | ForEach-Object { 'env ' + $_.Name + '=' + $_.Value }"],
      { encoding: 'utf8', timeout: 30000 });
    lines.push('  Edge / WebView2 policies and environment:', ...(pol.trim() ? pol.trim().split(/\r?\n/).map((l) => `    ${l}`) : ['    none']));
  } catch (e) { lines.push(`  could not read policies: ${e.message}`); }
  try {
    const walk = (dir, depth) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = path.join(dir, d.name);
      return [path.relative(profile, p)].concat(d.isDirectory() && depth < 2 ? walk(p, depth + 1) : []);
    });
    const files = walk(profile, 0);
    lines.push(`  profile (${files.length} entries):`, ...files.slice(0, 8).map((f) => `    ${f}`));
    const active = path.join(profile, 'EBWebView', 'DevToolsActivePort');
    lines.push(fs.existsSync(active) ? `  DevToolsActivePort: ${fs.readFileSync(active, 'utf8').split('\n')[0]}` : '  no DevToolsActivePort file: WebView2 opened no DevTools port');
  } catch (e) { lines.push(`  could not read the profile: ${e.message}`); }
  const appData = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'com.manishmajhi.periodictable');
  if (appData && fs.existsSync(appData)) lines.push(`  app data folder exists: ${fs.readdirSync(appData).join(', ')}`);
  return lines.join('\n');
}

function removeProfile(dir) {
  for (let i = 0; i < 50; i++) {
    try { fs.rmSync(dir, { recursive: true, force: true }); return; } catch { const u = Date.now() + 100; while (Date.now() < u) { /* the browser lets go late */ } }
  }
}

async function launchApp() {
  fs.mkdirSync(WORK, { recursive: true });
  const profile = fs.mkdtempSync(path.join(WORK, 'webview2-'));
  const port = await freePort();
  const started = Date.now();
  const child = spawn(APP_EXE, [], {
    stdio: 'ignore',
    env: {
      ...process.env,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
      // The app adds the port to its own WebView2 arguments too, as WebView2
      // may ignore the variable above (src-tauri/src/main.rs).
      PERIODIC_TABLE_DEVTOOLS_PORT: String(port),
      WEBVIEW2_USER_DATA_FOLDER: profile,
    },
  });
  let exit = null;
  child.once('exit', (code, signal) => { exit = { code, signal, after: Date.now() - started }; });
  let target;
  try {
    // A cold first start of WebView2 on a CI machine can be slow.
    target = await pageTarget(port, 90000);
  } catch (e) {
    console.log(startupReport(port, profile, exit, Date.now() - started));
    child.kill();
    throw e;
  }
  const page = new Page(target, APP_ORIGIN);
  await page.open();
  return {
    page,
    close() {
      page.ws.close();
      child.kill();
      removeProfile(profile);
    },
  };
}

// ---------------------------------------------------------------- chrome ---

async function launchChrome(origin) {
  fs.mkdirSync(WORK, { recursive: true });
  const profile = fs.mkdtempSync(path.join(WORK, 'chrome-'));
  const child = spawn(CHROME, [
    '--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=0',
    `--user-data-dir=${profile}`, `--window-size=${W},${H}`, 'about:blank',
  ], { stdio: 'ignore' });
  let port = 0;
  for (const deadline = Date.now() + 30000; Date.now() < deadline && !port; await sleep(50)) {
    try { port = Number(fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]) || 0; } catch { /* not yet */ }
  }
  if (!port) throw new Error('Chrome never wrote DevToolsActivePort');
  const page = new Page(await pageTarget(port, 30000), origin);
  await page.open();
  return {
    page,
    close() {
      page.ws.close();
      child.kill();
      removeProfile(profile);
    },
  };
}

// GPU objects alive, counted from WebGL's own create and delete calls.
const COUNT_GL = `
  window.__gl = { textures: 0, buffers: 0 };
  for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
    const p = C.prototype, ct = p.createTexture, dt = p.deleteTexture, cb = p.createBuffer, db = p.deleteBuffer;
    p.createTexture = function () { window.__gl.textures++; return ct.apply(this, arguments); };
    p.deleteTexture = function (t) { if (t) window.__gl.textures--; return dt.apply(this, arguments); };
    p.createBuffer = function () { window.__gl.buffers++; return cb.apply(this, arguments); };
    p.deleteBuffer = function (b) { if (b) window.__gl.buffers--; return db.apply(this, arguments); };
  }
  // Text drawn on a canvas while its web font has not loaded comes out in
  // a fallback font, and a label texture is never redrawn. fonts.check() is
  // false exactly when the font has a face in the page that is not loaded.
  window.__fallbackText = [];
  const ft = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text) {
    if (!document.fonts.check(this.font, String(text))) window.__fallbackText.push(this.font + ': ' + text);
    return ft.apply(this, arguments);
  };`;

class Page {
  constructor(wsUrl, origin) { this.wsUrl = wsUrl; this.origin = origin; this.id = 0; this.pending = new Map(); this.errors = []; this.refused = []; }

  open() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.addEventListener('error', () => reject(new Error('DevTools websocket error')));
      this.ws.addEventListener('message', (e) => {
        const m = JSON.parse(e.data);
        if (m.id && this.pending.has(m.id)) {
          const { res, rej } = this.pending.get(m.id);
          this.pending.delete(m.id);
          if (m.error) rej(new Error(m.error.message)); else res(m.result);
        } else if (m.method === 'Runtime.exceptionThrown') {
          this.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
        } else if (m.method === 'Fetch.requestPaused') {
          const { requestId, request } = m.params;
          const ok = new URL(request.url).origin === this.origin;
          if (!ok) this.refused.push(request.url);
          this.send(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? { requestId } : { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
        }
      });
      this.ws.addEventListener('open', async () => {
        try {
          await this.send('Runtime.enable');
          await this.send('Page.enable');
          await this.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
          await this.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
          await this.send('Page.addScriptToEvaluateOnNewDocument', { source: COUNT_GL });
          resolve();
        } catch (err) { reject(err); }
      });
    });
  }

  // A page that stops answering (a renderer stuck in a frame) fails the
  // check that was waiting on it, instead of hanging the whole run.
  send(method, params = {}, timeoutMs = 60000) {
    return new Promise((res, rej) => {
      const id = ++this.id;
      const timer = setTimeout(() => { this.pending.delete(id); rej(new Error(`no answer to ${method} in ${timeoutMs / 1000} s`)); }, timeoutMs);
      this.pending.set(id, { res: (v) => { clearTimeout(timer); res(v); }, rej: (e) => { clearTimeout(timer); rej(e); } });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`in page: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  }

  async waitFor(expression, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try { if (await this.eval(expression)) return; } catch { /* mid-navigation */ }
      await sleep(50);
    }
    throw new Error(`timed out waiting for ${expression}`);
  }

  state() { return this.eval(`document.documentElement.dataset.state ?? null`); }
  waitState(s, ms) { return this.waitFor(`document.documentElement.dataset.state === '${s}'`, ms); }
  radius() { return this.eval(`Number(document.querySelector('#hit-layer').dataset.radius)`); }
  phi() { return this.eval(`Number(document.querySelector('#hit-layer').dataset.phi)`); }

  // A real pinch, synthesised by the browser: 'mouse' is a touchpad pinch
  // (which reaches the page as ctrl+wheel), 'touch' two fingers on a screen.
  pinch(source, scaleFactor) {
    return this.send('Input.synthesizePinchGesture', { x: W / 2, y: H / 2, scaleFactor, relativeSpeed: 400, gestureSourceType: source });
  }

  async load(url) {
    await this.send('Page.navigate', { url });
    await this.waitFor(`document.readyState === 'complete' && !!document.querySelector('#hit-layer')`);
    // Settled: the table has been drawn, which is after every tile has
    // registered for hit-testing. Drawing it uploads a label texture per
    // visible tile, so the texture count climbs and then holds. Two
    // canvases and a fixed pause were not enough: with the blur layer
    // working, SwiftShader's first frames are slow enough for a click to
    // arrive before the tiles could be hit.
    await this.waitFor(`document.querySelectorAll('canvas').length === 2 && window.__gl.textures > 0`);
    for (let last = -1, deadline = Date.now() + 20000; Date.now() < deadline; await sleep(500)) {
      const now = (await this.gl()).textures;
      if (now === last) break;
      last = now;
    }
    await sleep(300);
  }

  async mouse(type, x, y, buttons = 0) {
    await this.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: 1, pointerType: 'mouse' });
  }

  async click(x, y) {
    await this.mouse('mouseMoved', x, y);
    await this.mouse('mousePressed', x, y, 1);
    await this.mouse('mouseReleased', x, y);
  }

  async key(key, code = key, keyCode = 0) {
    for (const type of ['keyDown', 'keyUp']) await this.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: keyCode });
  }

  escape() { return this.key('Escape', 'Escape', 27); }

  // The accessible button for an element, as a keyboard user reaches it.
  activate(sym) {
    return this.eval(`(() => {
      const b = [...document.querySelectorAll('[role=grid] button, [role=list] button')]
        .find((x) => x.textContent.startsWith(${JSON.stringify(`${sym},`)}) || x.textContent.includes(${JSON.stringify(`(${sym})`)}));
      b.focus(); b.click(); return true;
    })()`);
  }

  panel() {
    return this.eval(`(() => {
      const p = document.querySelector('#detailPanel');
      const rows = Object.fromEntries([...p.querySelectorAll('.row')].map((r) => [r.firstChild.textContent, r.lastChild.textContent]));
      return { title: p.querySelector('h3')?.textContent, rows, note: p.querySelector('p')?.textContent };
    })()`);
  }

  isotopeOptions() { return this.eval(`[...document.querySelectorAll('[role=listbox] [role=option]')].map((o) => o.textContent.split(' ')[0])`); }
  gl() { return this.eval('({ ...window.__gl })'); }
}

// ---------------------------------------------------------------- checks ---

const results = [];
async function check(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ok    ${name}`);
  } catch (e) {
    results.push({ name, ok: false, why: e.message });
    console.log(`  FAIL  ${name}\n          ${e.message.split('\n')[0]}`);
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const eq = (a, b, what) => assert(JSON.stringify(a) === JSON.stringify(b), `${what}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);

async function run(page) {
  const url = (p = '') => `${page.origin}/${p}`;

  await check('the overview loads with the accessible grid and no page errors', async () => {
    await page.load(url());
    eq(await page.state(), 'overview', 'state');
    eq(await page.eval(`document.querySelectorAll('[role=grid] button').length`), 88, 'grid buttons');
    eq(await page.eval(`document.querySelectorAll('[role=list] button').length`), 30, 'lanthanide and actinide buttons');
    eq(page.errors, [], 'page errors');
  });

  // A touchpad pinch zooms by the scale the browser reports. A touchscreen
  // one follows the fingers: Chrome's synthetic fingers travel further than
  // its scaleFactor, which leaves out the slop they move before a pinch is
  // recognised, so the expected zoom is read from where they actually went.
  for (const [source, what] of [['mouse', 'touchpad'], ['touch', 'touchscreen']]) {
    await check(`a ${what} pinch zooms in and out with the pinch, not the page`, async () => {
      for (const [scale, word] of [[1.5, 'spreading'], [1 / 1.5, 'pinching']]) {
        const start = await page.radius();
        await page.eval(`(() => {
          if (!window.__fingers) {
            addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') __fingers[e.pointerId] = { from: [e.clientX, e.clientY] }; }, true);
            addEventListener('pointerup', (e) => { if (__fingers[e.pointerId]) __fingers[e.pointerId].to = [e.clientX, e.clientY]; }, true);
          }
          window.__fingers = {};
        })()`);
        await page.pinch(source, scale);
        await sleep(200);
        const end = await page.radius();
        let want = scale;
        if (source === 'touch') {
          const f = Object.values(await page.eval('__fingers'));
          const dist = (k) => Math.hypot(f[0][k][0] - f[1][k][0], f[0][k][1] - f[1][k][1]);
          want = dist('to') / dist('from');
        }
        assert(Math.abs((start / end) / want - 1) < 0.03, `${word} by ${want.toFixed(3)} took the camera from ${start} to ${end}`);
      }
      eq(await page.eval('visualViewport.scale'), 1, 'the page itself zoomed');
      eq(await page.state(), 'overview', 'state (a pinch is not a click)');
    });
  }

  // Before touch-action: none, the browser claimed a vertical touch drag as
  // a pan after a couple of moves and cancelled the pointer, so a finger
  // could not tilt the table (measured on 2026-10-01).
  await check('a one-finger touch drag upwards tilts the table', async () => {
    const before = await page.phi();
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const finger = (type, y) => page.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: W / 2, y, id: 1 }] });
    const y0 = H / 2 + 150;
    await finger('touchStart', y0);
    for (let i = 1; i <= 30; i++) { await finger('touchMove', y0 - i * 10); await sleep(16); }
    await finger('touchEnd');
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await sleep(200);
    const after = await page.phi();
    // drag() tilts 0.006 radians per pixel; the finger's slop is not counted.
    assert(after - before > 0.006 * 300 * 0.5, `the tilt went from ${before} to ${after}`);
    eq(await page.state(), 'overview', 'state (a drag is not a click)');
  });

  await check('a deep link opens the element, whatever the case of its symbol', async () => {
    await page.load(url('element/fe'));
    await page.waitState('popped');
    eq(await page.isotopeOptions(), ['Fe-54', 'Fe-56', 'Fe-57', 'Fe-58'], 'isotopes');
  });

  // globals.css writes backdrop-filter and -webkit-backdrop-filter; a CSS
  // minifier that keeps only the prefixed one leaves Chromium, and so
  // WebView2, with no blur at all.
  await check('regression: the table behind an open element is blurred', async () => {
    await page.waitFor(`document.querySelector('#blur-overlay').classList.contains('active')`);
    await sleep(900);
    eq(await page.eval(`getComputedStyle(document.querySelector('#blur-overlay')).backdropFilter`), 'blur(9px)', 'backdrop-filter');
    eq(await page.eval(`[...document.querySelectorAll('#backBtn, #detailPanel, #toast')].map((e) => getComputedStyle(e).backdropFilter)`),
      ['blur(6px)', 'blur(8px)', 'blur(6px)'], 'panels');
  });

  await check('an isotope deep link opens its detail panel', async () => {
    await page.load(url('element/Fe/isotope/56'));
    await page.waitState('detail');
    const p = await page.panel();
    eq(p.title, 'Fe-56', 'title');
    eq([p.rows.Protons, p.rows.Neutrons, p.rows.Electrons, p.rows.Stable], ['26', '30', '26', 'Yes'], 'rows');
    eq(await page.eval('location.pathname'), '/element/Fe/isotope/56', 'address');
  });

  await check('the isotope detail sits in the top-left corner, where the guide panel was', async () => {
    eq(await page.eval(`!!document.querySelector('#hud')`), false, 'guide panel present');
    // It slides in over 0.4s; wait for it to land.
    const at = `(() => { const r = document.querySelector('#detailPanel').getBoundingClientRect(); return [r.left, r.top]; })()`;
    await page.waitFor(`${at}[1] === 16`, 5000).catch(() => {});
    const r = await page.eval(at);
    eq(r, [16, 16], 'detail panel left, top');
  });

  // Over the panel there is nothing for a pinch to zoom, and the page itself
  // must not scale either: the app turns on WebView2's pinch handling so a
  // touchpad pinch reaches the camera.
  for (const [source, what] of [['mouse', 'touchpad'], ['touch', 'touchscreen']]) {
    await check(`a ${what} pinch over the detail panel zooms neither the page nor the camera`, async () => {
      const c = await page.eval(`(() => { const r = document.querySelector('#detailPanel').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      const start = await page.radius();
      await page.send('Input.synthesizePinchGesture', { x: c.x, y: c.y, scaleFactor: 1.5, relativeSpeed: 400, gestureSourceType: source });
      await sleep(200);
      const scale = await page.eval('visualViewport.scale');
      if (scale !== 1) await page.send('Emulation.resetPageScaleFactor');
      eq(scale, 1, 'the page zoom');
      eq(await page.radius(), start, 'the camera distance');
    });
  }

  await check('regression: every label is drawn in its own font, never a fallback', async () => {
    eq(await page.eval('window.__fallbackText.slice(0, 5)'), [], 'drawn before their font loaded (table, isotope cubes, atom caption)');
  });

  await check('regression: uranium-238 is shown as radioactive', async () => {
    await page.load(url('element/U/isotope/238'));
    await page.waitState('detail');
    const p = await page.panel();
    eq(p.rows.Stable, 'No', 'Stable row');
    assert(/radioactive/.test(p.note), `note: ${p.note}`);
  });

  await check('regression: protactinium-231 is shown as radioactive', async () => {
    await page.load(url('element/Pa/isotope/231'));
    await page.waitState('detail');
    eq((await page.panel()).rows.Stable, 'No', 'Stable row');
  });

  await check('regression: helium-4 is not shown as 100% beside helium-3', async () => {
    await page.load(url('element/He/isotope/4'));
    await page.waitState('detail');
    eq((await page.panel()).rows['Natural abundance'], '99.9999%', 'abundance');
  });

  await check('regression: protium shows its natural abundance', async () => {
    await page.load(url('element/H/isotope/1'));
    await page.waitState('detail');
    eq((await page.panel()).rows['Natural abundance'], '99.99%', 'abundance');
  });

  await check('regression: lawrencium shows its longest-lived isotope, Lr-266', async () => {
    await page.load(url('element/Lr'));
    await page.waitState('popped');
    eq(await page.isotopeOptions(), ['Lr-266'], 'isotopes');
  });

  for (const sym of ['Fe', 'H', 'Cs', 'Og']) {
    await check(`regression: a click in the middle of ${sym}'s tile opens ${sym}`, async () => {
      await page.load(url());
      const p = tileCenterOnScreen(sym, overviewCamera(W, H), W, H);
      await page.click(p.x, p.y);
      await page.waitState('popped');
      eq(await page.eval('location.pathname'), `/element/${sym}`, `address after a click at ${Math.round(p.x)},${Math.round(p.y)}`);
      await page.escape();
      await page.waitState('overview');
      eq(await page.eval('location.pathname'), '/', 'address after Escape');
    });
  }

  // A gap between tiles where a hidden pillar cube is the only solid thing
  // under the pointer.
  const cam0 = overviewCamera(W, H), roots0 = buildOverview();
  const gaps = hiddenPillarPoints(W, H).filter((p) => firstHit(hittable(roots0), cam0, p.x, p.y, W, H) === null);
  const target = gaps[Math.floor(gaps.length / 2)];

  await check(`regression: a click in the gap over a hidden pillar cube opens nothing (${target.sym} at ${target.x},${target.y})`, async () => {
    await page.load(url());
    await page.click(target.x, target.y);
    await sleep(1500);
    eq(await page.eval('location.pathname'), '/', 'address');
    eq(await page.state(), 'overview', 'state');
  });

  await check('regression: hovering there does not offer a pointer', async () => {
    await page.load(url());
    await page.mouse('mouseMoved', target.x - 40, target.y - 40);
    await page.mouse('mouseMoved', target.x, target.y);
    await sleep(100);
    eq(await page.eval(`document.querySelector('#hit-layer').style.cursor`), 'grab', 'cursor');
  });

  await check('regression: tilted, the pillars show and a click on a pillar cube opens it', async () => {
    await page.load(url());
    // Drag the view up 100px: phi rises by 0.6, past PHI_SHOW.
    await page.mouse('mouseMoved', 640, 700);
    await page.mouse('mousePressed', 640, 700, 1);
    for (let i = 1; i <= 10; i++) await page.mouse('mouseMoved', 640, 700 - i * 10, 1);
    await page.mouse('mouseReleased', 640, 600);
    await sleep(200);
    // The same drag, applied to a copy of the store's starting state.
    const start = { ...useCameraStore.getState() };
    useCameraStore.getState().drag(0, -100);
    const cam = new THREE.PerspectiveCamera(52, W / H, 0.1, 100);
    applyCameraState(cam);
    useCameraStore.setState(start);
    // Tilted, each cube is partly behind the one above it. Find, near the
    // middle of some lanthanide, a point that is that lanthanide and stays
    // so for 3px in every direction.
    const shown = buildOverview();
    for (const r of shown) r.visible = true;
    const at = (x, y) => firstHit(shown, cam, x, y, W, H)?.userData.el.sym;
    let sym = null, p = null;
    for (const s of LANTHANIDES) {
      const c = tileCenterOnScreen(s, cam, W, H);
      for (let dy = -30; dy <= 30 && !p; dy += 2) {
        for (let dx = -30; dx <= 30 && !p; dx += 2) {
          const x = Math.round(c.x) + dx, y = Math.round(c.y) + dy;
          if ([[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([u, v]) => at(x + u, y + v) === s)) p = { x, y };
        }
      }
      if (p) { sym = s; break; }
    }
    assert(p, 'no lanthanide is clear of its neighbours at this tilt');
    await page.click(p.x, p.y);
    await page.waitState('popped');
    eq(await page.eval('location.pathname'), `/element/${sym}`, `address after a click at ${Math.round(p.x)},${Math.round(p.y)}`);
  });

  await check('the keyboard reaches a lanthanide without tilting, and Escape steps back', async () => {
    await page.load(url());
    await page.activate('Gd');
    await page.waitState('popped');
    eq((await page.isotopeOptions()).length, 7, 'gadolinium has seven natural isotopes');
    await page.escape();
    await page.waitState('overview');
  });

  // One pop first so that anything created once and kept (shaders, the
  // atom's shared geometry) is in the baseline.
  async function cycleElement(sym) {
    await page.activate(sym);
    await page.waitState('popped');
    await sleep(250);
    await page.escape();
    await page.waitState('overview');
    await sleep(250);
  }
  async function cycleAtom(index) {
    await page.eval(`document.querySelectorAll('[role=listbox] [role=option]')[${index}].click()`);
    try {
      await page.waitState('detail');
    } catch (e) {
      throw new Error(`isotope ${index} never opened: the state stayed '${await page.state()}', document.hidden ${await page.eval('document.hidden')}`);
    }
    await sleep(250);
    await page.escape();
    await page.waitState('popped');
    await sleep(250);
  }

  await check('regression: popping elements and closing them again frees their textures', async () => {
    await page.load(url());
    await cycleElement('Fe');
    const before = await page.gl();
    for (const sym of ['Sn', 'Xe', 'Fe', 'Cd', 'U']) await cycleElement(sym);
    const after = await page.gl();
    eq(after.textures, before.textures, `live textures after five more pops (before ${before.textures})`);
  });

  await check('regression: opening and closing atom views frees their buffers', async () => {
    await page.load(url('element/Sn'));
    await page.waitState('popped');
    await cycleAtom(0);
    const before = await page.gl();
    for (const i of [1, 2, 3, 4, 5, 6]) await cycleAtom(i);
    const after = await page.gl();
    eq(after.buffers, before.buffers, `live buffers after six more atom views (before ${before.buffers})`);
  });

  await check('nothing was asked of anything but the app itself, fonts included', async () => {
    eq(page.refused, [], 'refused requests');
  });

  await check('no page errors over the whole run', async () => eq(page.errors, [], 'page errors'));
}

// ------------------------------------------------------------------ main ---

if (APP && process.platform !== 'win32') {
  console.log('SKIP: --app drives WebView2, which is Windows only');
  process.exit(0);
}
if (APP && !fs.existsSync(APP_EXE)) {
  console.log(`SKIP: no ${path.relative(ROOT, APP_EXE)} (run npm run tauri build first)`);
  process.exit(0);
}
if (!APP && !CHROME) {
  console.log('SKIP: no Chrome found (set CHROME to its path)');
  process.exit(0);
}

let server = null, browser = null;
try {
  if (APP) {
    browser = await launchApp();
    console.log(`checking ${path.relative(ROOT, APP_EXE)} in its own window:`);
  } else {
    if (!NO_BUILD) build();
    server = await serve();
    browser = await launchChrome(server.origin);
    console.log('checking the build in headless Chrome:');
  }
  await run(browser.page);
} finally {
  browser?.close();
  server?.stop();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length} checks: ${results.length - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
