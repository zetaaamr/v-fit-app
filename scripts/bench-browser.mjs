// Real-browser benchmark of the live try-on page (no extra dependencies:
// Chrome DevTools Protocol over Node's built-in WebSocket).
//
//   1. npm run build && npx next start -p 3100
//   2. powershell -File scripts/make-fake-camera.ps1 -Image public/images/home-hero.png -Out <clip.mjpeg>
//   3. node scripts/bench-browser.mjs --video <clip.mjpeg> [--url http://localhost:3100] [--out <dir>] [--headed]
//
// Chrome runs with a fresh temporary profile and a fake webcam fed from the
// clip, so the real getUserMedia → MediaPipe → solver → rig/cloth → three.js
// path is measured. Reported numbers come from the page's own counters
// (window.__vfitStats) and from CDP (heap, WebGL contexts, camera tracks).
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const BASE = arg('url', 'http://localhost:3100');
const VIDEO = arg('video');
const OUT = resolve(arg('out', join(tmpdir(), 'vfit-bench')));
const HEADED = process.argv.includes('--headed');
const CHROME = arg('chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
const PORT = 9333;
if (!VIDEO) throw new Error('--video <clip.mjpeg> is required');
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Chrome ───────────────────────────────────────────────────────────────────
const profile = mkdtempSync(join(tmpdir(), 'vfit-chrome-'));
const chrome = spawn(
  CHROME,
  [
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${PORT}`,
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${resolve(VIDEO)}`,
    '--force_high_performance_gpu',
    '--ignore-gpu-blocklist',
    '--js-flags=--expose-gc',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--window-size=1400,1000',
    ...(HEADED ? [] : ['--headless=new']),
    'about:blank',
  ],
  { stdio: 'ignore' }
);

let ws;
let seq = 0;
const pageErrors = [];
const pending = new Map();
const send = (method, params = {}, timeoutMs = 30000) =>
  new Promise((res, rej) => {
    const id = ++seq;
    // a frozen page never answers: fail loudly instead of hanging the run
    const timer = setTimeout(() => {
      pending.delete(id);
      rej(new Error(`CDP ${method} timed out after ${timeoutMs} ms (page frozen?)`));
    }, timeoutMs);
    pending.set(id, {
      res: (v) => {
        clearTimeout(timer);
        res(v);
      },
      rej: (e) => {
        clearTimeout(timer);
        rej(e);
      },
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, j) => {
          ws.onopen = r;
          ws.onerror = j;
        });
        ws.onmessage = (ev) => {
          const msg = JSON.parse(ev.data);
          if (msg.method === 'Runtime.exceptionThrown') {
            pageErrors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
          } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
            pageErrors.push(`console.${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`);
          }
          const p = pending.get(msg.id);
          if (!p) return;
          pending.delete(msg.id);
          if (msg.error) p.rej(new Error(msg.error.message));
          else p.res(msg.result);
        };
        return;
      }
    } catch {
      // Chrome still starting
    }
    await sleep(200);
  }
  throw new Error('could not reach Chrome DevTools');
}

// Counts WebGL contexts and camera tracks from inside the page.
const PROBE = `
  window.__probe = { gl: 0, glLost: 0, streams: [] };
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = getContext.call(this, type, ...rest);
    if (ctx && /webgl/.test(type) && !this.__counted) {
      this.__counted = true;
      window.__probe.gl++;
      // WeakRef: the probe must not keep canvases alive itself
      const rec = { stack: new Error().stack.split('\\n').slice(2, 7).join(' | '), lost: false, ref: new WeakRef(ctx) };
      (window.__probe.contexts ??= []).push(rec);
      this.addEventListener('webglcontextlost', () => {
        window.__probe.glLost++;
        rec.lost = true;
      });
    }
    return ctx;
  };
  const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => {
    const s = await gum(c);
    window.__probe.streams.push(s);
    return s;
  };
  // truly alive = still reachable AND not lost (event or GC may have released it)
  window.__aliveGl = () =>
    (window.__probe.contexts ?? []).filter((c) => {
      const gl = c.ref.deref();
      return gl && !gl.isContextLost();
    });
  window.__liveTracks = () =>
    window.__probe.streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length;
`;

const click = (label) =>
  evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim().startsWith(${JSON.stringify(label)}));
    if (!b) return false;
    b.click();
    return true;
  })()`);

async function waitFor(expr, timeoutMs, what) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await evaluate(expr).catch(() => false)) return true;
    await sleep(250);
  }
  throw new Error(`timeout: ${what}`);
}

async function heapMB() {
  await send('HeapProfiler.collectGarbage');
  await sleep(300);
  await send('HeapProfiler.collectGarbage');
  const { usedSize } = await send('Runtime.getHeapUsage');
  return +(usedSize / 1048576).toFixed(1);
}

const probe = () =>
  evaluate(
    `({ glCreated: __probe.gl, glAlive: __aliveGl().length, glLostEvents: __probe.glLost, liveTracks: __liveTracks(), appOverlays: window.__vfitOverlays ?? 0 })`
  );
const stats = () => evaluate('window.__vfitStats ?? null');
const bodyFound = () => evaluate(`document.body.textContent.includes('Tampak')`);

async function shot(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  const file = join(OUT, `${name}.png`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  return file;
}

async function sample(seconds) {
  const xs = [];
  for (let i = 0; i < seconds; i++) {
    await sleep(1000);
    const s = await stats();
    if (s) xs.push({ ...s, body: await bodyFound() });
  }
  const avg = (k) => +(xs.reduce((a, s) => a + s[k], 0) / Math.max(1, xs.length)).toFixed(2);
  return {
    fpsAvg: avg('fps'),
    fpsMin: Math.min(...xs.map((s) => s.fps)),
    workMs: avg('workMs'),
    detectMs: avg('detectMs'),
    garmentMs: avg('garmentMs'),
    quality: xs.at(-1)?.quality,
    downgrades: xs.at(-1)?.downgrades ?? [],
    bodyFoundPct: Math.round((xs.filter((s) => s.body).length / Math.max(1, xs.length)) * 100),
  };
}

async function openProduct(id) {
  await send('Page.navigate', { url: `${BASE}/try-on?product=${id}` });
  await waitFor(`document.readyState === 'complete' && !!document.querySelector('video')`, 30000, 'page load');
  await sleep(1500);
  await click('Nyalakan Kamera');
  await waitFor(`!!window.__vfitStats && window.__vfitStats.frames > 30`, 60000, 'camera + first frames');
}

// ── Run ──────────────────────────────────────────────────────────────────────
const report = { when: new Date().toISOString(), base: BASE, headless: !HEADED, runs: [], leak: null };
try {
  await connect();
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE });

  await send('Page.navigate', { url: `${BASE}/` });
  await sleep(2000);
  report.gpu = await evaluate(`(() => {
    const gl = document.createElement('canvas').getContext('webgl');
    const i = gl.getExtension('WEBGL_debug_renderer_info');
    const s = i ? gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return s;
  })()`);
  report.userAgent = await evaluate('navigator.userAgent');
  console.log(`GPU (WebGL): ${report.gpu}`);

  const ONLY = arg('only'); // 'perf' | 'leak' | 'sidebar' | undefined (all)
  if (ONLY === 'sidebar') {
    // product viewer without the camera: does each dataset model render?
    report.sidebar = [];
    for (const id of arg('products', 'dress-001,dragon-001,trouser-001,jacket-001').split(',')) {
      const errBefore = pageErrors.length;
      await send('Page.navigate', { url: `${BASE}/try-on?product=${id}` });
      const t0 = Date.now();
      // done = viewer canvas mounted and its spinner (vfit-spin) gone
      const msg = await waitFor(
        `(() => !!document.querySelector('canvas') && !document.querySelector('[aria-label="Memuat model 3D"]') && ![...document.querySelectorAll('div')].some((d) => d.style.animation.includes('vfit-spin')))()`,
        240000,
        `${id} viewer`
      ).then(() => 'loaded', (e) => String(e.message));
      const seconds = +((Date.now() - t0) / 1000).toFixed(1);
      await sleep(2500);
      const r = {
        id,
        seconds,
        status: msg,
        loadError: await evaluate(`document.body.textContent.includes('tidak dapat dimuat') || document.body.textContent.includes('tidak tersedia')`),
        files: await evaluate(
          `performance.getEntriesByType('resource').filter((e) => e.name.includes('/dataset/')).map((e) => ({ file: e.name.split('/dataset/')[1], MB: +(e.encodedBodySize / 1048576).toFixed(1), ms: Math.round(e.duration) }))`
        ),
        errors: pageErrors.slice(errBefore).map((e) => e.split('\n')[0].slice(0, 160)),
        screenshot: await shot(`sidebar-${id}`),
      };
      report.sidebar.push(r);
      console.log(`${id}: ${r.status} in ${r.seconds}s, error=${r.loadError}`);
      for (const f of r.files) console.log(`    ${f.file}  ${f.MB} MB  ${f.ms} ms`);
      for (const e of [...new Set(r.errors)]) console.log(`    ! ${e}`);
    }
    throw Object.assign(new Error('done'), { done: true });
  }
  const PRODUCTS = arg('products', 'dress-001,jacket-001').split(',');
  const MODES = arg('modes', 'Auto,Low,Medium,High').split(',');
  for (const id of ONLY === 'leak' ? [] : PRODUCTS) {
    await openProduct(id);
    for (const q of MODES) {
      await click(q);
      await sleep(4000); // rig rebuild + cloth settle + JIT
      const r = { product: id, mode: q, ...(await sample(8)), heapMB: await heapMB(), ...(await probe()) };
      r.screenshot = await shot(`${id}-${q.toLowerCase()}`);
      report.runs.push(r);
      console.log(
        `${id.padEnd(11)} ${q.padEnd(6)} → ${String(r.quality).padEnd(6)} fps ${r.fpsAvg} (min ${r.fpsMin})  kerja ${r.workMs} ms  MediaPipe ${r.detectMs} ms  baju ${r.garmentMs} ms  tubuh ${r.bodyFoundPct}%  heap ${r.heapMB} MB  WebGL hidup ${r.glAlive}` +
          (r.downgrades.length ? `  turun: ${r.downgrades.map((d) => `${d.from}→${d.to} (${d.workMs} ms, ${d.fps} fps)`).join(', ')}` : '')
      );
    }
  }

  if (ONLY === 'perf') throw Object.assign(new Error('done'), { done: true });

  // accessory: camera on, but no garment rig / overlay
  await openProduct('accessory-001');
  await sleep(3000);
  const acc = {
    hint: await evaluate(`document.body.textContent.includes('aksesori')`),
    qualityButtons: await evaluate(`[...document.querySelectorAll('button')].some((b) => b.textContent.startsWith('Auto'))`),
    ...(await probe()),
  };
  acc.screenshot = await shot('accessory-001');
  report.accessory = acc;
  console.log(`accessory-001: hint=${acc.hint} tombol kualitas=${acc.qualityButtons} WebGL hidup=${acc.glAlive}`);

  // camera on/off + quality switching cycles on one page
  await openProduct('dress-001');
  await click('Medium');
  await sleep(3000);
  const before = { heapMB: await heapMB(), ...(await probe()) };
  const CYCLES = 20;
  for (let i = 0; i < CYCLES; i++) {
    await click('Matikan Kamera');
    await sleep(400);
    await click('Nyalakan Kamera');
    // textContent, not innerText: buttons are uppercased by CSS
    await waitFor(`!!window.__vfitStats && document.body.textContent.includes('Matikan Kamera')`, 30000, 'restart');
    await sleep(800);
    await click(['Low', 'High', 'Medium'][i % 3]);
    await sleep(500);
  }
  await click('Medium');
  await sleep(2000);
  const afterOn = { heapMB: await heapMB(), ...(await probe()) };
  await click('Matikan Kamera');
  await sleep(1500);
  const afterOff = { heapMB: await heapMB(), ...(await probe()) };
  afterOff.aliveContexts = await evaluate(`__aliveGl().map((c) => c.stack)`);
  report.leak = { cycles: CYCLES, before, afterOn, afterOff };
  for (const s of afterOff.aliveContexts) console.log(`  konteks hidup dibuat di: ${s.slice(0, 300)}`);
  console.log(`siklus kamera on/off ×${CYCLES} (+ ganti kualitas):`);
  console.log(`  sebelum : heap ${before.heapMB} MB, WebGL hidup ${before.glAlive}, track kamera hidup ${before.liveTracks}`);
  console.log(`  sesudah : heap ${afterOn.heapMB} MB, WebGL hidup ${afterOn.glAlive}, track kamera hidup ${afterOn.liveTracks} (WebGL dibuat total ${afterOn.glCreated})`);
  console.log(`  kamera off: heap ${afterOff.heapMB} MB, WebGL hidup ${afterOff.glAlive}, track kamera hidup ${afterOff.liveTracks}, overlay hidup menurut app ${afterOff.appOverlays}`);
} catch (e) {
  if (e?.done) {
    // --only perf
  } else {
  report.error = String(e?.stack ?? e);
  console.error(e);
  try {
    console.error(`screenshot: ${await shot('error')}`);
    console.error(`page text: ${(await evaluate('document.body.innerText')).slice(0, 600)}`);
  } catch {
    // page gone
  }
  process.exitCode = 1;
  }
} finally {
  report.pageErrors = pageErrors;
  const uniq = [...new Set(pageErrors.map((e) => e.split('\n')[0].slice(0, 200)))];
  console.log(`page errors/warnings: ${pageErrors.length}${uniq.length ? '\n  ' + uniq.join('\n  ') : ''}`);
  writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`laporan: ${join(OUT, 'report.json')}`);
  try {
    await send('Browser.close');
  } catch {
    chrome.kill();
  }
  await sleep(1000);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
