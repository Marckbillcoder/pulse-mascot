/**
 * PulseMascot Shopify App Store Listing Visual Generator (1600x900)
 * Renders crisp, authentic product screenshots from live /demo and /admin views
 * using headless Chrome + CDP and converts them to high-res JPEGs in public/.
 *
 * Outputs (1600x900):
 *   - public/feature-banner-1600x900.jpg (+ feature-banner.jpg)
 *   - public/screenshot-1-1600x900.jpg (+ screenshot-1.jpg)
 *   - public/screenshot-2-1600x900.jpg (+ screenshot-2.jpg)
 *   - public/screenshot-3-1600x900.jpg (+ screenshot-3.jpg)
 */
const { spawn, spawnSync } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const TEMP_DIR = path.join(ROOT, 'temp_appstore_render');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

function buildShowcaseHtml(shot) {
  if (shot === 'feature') {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1600px;
    height: 900px;
    overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    background:
      radial-gradient(circle at 18% 20%, rgba(16, 185, 129, 0.22) 0%, transparent 45%),
      radial-gradient(circle at 82% 75%, rgba(99, 102, 241, 0.28) 0%, transparent 50%),
      linear-gradient(135deg, #090d16 0%, #0f172a 55%, #111827 100%);
    color: #f8fafc;
    display: flex;
    align-items: center;
    padding: 56px 64px;
    gap: 52px;
  }
  .left {
    flex: 0 0 600px;
    display: flex;
    flex-direction: column;
    gap: 22px;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    width: fit-content;
    padding: 9px 18px;
    border-radius: 999px;
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(52, 211, 153, 0.45);
    color: #6ee7b7;
    font-size: 14px;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: #34d399;
    box-shadow: 0 0 12px #34d399;
  }
  h1 {
    font-size: 56px;
    line-height: 1.08;
    font-weight: 900;
    letter-spacing: -0.03em;
    color: #ffffff;
  }
  h1 span {
    background: linear-gradient(135deg, #34d399, #818cf8);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  .sub {
    font-size: 21px;
    line-height: 1.5;
    color: #cbd5e1;
    max-width: 560px;
  }
  .points {
    display: flex;
    flex-direction: column;
    gap: 13px;
    margin-top: 6px;
  }
  .pt {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 18px;
    font-weight: 600;
    color: #e2e8f0;
  }
  .chk {
    width: 26px;
    height: 26px;
    border-radius: 8px;
    background: rgba(16, 185, 129, 0.2);
    border: 1px solid rgba(52, 211, 153, 0.5);
    color: #34d399;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 15px;
    font-weight: 900;
    flex-shrink: 0;
  }
  .footer-pills {
    display: flex;
    gap: 12px;
    margin-top: 10px;
    flex-wrap: wrap;
  }
  .fpill {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 12px;
    padding: 11px 18px;
    font-size: 15px;
    font-weight: 700;
    color: #f1f5f9;
  }
  .fpill strong { color: #34d399; }
  .right {
    flex: 1;
    height: 770px;
    display: flex;
    flex-direction: column;
    border-radius: 22px;
    overflow: hidden;
    border: 1px solid rgba(148, 163, 184, 0.28);
    box-shadow: 0 36px 90px rgba(0, 0, 0, 0.65);
    background: #0f172a;
  }
  .chrome {
    height: 44px;
    background: #1e293b;
    border-bottom: 1px solid rgba(148, 163, 184, 0.18);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 18px;
  }
  .dots { display: flex; gap: 8px; }
  .dots i { width: 11px; height: 11px; border-radius: 50%; display: block; }
  .addr {
    background: rgba(15, 23, 42, 0.75);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 8px;
    padding: 5px 16px;
    font-size: 13px;
    color: #94a3b8;
    font-weight: 600;
  }
  .tag {
    font-size: 12px;
    font-weight: 700;
    color: #6ee7b7;
  }
  .frame-wrap {
    flex: 1;
    position: relative;
    overflow: hidden;
  }
  iframe {
    width: 1160px;
    height: 920px;
    border: none;
    transform: scale(0.708);
    transform-origin: top left;
  }
</style>
</head>
<body>
  <div class="left">
    <div class="badge"><span class="dot"></span>Shopify Theme App Embed</div>
    <h1>Turn Passive Carts Into <span>Interactive Rewards</span></h1>
    <p class="sub">Replace static shipping bars with an animated cart companion that celebrates milestones and recovers exiting shoppers.</p>
    <div class="points">
      <div class="pt"><span class="chk">&#10003;</span>3-Tier Progress Bar (Free Shipping, Gift &amp; VIP)</div>
      <div class="pt"><span class="chk">&#10003;</span>5 Animated Vector Personas — Zero Theme Edits</div>
      <div class="pt"><span class="chk">&#10003;</span>Exit-Intent Saver Auto-Applies 1-Click Discounts</div>
      <div class="pt"><span class="chk">&#10003;</span>Built-In Empirical A/B Revenue Proof</div>
    </div>
    <div class="footer-pills">
      <div class="fpill"><strong>Free Plan</strong> $0/mo</div>
      <div class="fpill"><strong>15-Day Free Trial</strong> on Paid Plans</div>
    </div>
  </div>
  <div class="right">
    <div class="chrome">
      <div class="dots"><i style="background:#ef4444"></i><i style="background:#f59e0b"></i><i style="background:#10b981"></i></div>
      <div class="addr">your-store.myshopify.com</div>
      <div class="tag">App Embed Active</div>
    </div>
    <div class="frame-wrap">
      <iframe id="app-frame" src="/demo"></iframe>
    </div>
  </div>
</body>
</html>`;
  }

  const meta = {
    shot1: {
      step: 'FEATURE 1 • 3-TIER CART GAMIFICATION',
      title: 'Shoppers Add More When Every Milestone Triggers a Celebration',
      pill: 'Free Plan + Paid Tiers',
      url: 'your-store.myshopify.com/collections/all',
      src: '/demo'
    },
    shot2: {
      step: 'FEATURE 2 • EXIT-INTENT CART RECOVERY',
      title: 'Rescue Abandoning Shoppers With a 1-Click Auto-Applied Discount',
      pill: 'Auto-Applies SAVE10',
      url: 'your-store.myshopify.com/cart',
      src: '/demo'
    },
    shot3: {
      step: 'FEATURE 3 • SHOPIFY ADMIN CUSTOMIZER',
      title: 'Pick Your Persona, Tune 3 Reward Tiers & Preview Live in Seconds',
      pill: 'Zero Theme File Edits',
      url: 'admin.shopify.com/apps/pulsemascot',
      src: '/admin'
    }
  }[shot];

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1600px;
    height: 900px;
    overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    background: linear-gradient(160deg, #0b1120 0%, #111827 55%, #0f172a 100%);
    color: #f8fafc;
    display: flex;
    flex-direction: column;
    padding: 26px 40px 30px;
    gap: 18px;
  }
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
  }
  .tb-left {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .step-tag {
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #34d399;
  }
  .headline {
    font-size: 31px;
    font-weight: 900;
    letter-spacing: -0.02em;
    color: #ffffff;
  }
  .tb-pill {
    padding: 10px 20px;
    border-radius: 999px;
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(52, 211, 153, 0.45);
    color: #6ee7b7;
    font-size: 15px;
    font-weight: 800;
    white-space: nowrap;
  }
  .browser {
    flex: 1;
    display: flex;
    flex-direction: column;
    border-radius: 18px;
    overflow: hidden;
    border: 1px solid rgba(148, 163, 184, 0.28);
    box-shadow: 0 28px 70px rgba(0, 0, 0, 0.6);
    background: #0f172a;
  }
  .chrome {
    height: 40px;
    background: #1e293b;
    border-bottom: 1px solid rgba(148, 163, 184, 0.18);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 16px;
  }
  .dots { display: flex; gap: 8px; }
  .dots i { width: 11px; height: 11px; border-radius: 50%; display: block; }
  .addr {
    background: rgba(15, 23, 42, 0.75);
    border: 1px solid rgba(148, 163, 184, 0.2);
    border-radius: 7px;
    padding: 4px 16px;
    font-size: 12.5px;
    color: #cbd5e1;
    font-weight: 600;
  }
  .status {
    font-size: 12px;
    font-weight: 700;
    color: #94a3b8;
  }
  .frame-wrap {
    flex: 1;
    position: relative;
    overflow: hidden;
  }
  iframe {
    width: 1518px;
    height: 750px;
    border: none;
  }
</style>
</head>
<body>
  <div class="topbar">
    <div class="tb-left">
      <div class="step-tag">${meta.step}</div>
      <div class="headline">${meta.title}</div>
    </div>
    <div class="tb-pill">${meta.pill}</div>
  </div>
  <div class="browser">
    <div class="chrome">
      <div class="dots"><i style="background:#ef4444"></i><i style="background:#f59e0b"></i><i style="background:#10b981"></i></div>
      <div class="addr">${meta.url}</div>
      <div class="status">PulseMascot Live UI</div>
    </div>
    <div class="frame-wrap">
      <iframe id="app-frame" src="${meta.src}"></iframe>
    </div>
  </div>
</body>
</html>`;
}

function startProxyServer(port, upstreamPort) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const parsed = new URL(req.url, `http://127.0.0.1:${port}`);
      if (parsed.pathname === '/render-shot.html') {
        const shot = parsed.searchParams.get('shot') || 'feature';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
        res.end(buildShowcaseHtml(shot));
        return;
      }

      const proxyReq = http.request({
        hostname: '127.0.0.1',
        port: upstreamPort,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: `127.0.0.1:${upstreamPort}` }
      }, (proxyRes) => {
        const headers = { ...proxyRes.headers };
        delete headers['content-security-policy'];
        delete headers['x-frame-options'];
        res.writeHead(proxyRes.statusCode || 200, headers);
        proxyRes.pipe(res);
      });
      proxyReq.on('error', () => {
        res.writeHead(502);
        res.end('Upstream error');
      });
      req.pipe(proxyReq);
    });
    srv.listen(port, '127.0.0.1', () => resolve(srv));
  });
}

async function withChrome(cdpPort, width, height, fn) {
  const profileDir = path.join(TEMP_DIR, `profile_${cdpPort}`);
  fs.rmSync(profileDir, { recursive: true, force: true });
  fs.mkdirSync(profileDir, { recursive: true });

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    `--window-size=${width},${height}`,
    '--hide-scrollbars',
    '--mute-audio',
    `--user-data-dir=${profileDir}`,
    'about:blank'
  ], { stdio: 'ignore' });

  let wsUrl = null;
  for (let i = 0; i < 40; i++) {
    try {
      const listRaw = await new Promise((res, rej) => {
        http.get(`http://127.0.0.1:${cdpPort}/json/list`, r => {
          let b = '';
          r.on('data', c => { b += c; });
          r.on('end', () => res(b));
        }).on('error', rej);
      });
      const list = JSON.parse(listRaw);
      const t = list.find(x => x.type === 'page');
      if (t && t.webSocketDebuggerUrl) {
        wsUrl = t.webSocketDebuggerUrl;
        break;
      }
    } catch (_) {}
    await new Promise(r => setTimeout(r, 200));
  }
  if (!wsUrl) throw new Error('Chrome CDP target did not start');

  const ws = new WebSocket(wsUrl);
  let msgId = 1;
  const pending = new Map();
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = msgId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  ws.onmessage = (evt) => {
    const msg = JSON.parse(evt.data);
    if (msg.id && pending.has(msg.id)) {
      const h = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) h.reject(new Error(msg.error.message));
      else h.resolve(msg.result);
    }
  };

  try {
    await call('Page.enable');
    await call('Runtime.enable');
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false
    });
    return await fn(call);
  } finally {
    try { ws.close(); } catch (_) {}
    await new Promise((res) => {
      chrome.once('exit', res);
      if (process.platform === 'win32' && chrome.pid) {
        spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        chrome.kill();
      }
      setTimeout(res, 1200);
    });
  }
}

function writeJpgVariants(pngPath, baseName) {
  const outPrimary = path.join(PUBLIC_DIR, `${baseName}-1600x900.jpg`);
  const outAlias = path.join(PUBLIC_DIR, `${baseName}.jpg`);
  const res = spawnSync('ffmpeg', [
    '-y',
    '-i', pngPath,
    '-q:v', '2',
    outPrimary
  ], { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`ffmpeg failed for ${baseName}: ${res.stderr}`);
  }
  fs.copyFileSync(outPrimary, outAlias);
  console.log(`Generated ${baseName}-1600x900.jpg (${fs.statSync(outPrimary).size} bytes)`);
}

async function captureShot(call, proxyPort, shot, setupExpr, outBaseName) {
  await call('Page.navigate', { url: `http://127.0.0.1:${proxyPort}/render-shot.html?shot=${shot}` });
  for (let i = 0; i < 40; i++) {
    const ready = await call('Runtime.evaluate', {
      expression: `(() => {
        const f = document.getElementById('app-frame');
        const doc = f && f.contentDocument;
        return Boolean(doc && doc.readyState === 'complete' && doc.querySelector('store-mascot')?.shadowRoot);
      })()`,
      returnByValue: true
    });
    if (ready?.result?.value === true) break;
    await new Promise(r => setTimeout(r, 150));
  }
  await new Promise(r => setTimeout(r, 700));
  await call('Runtime.evaluate', {
    expression: setupExpr,
    awaitPromise: true,
    returnByValue: true
  });
  await new Promise(r => setTimeout(r, 950));
  const cap = await call('Page.captureScreenshot', { format: 'png' });
  const pngPath = path.join(TEMP_DIR, `${outBaseName}.png`);
  fs.writeFileSync(pngPath, Buffer.from(cap.data, 'base64'));
  writeJpgVariants(pngPath, outBaseName);
}

(async () => {
  fs.rmSync(TEMP_DIR, { recursive: true, force: true });
  fs.mkdirSync(TEMP_DIR, { recursive: true });

  const analyticsPath = path.join(ROOT, 'data', 'analytics.json');
  const origAnalytics = fs.existsSync(analyticsPath) ? fs.readFileSync(analyticsPath, 'utf8') : null;

  const upstreamPort = 3097;
  const proxyPort = 3099;
  const serverProc = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    env: { ...process.env, PORT: String(upstreamPort) },
    stdio: 'ignore'
  });

  try {
    let ok = false;
    for (let i = 0; i < 30; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${upstreamPort}/healthz`);
        if (r.ok) { ok = true; break; }
      } catch (_) {}
      await new Promise(r => setTimeout(r, 250));
    }
    if (!ok) throw new Error('server.js failed /healthz startup check');

    const proxySrv = await startProxyServer(proxyPort, upstreamPort);
    try {
      await withChrome(9355, 1600, 900, async (call) => {
        // 1. Feature Banner: Clean top of upgraded /demo with Boba celebrating $85 cart
        await captureShot(call, proxyPort, 'feature', `(() => {
          const doc = document.getElementById('app-frame').contentDocument;
          doc.defaultView.scrollTo(0, 0);
          const sel = doc.getElementById('select-persona');
          if (sel) { sel.value = 'boba'; sel.dispatchEvent(new Event('change')); }
          const add2 = doc.getElementById('quick-add-tier2');
          if (add2) add2.click();
        })()`, 'feature-banner');

        // 2. Screenshot 1: Clean Storefront Catalog + Customizer with Boba celebrating $85 Tier 2 Gift
        await captureShot(call, proxyPort, 'shot1', `(() => {
          const doc = document.getElementById('app-frame').contentDocument;
          const sel = doc.getElementById('select-persona');
          if (sel) { sel.value = 'boba'; sel.dispatchEvent(new Event('change')); }
          const add2 = doc.getElementById('quick-add-tier2');
          if (add2) add2.click();
          const grid = doc.querySelector('.grid');
          if (grid) {
            const top = grid.getBoundingClientRect().top + doc.defaultView.scrollY - 92;
            doc.defaultView.scrollTo(0, Math.max(0, top));
          }
        })()`, 'screenshot-1');

        // 3. Screenshot 2: Exit-Intent Recovery with Kitten (Pet) + SAVE10 auto-discount
        await captureShot(call, proxyPort, 'shot2', `(() => {
          const doc = document.getElementById('app-frame').contentDocument;
          const sel = doc.getElementById('select-persona');
          if (sel) { sel.value = 'pet'; sel.dispatchEvent(new Event('change')); }
          const add1 = doc.getElementById('quick-add-tier1');
          if (add1) add1.click();
          const grid = doc.querySelector('.grid');
          if (grid) {
            const top = grid.getBoundingClientRect().top + doc.defaultView.scrollY - 92;
            doc.defaultView.scrollTo(0, Math.max(0, top));
          }
          setTimeout(() => {
            const exitBtn = doc.getElementById('sim-exit-intent');
            if (exitBtn) exitBtn.click();
          }, 250);
        })()`, 'screenshot-2');

        // 4. Screenshot 3: Shopify Admin Customizer centered cleanly on Companion Picker & Interactive Preview
        await captureShot(call, proxyPort, 'shot3', `(() => {
          const doc = document.getElementById('app-frame').contentDocument;
          const win = doc.defaultView;
          const contentGrid = doc.querySelector('.content-grid');
          if (contentGrid) {
            const top = contentGrid.getBoundingClientRect().top + win.scrollY - 90;
            win.scrollTo(0, Math.max(0, top));
          }
          const dragonCard = doc.querySelector('.char-card[data-persona="dragon"]');
          if (dragonCard) dragonCard.click();
          if (win && typeof win.testPreviewCart === 'function') {
            win.testPreviewCart(125);
          }
          const toast = doc.getElementById('toast-banner');
          if (toast) toast.style.display = 'none';
        })()`, 'screenshot-3');
      });
    } finally {
      proxySrv.close();
    }
  } finally {
    try { serverProc.kill(); } catch (_) {}
    if (origAnalytics !== null) {
      try { fs.writeFileSync(analyticsPath, origAnalytics, 'utf8'); } catch (_) {}
    }
    try { fs.rmSync(TEMP_DIR, { recursive: true, force: true }); } catch (_) {}
  }
})();
