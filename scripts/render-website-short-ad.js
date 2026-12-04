/**
 * PulseMascot Live-Website Short Ad Renderer
 * Captures real interactive sessions of the live website (/demo + <store-mascot> + /admin)
 * in headless Chrome using deterministic virtual time (24 FPS) and compiles crisp 1080p
 * Landscape (16:9) & Vertical (9:16) MP4 commercial ads with synthesized soundtrack.
 */
const { spawn, spawnSync } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT, 'public');
const TEMP_DIR = path.join(ROOT, 'temp_website_ad_render');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const DURATION_SEC = 18.5;
const FPS = 24;
const TOTAL_FRAMES = Math.round(DURATION_SEC * FPS); // 444 frames
const FRAME_MS = 1000 / FPS;

if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });
fs.rmSync(TEMP_DIR, { recursive: true, force: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// 1. Synthesize Upbeat SaaS Tech Marimba / Warm Synth Commercial Soundtrack
// ---------------------------------------------------------------------------
function synthesizeSoundtrack(outWavPath) {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * DURATION_SEC);
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const wavBuffer = Buffer.alloc(44 + numSamples * blockAlign);

  wavBuffer.write('RIFF', 0);
  wavBuffer.writeUInt32LE(36 + numSamples * blockAlign, 4);
  wavBuffer.write('WAVEfmt ', 8);
  wavBuffer.writeUInt32LE(16, 16);
  wavBuffer.writeUInt16LE(1, 20);
  wavBuffer.writeUInt16LE(numChannels, 22);
  wavBuffer.writeUInt32LE(sampleRate, 24);
  wavBuffer.writeUInt32LE(sampleRate * blockAlign, 28);
  wavBuffer.writeUInt16LE(blockAlign, 32);
  wavBuffer.writeUInt16LE(16, 34);
  wavBuffer.write('data', 36);
  wavBuffer.writeUInt32LE(numSamples * blockAlign, 40);

  // Uplifting SaaS progression (Cmaj9 -> G6 -> Am7 -> Fmaj9, 108 BPM)
  const chords = [
    { bass: 130.81, arp: [261.63, 329.63, 392.00, 493.88, 587.33] },
    { bass: 98.00,  arp: [246.94, 293.66, 392.00, 493.88, 587.33] },
    { bass: 110.00, arp: [261.63, 329.63, 392.00, 440.00, 523.25] },
    { bass: 87.31,  arp: [220.00, 261.63, 349.23, 440.00, 523.25] },
  ];
  const beatDur = 60 / 108; // ~0.555s
  const eighthDur = beatDur / 2;
  const barDur = beatDur * 4;

  // Bright sparkle chimes synchronized with visual milestones
  const chimeTimes = [2.2, 4.1, 8.7, 10.6, 14.0, 16.5];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barDur) % chords.length;
    const chord = chords[barIdx];
    const barT = t % barDur;

    // Warm sub pad + root bass pulse
    const bassBeat = barT % beatDur;
    const bassEnv = Math.exp(-bassBeat * 3.8);
    const bass = Math.sin(2 * Math.PI * chord.bass * t) * 0.24 * bassEnv;

    // Crisp marimba / kalimba pluck arpeggio on eighth notes
    const stepIdx = Math.floor(barT / eighthDur);
    const stepT = barT % eighthDur;
    const noteFreq = chord.arp[stepIdx % chord.arp.length];
    const pluckEnv = Math.exp(-stepT * 11.5);
    const pluck = (Math.sin(2 * Math.PI * noteFreq * stepT) + 0.3 * Math.sin(4 * Math.PI * noteFreq * stepT)) * 0.26 * pluckEnv;

    // Soft warm chord bed
    let pad = 0;
    for (let k = 0; k < 3; k++) {
      pad += Math.sin(2 * Math.PI * chord.arp[k] * t) * 0.045;
    }

    // Milestone chime accents
    let chime = 0;
    for (const ct of chimeTimes) {
      if (t >= ct && t < ct + 1.4) {
        const dt = t - ct;
        chime += (Math.sin(2 * Math.PI * 1046.5 * dt) + 0.35 * Math.sin(2 * Math.PI * 1567.98 * dt)) * Math.exp(-dt * 4.5) * 0.22;
      }
    }

    let master = 1.0;
    if (t < 0.6) master = t / 0.6;
    else if (t > DURATION_SEC - 1.5) master = Math.max(0, (DURATION_SEC - t) / 1.5);

    const left = Math.max(-1, Math.min(1, (bass + pluck * 0.9 + pad + chime * 0.85) * master));
    const right = Math.max(-1, Math.min(1, (bass + pluck * 1.1 + pad + chime * 1.05) * master));

    const off = 44 + i * blockAlign;
    wavBuffer.writeInt16LE(Math.floor(left * 31000), off);
    wavBuffer.writeInt16LE(Math.floor(right * 31000), off + 2);
  }

  fs.writeFileSync(outWavPath, wavBuffer);
}

// ---------------------------------------------------------------------------
// 2. Director HTML (Wraps REAL live /demo & /admin iframes + website aesthetic)
// ---------------------------------------------------------------------------
function buildDirectorHtml(mode) {
  const isVertical = mode === 'vertical';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>PulseMascot Website Showcase Director</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background-color: #090d16;
    background-image:
      radial-gradient(circle at 14% 12%, rgba(99, 102, 241, 0.24), transparent 38%),
      radial-gradient(circle at 86% 24%, rgba(16, 185, 129, 0.16), transparent 36%),
      radial-gradient(circle at 50% 88%, rgba(139, 92, 246, 0.18), transparent 44%);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
    color: #f8fafc;
  }

  .stage {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: ${isVertical ? 'flex-start' : 'center'};
    padding: ${isVertical ? '52px 36px 40px' : '22px 44px 28px'};
    gap: ${isVertical ? '28px' : '16px'};
    position: relative;
  }

  /* Top Advantage Callout Header — mirrors index.html hero typography */
  .callout-bar {
    width: 100%;
    max-width: ${isVertical ? '1008px' : '1740px'};
    display: flex;
    flex-direction: ${isVertical ? 'column' : 'row'};
    align-items: ${isVertical ? 'center' : 'center'};
    justify-content: space-between;
    text-align: ${isVertical ? 'center' : 'left'};
    gap: ${isVertical ? '14px' : '24px'};
    padding: ${isVertical ? '16px 24px' : '12px 24px'};
    background: rgba(15, 23, 42, 0.72);
    border: 1px solid rgba(99, 102, 241, 0.35);
    border-radius: 20px;
    backdrop-filter: blur(14px);
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
    z-index: 20;
    flex-shrink: 0;
  }

  .callout-left {
    display: flex;
    flex-direction: column;
    align-items: ${isVertical ? 'center' : 'flex-start'};
    gap: 6px;
  }

  .adv-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: ${isVertical ? '15px' : '12.5px'};
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #a5b4fc;
    background: rgba(99, 102, 241, 0.16);
    border: 1px solid rgba(99, 102, 241, 0.42);
    padding: 5px 14px;
    border-radius: 999px;
  }
  .adv-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: linear-gradient(135deg, #818cf8, #34d399);
    box-shadow: 0 0 10px rgba(52, 211, 153, 0.9);
  }

  .callout-title {
    font-size: ${isVertical ? '42px' : '32px'};
    font-weight: 800;
    letter-spacing: -0.025em;
    line-height: 1.12;
    color: #ffffff;
  }

  .callout-sub {
    font-size: ${isVertical ? '21px' : '15.5px'};
    color: #94a3b8;
    font-weight: 500;
  }

  .step-pills {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: center;
  }
  .step-pill {
    font-size: ${isVertical ? '14px' : '12.5px'};
    font-weight: 700;
    padding: 7px 13px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: #94a3b8;
    transition: all 0.25s ease;
  }
  .step-pill.active {
    background: linear-gradient(135deg, rgba(79, 70, 229, 0.35), rgba(16, 185, 129, 0.25));
    border-color: #34d399;
    color: #ffffff;
    box-shadow: 0 0 16px rgba(52, 211, 153, 0.28);
  }

  /* Browser Window Wrapping REAL Website Iframes */
  .browser-shell {
    width: ${isVertical ? '1008px' : '1740px'};
    height: ${isVertical ? '1360px' : '890px'};
    border-radius: 22px;
    background: #0b1120;
    border: 1px solid rgba(99, 102, 241, 0.45);
    box-shadow: 0 32px 80px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.06);
    overflow: hidden;
    display: flex;
    flex-direction: column;
    position: relative;
    flex-shrink: 0;
  }

  .browser-chrome {
    height: 44px;
    background: rgba(15, 23, 42, 0.96);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 18px;
    flex-shrink: 0;
  }
  .traffic-lights {
    display: flex;
    gap: 8px;
  }
  .tl { width: 12px; height: 12px; border-radius: 50%; }
  .tl-r { background: #ff5f57; }
  .tl-y { background: #febc2e; }
  .tl-g { background: #28c840; }

  .address-bar {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 999px;
    padding: 5px 24px;
    font-size: 13px;
    font-weight: 600;
    color: #cbd5e1;
    letter-spacing: 0.01em;
  }

  .badge-verified {
    font-size: 12px;
    font-weight: 700;
    color: #34d399;
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(16, 185, 129, 0.35);
    padding: 4px 12px;
    border-radius: 999px;
  }

  .viewport-wrap {
    flex: 1;
    position: relative;
    overflow: hidden;
    background: #090d16;
  }

  .camera-rig {
    width: 100%;
    height: 100%;
    position: relative;
    transform-origin: 85% 82%;
    transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .frame-layer {
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity 0.45s ease;
  }
  .frame-layer.visible {
    opacity: 1;
  }

  iframe.site-frame {
    border: none;
    transform-origin: top left;
    background: #090d16;
    ${isVertical
      ? 'width: 560px; height: 731px; transform: scale(1.8);'
      : 'width: 1328px; height: 646px; transform: scale(1.31);'}
  }
  ${isVertical ? `
  iframe#admin-frame {
    width: 760px;
    height: 993px;
    transform: scale(1.326);
    background: #f6f6f7;
  }` : `
  iframe#admin-frame {
    background: #f6f6f7;
  }`}

  /* Persona Toast Badge floating inside Showcase */
  .persona-toast {
    position: absolute;
    left: 28px;
    bottom: 28px;
    background: rgba(15, 23, 42, 0.92);
    border: 1px solid rgba(99, 102, 241, 0.5);
    border-radius: 14px;
    padding: 12px 18px;
    display: flex;
    align-items: center;
    gap: 12px;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55);
    opacity: 0;
    transform: translateY(10px);
    transition: all 0.25s ease;
    z-index: 30;
  }
  .persona-toast.show {
    opacity: 1;
    transform: translateY(0);
  }
  .persona-toast-emoji { font-size: 28px; }
  .persona-toast-label { font-size: 13px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
  .persona-toast-name { font-size: 18px; color: #fff; font-weight: 800; }

  /* Animated Pointer Cursor & Click Ripple */
  .cursor-el {
    position: absolute;
    width: 28px;
    height: 28px;
    z-index: 60;
    pointer-events: none;
    transform: translate(-4px, -2px);
    filter: drop-shadow(0 4px 10px rgba(0,0,0,0.55));
    opacity: 0;
  }
  .click-ring {
    position: absolute;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 3px solid #34d399;
    background: rgba(52, 211, 153, 0.2);
    transform: translate(-50%, -50%) scale(0.2);
    opacity: 0;
    pointer-events: none;
    z-index: 59;
  }
  .click-ring.pop {
    animation: ripplePop 0.45s ease-out forwards;
  }
  @keyframes ripplePop {
    0% { transform: translate(-50%, -50%) scale(0.25); opacity: 1; }
    100% { transform: translate(-50%, -50%) scale(1.45); opacity: 0; }
  }

  /* Bottom Footer Advantages Bar (for Vertical) */
  .bottom-benefits {
    display: ${isVertical ? 'flex' : 'none'};
    width: 100%;
    max-width: 1008px;
    justify-content: center;
    flex-wrap: wrap;
    gap: 12px;
  }
  .benefit-chip {
    background: rgba(30, 41, 59, 0.72);
    border: 1px solid rgba(99, 102, 241, 0.35);
    border-radius: 999px;
    padding: 10px 20px;
    font-size: 17px;
    font-weight: 700;
    color: #e2e8f0;
  }
  .benefit-chip strong { color: #34d399; }

  /* Finale Website Hero Card */
  .outro-overlay {
    position: absolute;
    inset: 0;
    background-color: #090d16;
    background-image:
      radial-gradient(circle at 20% 20%, rgba(99, 102, 241, 0.28), transparent 45%),
      radial-gradient(circle at 80% 75%, rgba(16, 185, 129, 0.22), transparent 45%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 48px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.45s ease;
    z-index: 70;
  }
  .outro-overlay.visible { opacity: 1; }

  .outro-brand {
    display: inline-flex;
    align-items: center;
    gap: 14px;
    font-size: ${isVertical ? '32px' : '26px'};
    font-weight: 800;
    margin-bottom: 24px;
    color: #e2e8f0;
  }
  .outro-dot {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: linear-gradient(135deg, #818cf8, #34d399);
    box-shadow: 0 0 24px rgba(129, 140, 248, 0.9);
  }
  .outro-h1 {
    font-size: ${isVertical ? '64px' : '64px'};
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.08;
    max-width: 1000px;
    background: linear-gradient(135deg, #ffffff 35%, #a5b4fc 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    margin-bottom: 20px;
  }
  .outro-sub {
    font-size: ${isVertical ? '26px' : '22px'};
    color: #94a3b8;
    max-width: 820px;
    margin-bottom: 34px;
  }
  .outro-features {
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
    justify-content: center;
    margin-bottom: 38px;
  }
  .outro-pill {
    padding: 12px 22px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.14);
    font-size: ${isVertical ? '20px' : '17px'};
    font-weight: 700;
    color: #f8fafc;
  }
  .outro-cta {
    padding: 18px 36px;
    border-radius: 999px;
    background: linear-gradient(135deg, #4f46e5, #10b981);
    color: #ffffff;
    font-size: ${isVertical ? '24px' : '21px'};
    font-weight: 800;
    box-shadow: 0 18px 42px rgba(79, 70, 229, 0.45);
  }
</style>
</head>
<body>
  <div class="stage">
    <div class="callout-bar">
      <div class="callout-left">
        <div class="adv-pill"><span class="adv-dot"></span><span id="adv-badge">SHOPIFY APP • STOREFRONT COMPANION</span></div>
        <div class="callout-title" id="adv-title">Stop Losing Carts to Boring Banners</div>
        <div class="callout-sub" id="adv-sub">PulseMascot guides every shopper to higher order value in real time.</div>
      </div>
      <div class="step-pills">
        <div class="step-pill active" id="step-1">1. Gamified AOV</div>
        <div class="step-pill" id="step-2">2. 5 Personas</div>
        <div class="step-pill" id="step-3">3. Exit Saver</div>
        <div class="step-pill" id="step-4">4. A/B Proof</div>
      </div>
    </div>

    <div class="browser-shell">
      <div class="browser-chrome">
        <div class="traffic-lights"><span class="tl tl-r"></span><span class="tl tl-y"></span><span class="tl tl-g"></span></div>
        <div class="address-bar" id="url-bar">🔒 pulse-mascot.onrender.com/demo</div>
        <div class="badge-verified">0 Invasive Scopes • App Embed</div>
      </div>

      <div class="viewport-wrap">
        <div class="camera-rig" id="camera-rig">
          <div class="frame-layer visible" id="layer-demo">
            <iframe class="site-frame" id="demo-frame" src="/demo"></iframe>
          </div>
          <div class="frame-layer" id="layer-admin">
            <iframe class="site-frame" id="admin-frame" src="/admin"></iframe>
          </div>
        </div>

        <div class="persona-toast" id="persona-toast">
          <div class="persona-toast-emoji" id="pt-emoji">🐱</div>
          <div>
            <div class="persona-toast-label">Active Persona • 0 Code</div>
            <div class="persona-toast-name" id="pt-name">Kitten (Pet)</div>
          </div>
        </div>

        <svg class="cursor-el" id="cursor" viewBox="0 0 24 24" fill="none">
          <path d="M4 2L20 11.5L12.5 13.8L9.5 21L4 2Z" fill="#ffffff" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round"/>
        </svg>
        <div class="click-ring" id="click-ring"></div>

        <div class="outro-overlay" id="outro-overlay">
          <div class="outro-brand"><span class="outro-dot"></span><span>PulseMascot • Cart Companion</span></div>
          <div class="outro-h1">Higher AOV. Fewer Abandoned Carts.</div>
          <div class="outro-sub">Gamified 3-tier cart milestones, 1-click exit recovery &amp; built-in A/B revenue proof for Shopify.</div>
          <div class="outro-features">
            <div class="outro-pill">✓ $0/mo Forever Free Tier</div>
            <div class="outro-pill">✓ 15-Day Free Trial</div>
            <div class="outro-pill">✓ 1-Click Theme App Embed</div>
            <div class="outro-pill">✓ 0 Invasive Data Scopes</div>
          </div>
          <div class="outro-cta">Try Live Demo → pulse-mascot.onrender.com/demo</div>
        </div>
      </div>
    </div>

    <div class="bottom-benefits">
      <div class="benefit-chip"><strong>✓</strong> Theme App Embed (0 Code)</div>
      <div class="benefit-chip"><strong>✓</strong> 0 Customer PII Scopes</div>
      <div class="benefit-chip"><strong>✓</strong> Free Tier + 15-Day Trial</div>
    </div>
  </div>

<script>
  const scaleFactor = ${isVertical ? 1.8 : 1.31};
  const isVertical = ${isVertical};
  const fired = new Set();

  function once(key, fn) {
    if (fired.has(key)) return;
    fired.add(key);
    try { fn(); } catch (e) { console.warn('Director step err:', key, e); }
  }

  function setHeader(pillIdx, badge, title, sub) {
    document.getElementById('adv-badge').textContent = badge;
    document.getElementById('adv-title').textContent = title;
    document.getElementById('adv-sub').textContent = sub;
    [1, 2, 3, 4].forEach(i => {
      document.getElementById('step-' + i).classList.toggle('active', i === pillIdx);
    });
  }

  function getIframeElCenter(iframeId, selector) {
    const iframe = document.getElementById(iframeId);
    const doc = iframe && iframe.contentDocument;
    if (!doc) return { x: 400, y: 400 };
    const el = doc.querySelector(selector);
    if (!el) return { x: 400, y: 400 };
    const rect = el.getBoundingClientRect();
    return {
      x: (rect.left + rect.width / 2) * scaleFactor,
      y: (rect.top + rect.height / 2) * scaleFactor,
      el
    };
  }

  function moveCursor(x, y, visible = true) {
    const c = document.getElementById('cursor');
    c.style.opacity = visible ? '1' : '0';
    c.style.left = x + 'px';
    c.style.top = y + 'px';
  }

  function triggerRipple(x, y) {
    const ring = document.getElementById('click-ring');
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    ring.classList.remove('pop');
    void ring.offsetWidth;
    ring.classList.add('pop');
  }

  function showPersonaToast(emoji, name, show) {
    const toast = document.getElementById('persona-toast');
    document.getElementById('pt-emoji').textContent = emoji;
    document.getElementById('pt-name').textContent = name;
    toast.classList.toggle('show', show);
  }

  window.__directorReady = function() {
    const d = document.getElementById('demo-frame');
    const a = document.getElementById('admin-frame');
    return Boolean(
      d && d.contentDocument && d.contentDocument.querySelector('#quick-add-tier1') &&
      d.contentDocument.querySelector('store-mascot') &&
      a && a.contentDocument && a.contentDocument.querySelector('[data-tab="analytics"]')
    );
  };

  let cursorStart = { x: 300, y: 260 };
  let cursorTarget = { x: 300, y: 260 };
  let cursorT0 = 0;
  let cursorDur = 0.6;

  function aimCursor(sec, x, y, dur = 0.55) {
    cursorStart = { ...cursorTarget };
    cursorTarget = { x, y };
    cursorT0 = sec;
    cursorDur = dur;
  }

  window.__updateDirector = function(sec) {
    const demoDoc = document.getElementById('demo-frame').contentDocument;
    const adminDoc = document.getElementById('admin-frame').contentDocument;
    const demoWin = document.getElementById('demo-frame').contentWindow;
    const camera = document.getElementById('camera-rig');

    // Initial framing at t=0: full unclipped Website Hero!
    once('init_scroll', () => {
      if (demoWin) demoWin.scrollTo(0, 0);
      moveCursor(320, 260, true);
    });

    // 1.15s: Scroll cleanly to Product Cards + Mascot + Customizer (zero half-cut heading)
    if (sec >= 1.15) {
      once('s1_scroll', () => {
        if (demoWin) demoWin.scrollTo(0, isVertical ? 545 : 320);
      });
    }

    // 1.4s: Switch headline to Advantage 1 & glide cursor to Matcha ($35) button
    if (sec >= 1.35) {
      once('s1_header', () => {
        setHeader(1, 'ADVANTAGE 1 • GAMIFIED AOV', 'Turn Every Cart Into a 3-Tier Reward Quest', 'Shoppers watch progress climb toward Free Shipping, Free Gifts & VIP Perks.');
        const pos = getIframeElCenter('demo-frame', '.product-add-btn[data-price="35"]');
        aimCursor(sec, pos.x, pos.y, 0.75);
      });
    }

    // 2.2s: Click Matcha ($35) -> Cart reaches $50 (Tier 1 Free Shipping + Confetti!)
    if (sec >= 2.15) {
      once('s1_click_matcha', () => {
        const pos = getIframeElCenter('demo-frame', '.product-add-btn[data-price="35"]');
        triggerRipple(pos.x, pos.y);
        if (pos.el) pos.el.click();
        const pos2 = getIframeElCenter('demo-frame', '#quick-add-tier2');
        aimCursor(sec + 0.35, pos2.x, pos2.y, 0.85);
      });
    }

    // 3.9s: Click Tier 2 ($80 Mystery Gift!) + subtle focus zoom toward mascot & cart bar
    if (sec >= 3.95) {
      once('s1_click_tier2', () => {
        const pos = getIframeElCenter('demo-frame', '#quick-add-tier2');
        triggerRipple(pos.x, pos.y);
        if (pos.el) pos.el.click();
        camera.style.transformOrigin = isVertical ? '82% 85%' : '88% 85%';
        camera.style.transform = isVertical ? 'scale(1.06)' : 'scale(1.14)';
      });
    }

    // 5.8s: Advantage 2 — 5 Brand Personas & Zero Theme Code
    if (sec >= 5.8) {
      once('s2_header', () => {
        camera.style.transform = 'scale(1)';
        setHeader(2, 'ADVANTAGE 2 • 5 BRAND PERSONAS', 'Switch Mascot Vibes in 1 Click — Zero Code', 'Installs as a Shopify App Embed. Zero leftover files or scripts if uninstalled.');
        const sel = getIframeElCenter('demo-frame', '#select-persona');
        aimCursor(sec, sel.x, sel.y, 0.55);
      });
    }

    if (sec >= 6.4) {
      once('s2_pet', () => {
        const mascot = demoDoc.querySelector('store-mascot');
        const sel = demoDoc.querySelector('#select-persona');
        if (sel) { sel.value = 'pet'; sel.dispatchEvent(new Event('change')); }
        else if (mascot) mascot.setAttribute('persona', 'pet');
        showPersonaToast('🐱', 'Kitten Persona', true);
      });
    }
    if (sec >= 7.2) {
      once('s2_boba', () => {
        const sel = demoDoc.querySelector('#select-persona');
        if (sel) { sel.value = 'boba'; sel.dispatchEvent(new Event('change')); }
        showPersonaToast('🧋', 'Boba Persona', true);
      });
    }
    if (sec >= 8.0) {
      once('s2_ghost', () => {
        const sel = demoDoc.querySelector('#select-persona');
        if (sel) { sel.value = 'ghost'; sel.dispatchEvent(new Event('change')); }
        showPersonaToast('👻', 'Ghost Persona', true);
      });
    }
    if (sec >= 8.7) {
      once('s2_dragon_tier3', () => {
        const sel = demoDoc.querySelector('#select-persona');
        if (sel) { sel.value = 'dragon'; sel.dispatchEvent(new Event('change')); }
        showPersonaToast('🐉', 'Dragon Persona • VIP Unlocked!', true);
        const btn3 = demoDoc.querySelector('#quick-add-tier3');
        if (btn3) btn3.click();
      });
    }

    // 9.9s: Advantage 3 — Exit-Intent Cart Saver
    if (sec >= 9.9) {
      once('s3_exit_intent', () => {
        showPersonaToast('', '', false);
        setHeader(3, 'ADVANTAGE 3 • EXIT-INTENT SAVER', 'Rescue Abandoning Shoppers Automatically', 'Detects browser exit & applies code SAVE10 in 1 click at checkout.');
        aimCursor(sec, isVertical ? 500 : 880, 12, 0.55);
      });
    }
    if (sec >= 10.55) {
      once('s3_trigger_exit', () => {
        const btnExit = demoDoc.querySelector('#sim-exit-intent');
        if (btnExit) btnExit.click();
        camera.style.transformOrigin = isVertical ? '84% 88%' : '90% 88%';
        camera.style.transform = isVertical ? 'scale(1.06)' : 'scale(1.18)';
      });
    }
    if (sec >= 12.2) {
      once('s3_checkout_preview', () => {
        camera.style.transform = 'scale(1)';
        const chkBtn = demoDoc.querySelector('#quick-checkout-btn');
        const pos = getIframeElCenter('demo-frame', '#quick-checkout-btn');
        aimCursor(sec, pos.x, pos.y, 0.3);
        triggerRipple(pos.x, pos.y);
        if (chkBtn) chkBtn.click();
      });
    }

    // 13.7s: Advantage 4 — Shopify Admin Polaris A/B Proof
    if (sec >= 13.7) {
      once('s4_admin', () => {
        camera.style.transform = 'scale(1)';
        document.getElementById('url-bar').textContent = '🔒 admin.shopify.com/store/your-brand/apps/pulsemascot';
        setHeader(4, 'ADVANTAGE 4 • BUILT-IN A/B PROOF', 'Prove Exact ROI With 0 Invasive Scopes', 'Live Mascot vs. Control analytics & AI threshold recommendations inside Shopify Admin.');
        const tabBtn = adminDoc.querySelector('[data-tab="analytics"]');
        if (tabBtn) tabBtn.click();
        document.getElementById('layer-demo').classList.remove('visible');
        document.getElementById('layer-admin').classList.add('visible');
        moveCursor(300, 200, false);
        const adminWin = document.getElementById('admin-frame').contentWindow;
        if (adminWin) adminWin.scrollTo(0, isVertical ? 0 : 72);
      });
    }

    // 16.2s: Outro Card
    if (sec >= 16.2) {
      once('s5_outro', () => {
        document.getElementById('adv-badge').textContent = 'PULSEMASCOT • SHOPIFY APP';
        document.getElementById('adv-title').textContent = 'Ready to Boost Storefront Conversions?';
        document.getElementById('adv-sub').textContent = 'Start free at $0/mo or try paid tiers free for 15 days — 100% native Shopify Billing.';
        [1, 2, 3, 4].forEach(i => document.getElementById('step-' + i).classList.add('active'));
        document.getElementById('outro-overlay').classList.add('visible');
      });
    }

    // Smooth interpolated pointer glide
    const cProg = Math.min(1, Math.max(0, (sec - cursorT0) / cursorDur));
    const ease = cProg < 0.5 ? 2 * cProg * cProg : 1 - Math.pow(-2 * cProg + 2, 2) / 2;
    const cx = cursorStart.x + (cursorTarget.x - cursorStart.x) * ease;
    const cy = cursorStart.y + (cursorTarget.y - cursorStart.y) * ease;
    if (sec < 13.7) moveCursor(cx, cy, true);
  };
</script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// 3. Same-Origin Proxy Server (:3098) -> Forwards /demo, /admin, /api to :3000
// ---------------------------------------------------------------------------
function startDirectorServer(port) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const parsed = new URL(req.url, `http://127.0.0.1:${port}`);
      if (parsed.pathname === '/ad-director.html') {
        const mode = parsed.searchParams.get('mode') === 'vertical' ? 'vertical' : 'landscape';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
        res.end(buildDirectorHtml(mode));
        return;
      }

      const proxyReq = http.request({
        hostname: '127.0.0.1',
        port: 3000,
        path: req.url,
        method: req.method,
        headers: { ...req.headers, host: '127.0.0.1:3000' }
      }, (proxyRes) => {
        const headers = { ...proxyRes.headers };
        // Allow our local director shell to embed /admin cleanly
        delete headers['content-security-policy'];
        delete headers['x-frame-options'];
        res.writeHead(proxyRes.statusCode || 200, headers);
        proxyRes.pipe(res);
      });
      proxyReq.on('error', () => {
        res.writeHead(502);
        res.end('Upstream :3000 unavailable');
      });
      req.pipe(proxyReq);
    });
    srv.listen(port, '127.0.0.1', () => resolve(srv));
  });
}

// ---------------------------------------------------------------------------
// 4. CDP Frame Capture & FFmpeg MP4 Compilation
// ---------------------------------------------------------------------------
async function renderVariant(mode, port, audioPath) {
  const isVertical = mode === 'vertical';
  const width = isVertical ? 1080 : 1920;
  const height = isVertical ? 1920 : 1080;
  const cdpPort = isVertical ? 9342 : 9341;
  const framesDir = path.join(TEMP_DIR, `frames_${mode}`);
  const profileDir = path.join(TEMP_DIR, `profile_${mode}`);
  fs.mkdirSync(framesDir, { recursive: true });
  fs.mkdirSync(profileDir, { recursive: true });

  console.log(`\n🎬 Rendering ${mode.toUpperCase()} (${width}x${height}, ${TOTAL_FRAMES} frames @ ${FPS}fps)...`);

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    `--window-size=${width},${height}`,
    '--hide-scrollbars',
    '--mute-audio',
    `--user-data-dir=${profileDir}`,
    'about:blank'
  ], { stdio: 'ignore' });

  const targetUrl = `http://127.0.0.1:${port}/ad-director.html?mode=${mode}`;

  // Wait for CDP endpoint
  let targetWsUrl = null;
  for (let i = 0; i < 30; i++) {
    try {
      const listRaw = await new Promise((res, rej) => {
        http.get(`http://127.0.0.1:${cdpPort}/json/list`, r => {
          let b = '';
          r.on('data', c => b += c);
          r.on('end', () => res(b));
        }).on('error', rej);
      });
      const list = JSON.parse(listRaw);
      const t = list.find(x => x.type === 'page');
      if (t && t.webSocketDebuggerUrl) {
        targetWsUrl = t.webSocketDebuggerUrl;
        break;
      }
    } catch (_) {}
    await new Promise(r => setTimeout(r, 200));
  }
  if (!targetWsUrl) throw new Error('Chrome CDP target did not start');

  const ws = new WebSocket(targetWsUrl);
  let msgId = 1;
  const pending = new Map();
  const vtWaiters = [];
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
    } else if (msg.method === 'Emulation.virtualTimeBudgetExpired') {
      const w = vtWaiters.shift();
      if (w) w();
    }
  };

  const stepVt = (budgetMs) => new Promise(async (resolve) => {
    vtWaiters.push(resolve);
    await call('Emulation.setVirtualTimePolicy', {
      policy: 'pauseIfNetworkFetchesPending',
      budget: budgetMs
    });
  });

  try {
    await call('Page.enable');
    await call('Runtime.enable');
    await call('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false
    });
    await call('Page.navigate', { url: targetUrl });

    // Wait for both iframes + <store-mascot> Shadow DOM to hydrate cleanly
    for (let i = 0; i < 60; i++) {
      const check = await call('Runtime.evaluate', {
        expression: 'Boolean(window.__directorReady && window.__directorReady())',
        returnByValue: true
      });
      if (check && check.result && check.result.value === true) break;
      await new Promise(r => setTimeout(r, 150));
    }
    // Extra 500ms real paint settle
    await new Promise(r => setTimeout(r, 500));

    // Engage deterministic Virtual Time loop for butter-smooth 24 FPS playback
    await call('Emulation.setVirtualTimePolicy', { policy: 'pause' });

    for (let f = 0; f < TOTAL_FRAMES; f++) {
      const sec = f / FPS;
      await call('Runtime.evaluate', {
        expression: `window.__updateDirector(${sec.toFixed(4)})`
      });
      await stepVt(FRAME_MS);
      const shot = await call('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 94
      });
      const frameFile = path.join(framesDir, `frame_${String(f + 1).padStart(4, '0')}.jpg`);
      fs.writeFileSync(frameFile, Buffer.from(shot.data, 'base64'));
      if ((f + 1) % 72 === 0 || f === TOTAL_FRAMES - 1) {
        console.log(`  Captured ${f + 1}/${TOTAL_FRAMES} (${Math.round(((f + 1) / TOTAL_FRAMES) * 100)}%)`);
      }
    }
  } finally {
    try { ws.close(); } catch (_) {}
    await new Promise((res) => {
      chrome.once('exit', res);
      chrome.kill();
      setTimeout(res, 1000);
    });
  }

  const outMp4 = path.join(
    OUTPUT_DIR,
    isVertical ? 'pulse-mascot-website-ad-vertical.mp4' : 'pulse-mascot-website-ad.mp4'
  );

  const ff = spawnSync('ffmpeg', [
    '-y',
    '-framerate', String(FPS),
    '-i', path.join(framesDir, 'frame_%04d.jpg'),
    '-i', audioPath,
    '-c:v', 'libx264',
    '-preset', 'slow',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-shortest',
    '-movflags', '+faststart',
    outMp4
  ], { stdio: 'inherit' });

  if (ff.status !== 0) throw new Error(`FFmpeg failed for ${mode}`);
  console.log(`✅ Created: ${outMp4} (${(fs.statSync(outMp4).size / (1024 * 1024)).toFixed(2)} MB)`);
  return outMp4;
}

(async () => {
  const tStart = Date.now();
  const audioPath = path.join(TEMP_DIR, 'soundtrack.wav');
  console.log('🎹 Synthesizing 18.5s upbeat SaaS commercial soundtrack...');
  synthesizeSoundtrack(audioPath);

  const proxyPort = 3098;
  const proxySrv = await startDirectorServer(proxyPort);
  try {
    await renderVariant('landscape', proxyPort, audioPath);
    await renderVariant('vertical', proxyPort, audioPath);
  } finally {
    proxySrv.close();
  }
  console.log(`\n🎉 Both Live-Website Ads rendered in ${((Date.now() - tStart) / 1000).toFixed(1)}s!`);
})();
