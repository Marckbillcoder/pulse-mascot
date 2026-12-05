/**
 * PulseMascot Apple-Style Keynote Commercial + Neural Voice-Over Ad Renderer
 * Renders synced 1080p Landscape (16:9) & Vertical (9:16) MP4 Meta Group Ads:
 *   - Real live website sessions (/demo + <store-mascot> + /admin) via headless Chrome virtual time (24 FPS)
 *   - Apple-grade minimalist typography intro & outro cards + live synced captions for muted autoplay
 *   - Warm Apple ambient piano/cello/chime soundtrack mixed with studio-EQ voiceover + sidechain ducking
 *
 * Outputs:
 *   - public/pulse-mascot-meta-ad.mp4 (1920x1080, 16:9)
 *   - public/pulse-mascot-meta-ad-vertical.mp4 (1080x1920, 9:16 for Meta Reels & Feed)
 */
const { spawn, spawnSync } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT, 'public');
const TEMP_DIR = path.join(ROOT, 'temp_meta_ad_render');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const DEFAULT_TTS_DIR = process.env.VOICEOVER_DIR ||
  'C:\\Users\\Labhesh\\.gemini\\antigravity\\brain\\91aa2d27-80b6-40c4-ad75-12307792810d\\scratch\\tts\\beats_clean';

const FPS = 24;
const FRAME_MS = 1000 / FPS;

if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });
fs.rmSync(TEMP_DIR, { recursive: true, force: true });
fs.mkdirSync(TEMP_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// 1. Synthesize Apple-Grade Ambient Piano, Cello Sub & Celesta Soundtrack
// ---------------------------------------------------------------------------
function synthesizeAppleMusic(outWavPath, totalDurationSec, chimeTimes) {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * totalDurationSec);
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

  // Warm Apple Keynote harmonic progression: Cmaj9 -> Am9 -> Fmaj7 -> Gmaj9
  const chords = [
    { root: 130.81, notes: [261.63, 329.63, 392.00, 493.88, 587.33] },
    { root: 110.00, notes: [220.00, 261.63, 329.63, 392.00, 493.88] },
    { root: 87.31,  notes: [174.61, 220.00, 261.63, 329.63, 392.00] },
    { root: 98.00,  notes: [196.00, 246.94, 293.66, 392.00, 493.88] }
  ];

  const beatDur = 60 / 92; // Calm 92 BPM Apple commercial groove
  const eighthDur = beatDur / 2;
  const barDur = beatDur * 4;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barDur) % chords.length;
    const chord = chords[barIdx];
    const barT = t % barDur;

    // Warm resonant sub-bass cello bed
    const bassBeat = barT % (beatDur * 2);
    const bassEnv = Math.exp(-bassBeat * 1.45);
    const bass = (Math.sin(2 * Math.PI * chord.root * t) + 0.25 * Math.sin(4 * Math.PI * chord.root * t)) * 0.22 * bassEnv;

    // Gentle acoustic-like felt piano arpeggio
    const stepIdx = Math.floor(barT / eighthDur);
    const stepT = barT % eighthDur;
    const noteFreq = chord.notes[stepIdx % chord.notes.length];
    const pianoAttack = Math.min(1, stepT / 0.014);
    const pianoDecay = Math.exp(-stepT * 4.8);
    const pianoEnv = pianoAttack * pianoDecay;
    const piano = (
      Math.sin(2 * Math.PI * noteFreq * stepT) +
      0.32 * Math.sin(4 * Math.PI * noteFreq * stepT) +
      0.08 * Math.sin(6 * Math.PI * noteFreq * stepT)
    ) * 0.20 * pianoEnv;

    // Soft legato warm string pad
    let pad = 0;
    for (let k = 0; k < 3; k++) {
      pad += Math.sin(2 * Math.PI * chord.notes[k] * t) * 0.042;
    }

    // Subtle crystalline celesta shimmer at beat transitions & celebrations
    let chime = 0;
    for (const ct of chimeTimes) {
      if (t >= ct && t < ct + 2.2) {
        const dt = t - ct;
        const att = Math.min(1, dt / 0.01);
        chime += (
          Math.sin(2 * Math.PI * 1046.50 * dt) +
          0.35 * Math.sin(2 * Math.PI * 1567.98 * dt)
        ) * att * Math.exp(-dt * 2.8) * 0.19;
      }
    }

    let master = 1.0;
    if (t < 0.7) master = t / 0.7;
    else if (t > totalDurationSec - 2.0) master = Math.max(0, (totalDurationSec - t) / 2.0);

    const left = Math.max(-1, Math.min(1, (bass + piano * 0.92 + pad + chime * 0.85) * master));
    const right = Math.max(-1, Math.min(1, (bass + piano * 1.08 + pad + chime * 1.05) * master));

    const off = 44 + i * blockAlign;
    wavBuffer.writeInt16LE(Math.floor(left * 30000), off);
    wavBuffer.writeInt16LE(Math.floor(right * 30000), off + 2);
  }

  fs.writeFileSync(outWavPath, wavBuffer);
}

// ---------------------------------------------------------------------------
// 2. Mix Voiceover + Duck Music Track via FFmpeg Sidechain Compression
// ---------------------------------------------------------------------------
function mixMasterAudio(musicWavPath, voiceoverWavPath, outMixWavPath) {
  const filterGraph = [
    '[1:a]asplit=2[vo_sc][vo_mix]',
    '[0:a][vo_sc]sidechaincompress=threshold=0.015:ratio=4.5:attack=35:release=340:level_sc=1[music_ducked]',
    '[music_ducked]volume=0.46[music_bg]',
    '[music_bg][vo_mix]amix=inputs=2:duration=first:dropout_transition=2:normalize=0,alimiter=limit=0.95[aout]'
  ].join(';');

  const res = spawnSync('ffmpeg', [
    '-y',
    '-i', musicWavPath,
    '-i', voiceoverWavPath,
    '-filter_complex', filterGraph,
    '-map', '[aout]',
    '-ar', '44100',
    '-ac', '2',
    outMixWavPath
  ], { stdio: 'inherit' });

  if (res.status !== 0) {
    throw new Error('FFmpeg audio sidechain mix failed');
  }
}

// ---------------------------------------------------------------------------
// 3. Director HTML (Apple Keynote Intro + Real Live Website + Captions + Outro)
// ---------------------------------------------------------------------------
function buildDirectorHtml(mode, timeline) {
  const isVertical = mode === 'vertical';
  const b0 = timeline.beats[0]; // hook
  const b1 = timeline.beats[1]; // quest
  const b2 = timeline.beats[2]; // personas
  const b3 = timeline.beats[3]; // exit
  const b4 = timeline.beats[4]; // admin
  const b5 = timeline.beats[5]; // cta

  const serializedBeats = JSON.stringify(
    timeline.beats.map(b => ({
      id: b.id,
      caption: b.caption,
      startSec: b.startSec,
      endSec: b.endSec
    }))
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>PulseMascot Apple Keynote Meta Ad Director</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background-color: #05070d;
    background-image:
      radial-gradient(circle at 14% 12%, rgba(99, 102, 241, 0.22), transparent 38%),
      radial-gradient(circle at 86% 24%, rgba(16, 185, 129, 0.15), transparent 36%),
      radial-gradient(circle at 50% 88%, rgba(139, 92, 246, 0.16), transparent 44%);
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
    color: #f8fafc;
  }

  .stage {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: ${isVertical ? 'flex-start' : 'center'};
    padding: ${isVertical ? '44px 36px 28px' : '18px 44px 20px'};
    gap: ${isVertical ? '20px' : '12px'};
    position: relative;
  }

  .callout-bar {
    width: 100%;
    max-width: ${isVertical ? '1008px' : '1740px'};
    display: flex;
    flex-direction: ${isVertical ? 'column' : 'row'};
    align-items: center;
    justify-content: space-between;
    text-align: ${isVertical ? 'center' : 'left'};
    gap: ${isVertical ? '12px' : '24px'};
    padding: ${isVertical ? '16px 24px' : '11px 24px'};
    background: rgba(15, 23, 42, 0.76);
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
    gap: 5px;
  }

  .adv-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: ${isVertical ? '14px' : '12px'};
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
    font-size: ${isVertical ? '38px' : '30px'};
    font-weight: 800;
    letter-spacing: -0.025em;
    line-height: 1.12;
    color: #ffffff;
  }

  .callout-sub {
    font-size: ${isVertical ? '19px' : '15px'};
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
    font-size: ${isVertical ? '14px' : '12px'};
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

  .browser-shell {
    width: ${isVertical ? '1008px' : '1740px'};
    height: ${isVertical ? '1230px' : '818px'};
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
    height: 42px;
    background: rgba(15, 23, 42, 0.96);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 18px;
    flex-shrink: 0;
  }
  .traffic-lights { display: flex; gap: 8px; }
  .tl { width: 12px; height: 12px; border-radius: 50%; }
  .tl-r { background: #ff5f57; }
  .tl-y { background: #febc2e; }
  .tl-g { background: #28c840; }

  .address-bar {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 999px;
    padding: 5px 22px;
    font-size: 13px;
    font-weight: 600;
    color: #cbd5e1;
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
    transition: transform 0.7s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .frame-layer {
    position: absolute;
    inset: 0;
    opacity: 0;
    transition: opacity 0.5s ease;
  }
  .frame-layer.visible { opacity: 1; }

  iframe.site-frame {
    border: none;
    transform-origin: top left;
    background: #090d16;
    ${isVertical
      ? 'width: 560px; height: 660px; transform: scale(1.8);'
      : 'width: 1328px; height: 592px; transform: scale(1.31);'}
  }
  ${isVertical ? `
  iframe#admin-frame {
    width: 760px;
    height: 896px;
    transform: scale(1.326);
    background: #f6f6f7;
  }` : `
  iframe#admin-frame {
    background: #f6f6f7;
  }`}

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
  .persona-toast.show { opacity: 1; transform: translateY(0); }
  .persona-toast-emoji { font-size: 28px; }
  .persona-toast-label { font-size: 13px; color: #94a3b8; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
  .persona-toast-name { font-size: 18px; color: #fff; font-weight: 800; }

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
  .click-ring.pop { animation: ripplePop 0.45s ease-out forwards; }
  @keyframes ripplePop {
    0% { transform: translate(-50%, -50%) scale(0.25); opacity: 1; }
    100% { transform: translate(-50%, -50%) scale(1.45); opacity: 0; }
  }

  /* Minimalist Apple Keynote Opening Overlay */
  .apple-intro {
    position: absolute;
    inset: 0;
    background-color: #05070d;
    background-image: radial-gradient(circle at 50% 45%, rgba(79, 70, 229, 0.24), transparent 68%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 56px;
    z-index: 90;
    opacity: 1;
    transition: opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .apple-intro.hidden { opacity: 0; pointer-events: none; }
  .apple-intro-kicker {
    font-size: ${isVertical ? '22px' : '18px'};
    font-weight: 700;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: #94a3b8;
    margin-bottom: 22px;
  }
  .apple-intro-h1 {
    font-size: ${isVertical ? '66px' : '74px'};
    font-weight: 700;
    letter-spacing: -0.035em;
    line-height: 1.08;
    max-width: ${isVertical ? '880px' : '1260px'};
    background: linear-gradient(180deg, #ffffff 30%, #94a3b8 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  .apple-intro-meet {
    margin-top: 26px;
    font-size: ${isVertical ? '42px' : '44px'};
    font-weight: 700;
    letter-spacing: -0.02em;
    color: #a5b4fc;
    opacity: 0;
    transform: translateY(10px);
    transition: all 0.55s ease;
  }
  .apple-intro-meet.visible { opacity: 1; transform: translateY(0); }

  /* Finale Apple Keynote Outro Card */
  .outro-overlay {
    position: absolute;
    inset: 0;
    background-color: #05070d;
    background-image:
      radial-gradient(circle at 25% 22%, rgba(99, 102, 241, 0.25), transparent 45%),
      radial-gradient(circle at 78% 76%, rgba(16, 185, 129, 0.20), transparent 45%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 48px;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.6s ease;
    z-index: 70;
  }
  .outro-overlay.visible { opacity: 1; }

  .outro-brand {
    display: inline-flex;
    align-items: center;
    gap: 14px;
    font-size: ${isVertical ? '30px' : '25px'};
    font-weight: 700;
    margin-bottom: 22px;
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
    font-size: ${isVertical ? '64px' : '68px'};
    font-weight: 700;
    letter-spacing: -0.035em;
    line-height: 1.08;
    max-width: 1040px;
    background: linear-gradient(135deg, #ffffff 35%, #a5b4fc 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    margin-bottom: 18px;
  }
  .outro-sub {
    font-size: ${isVertical ? '25px' : '22px'};
    color: #94a3b8;
    max-width: 860px;
    margin-bottom: 32px;
  }
  .outro-features {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    justify-content: center;
    margin-bottom: 34px;
  }
  .outro-pill {
    padding: 12px 22px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.15);
    font-size: ${isVertical ? '20px' : '17px'};
    font-weight: 700;
    color: #f8fafc;
  }
  .outro-cta {
    padding: 18px 38px;
    border-radius: 999px;
    background: linear-gradient(135deg, #4f46e5, #10b981);
    color: #ffffff;
    font-size: ${isVertical ? '24px' : '21px'};
    font-weight: 800;
    box-shadow: 0 18px 42px rgba(79, 70, 229, 0.45);
  }

  /* Apple-style Live Voiceover Caption Bar (for Muted Meta Groups Feed) */
  .vo-caption-wrap {
    width: 100%;
    max-width: ${isVertical ? '1008px' : '1400px'};
    display: flex;
    justify-content: center;
    z-index: 95;
    flex-shrink: 0;
  }
  .vo-caption-pill {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    padding: ${isVertical ? '14px 26px' : '11px 28px'};
    border-radius: 16px;
    background: rgba(10, 15, 28, 0.92);
    border: 1px solid rgba(255, 255, 255, 0.16);
    backdrop-filter: blur(16px);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
    font-size: ${isVertical ? '25px' : '22px'};
    font-weight: 600;
    letter-spacing: -0.01em;
    color: #ffffff;
    text-align: center;
    min-height: ${isVertical ? '64px' : '52px'};
    opacity: 0;
    transform: translateY(4px);
    transition: opacity 0.22s ease, transform 0.22s ease;
  }
  .vo-caption-pill.visible { opacity: 1; transform: translateY(0); }
  .vo-wave {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 18px;
    flex-shrink: 0;
  }
  .vo-bar {
    width: 3px;
    border-radius: 3px;
    background: #34d399;
    height: 8px;
  }

  .bottom-benefits {
    display: ${isVertical ? 'flex' : 'none'};
    width: 100%;
    max-width: 1008px;
    justify-content: center;
    flex-wrap: wrap;
    gap: 10px;
  }
  .benefit-chip {
    background: rgba(30, 41, 59, 0.72);
    border: 1px solid rgba(99, 102, 241, 0.35);
    border-radius: 999px;
    padding: 9px 18px;
    font-size: 16px;
    font-weight: 700;
    color: #e2e8f0;
  }
  .benefit-chip strong { color: #34d399; }
</style>
</head>
<body>
  <div class="apple-intro" id="apple-intro">
    <div class="apple-intro-kicker">SHOPIFY STOREFRONT EXPERIENCE</div>
    <div class="apple-intro-h1">Most stores still rely on banners shoppers ignore.</div>
    <div class="apple-intro-meet" id="apple-intro-meet">Meet PulseMascot.</div>
  </div>

  <div class="stage">
    <div class="callout-bar">
      <div class="callout-left">
        <div class="adv-pill"><span class="adv-dot"></span><span id="adv-badge">PULSEMASCOT • SHOPIFY APP</span></div>
        <div class="callout-title" id="adv-title">Turn Every Cart Into an Interactive Experience</div>
        <div class="callout-sub" id="adv-sub">PulseMascot guides shoppers toward higher order value automatically.</div>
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
          <div class="outro-h1">Give Your Store a Soul.</div>
          <div class="outro-sub">Gamified 3-tier cart milestones, 1-click exit recovery &amp; built-in A/B revenue proof for Shopify.</div>
          <div class="outro-features">
            <div class="outro-pill">✓ $0/mo Forever Free Tier</div>
            <div class="outro-pill">✓ Growth from $19/mo</div>
            <div class="outro-pill">✓ 15-Day Free Trial</div>
            <div class="outro-pill">✓ 1-Click App Embed</div>
          </div>
          <div class="outro-cta">Try Live Demo → pulse-mascot.onrender.com/demo</div>
        </div>
      </div>
    </div>

    <div class="vo-caption-wrap">
      <div class="vo-caption-pill" id="vo-caption-pill">
        <span class="vo-wave" aria-hidden="true">
          <span class="vo-bar" id="vb1"></span>
          <span class="vo-bar" id="vb2"></span>
          <span class="vo-bar" id="vb3"></span>
        </span>
        <span id="vo-caption-text"></span>
      </div>
    </div>

    <div class="bottom-benefits">
      <div class="benefit-chip"><strong>✓</strong> Theme App Embed (0 Code)</div>
      <div class="benefit-chip"><strong>✓</strong> Free Tier + 15-Day Trial</div>
      <div class="benefit-chip"><strong>✓</strong> 0 Customer PII Scopes</div>
    </div>
  </div>

<script>
  const scaleFactor = ${isVertical ? 1.8 : 1.31};
  const isVertical = ${isVertical};
  const VO_BEATS = ${serializedBeats};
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

  let cursorStart = { x: 320, y: 260 };
  let cursorTarget = { x: 320, y: 260 };
  let cursorT0 = 0;
  let cursorDur = 0.6;

  function aimCursor(sec, x, y, dur = 0.6) {
    cursorStart = { ...cursorTarget };
    cursorTarget = { x, y };
    cursorT0 = sec;
    cursorDur = dur;
  }

  function updateCaptions(sec) {
    const active = VO_BEATS.find(b => sec >= b.startSec && sec <= b.endSec + 0.3);
    const pill = document.getElementById('vo-caption-pill');
    const textEl = document.getElementById('vo-caption-text');
    if (active) {
      textEl.textContent = active.caption;
      pill.classList.add('visible');
      const h1 = 6 + Math.round(Math.abs(Math.sin(sec * 9)) * 10);
      const h2 = 6 + Math.round(Math.abs(Math.cos(sec * 11)) * 12);
      const h3 = 6 + Math.round(Math.abs(Math.sin(sec * 7 + 1)) * 9);
      document.getElementById('vb1').style.height = h1 + 'px';
      document.getElementById('vb2').style.height = h2 + 'px';
      document.getElementById('vb3').style.height = h3 + 'px';
    } else {
      pill.classList.remove('visible');
    }
  }

  // Exact timeline synced to Kokoro voiceover beats
  const T_INTRO_MEET = ${Math.max(1.8, b0.endSec - 1.7).toFixed(3)};
  const T_DEMO_REVEAL = ${(b0.endSec - 0.5).toFixed(3)};
  const T_QUEST_START = ${b1.startSec.toFixed(3)};
  const T_CLICK_MATCHA = ${(b1.startSec + 2.1).toFixed(3)};
  const T_CLICK_TIER2 = ${(b1.startSec + 4.8).toFixed(3)};
  const T_PERSONA_START = ${b2.startSec.toFixed(3)};
  const T_EXIT_START = ${b3.startSec.toFixed(3)};
  const T_ADMIN_START = ${b4.startSec.toFixed(3)};
  const T_OUTRO_START = ${b5.startSec.toFixed(3)};

  window.__updateDirector = function(sec) {
    const demoDoc = document.getElementById('demo-frame').contentDocument;
    const adminDoc = document.getElementById('admin-frame').contentDocument;
    const demoWin = document.getElementById('demo-frame').contentWindow;
    const camera = document.getElementById('camera-rig');

    updateCaptions(sec);

    once('init_scroll', () => {
      if (demoWin) demoWin.scrollTo(0, 0);
      moveCursor(320, 260, false);
    });

    if (sec >= T_INTRO_MEET) {
      once('intro_meet', () => {
        document.getElementById('apple-intro-meet').classList.add('visible');
      });
    }

    if (sec >= T_DEMO_REVEAL) {
      once('reveal_site', () => {
        document.getElementById('apple-intro').classList.add('hidden');
        moveCursor(340, 280, true);
      });
    }

    // Beat 2: Gamified 3-Tier Quest
    if (sec >= T_QUEST_START) {
      once('s1_scroll_header', () => {
        if (demoWin) demoWin.scrollTo(0, isVertical ? 545 : 320);
        setHeader(1, 'ADVANTAGE 1 • GAMIFIED AOV', 'Turn Every Cart Into a 3-Tier Reward Quest', 'Shoppers watch progress climb toward Free Shipping, Mystery Gifts & VIP Perks.');
        const pos = getIframeElCenter('demo-frame', '.product-add-btn[data-price="35"]');
        aimCursor(sec, pos.x, pos.y, 0.85);
      });
    }

    if (sec >= T_CLICK_MATCHA) {
      once('s1_click_matcha', () => {
        const pos = getIframeElCenter('demo-frame', '.product-add-btn[data-price="35"]');
        triggerRipple(pos.x, pos.y);
        if (pos.el) pos.el.click();
        const pos2 = getIframeElCenter('demo-frame', '#quick-add-tier2');
        aimCursor(sec + 0.4, pos2.x, pos2.y, 0.9);
      });
    }

    if (sec >= T_CLICK_TIER2) {
      once('s1_click_tier2', () => {
        const pos = getIframeElCenter('demo-frame', '#quick-add-tier2');
        triggerRipple(pos.x, pos.y);
        if (pos.el) pos.el.click();
        camera.style.transformOrigin = isVertical ? '82% 85%' : '88% 85%';
        camera.style.transform = isVertical ? 'scale(1.06)' : 'scale(1.13)';
      });
    }

    // Beat 3: 5 Brand Personas & 1-Click App Embed
    if (sec >= T_PERSONA_START) {
      once('s2_header', () => {
        camera.style.transform = 'scale(1)';
        setHeader(2, 'ADVANTAGE 2 • 5 BRAND PERSONAS', 'Adapt Mascot Vibes in 1 Click — Zero Code', 'Installs as a Shopify App Embed with zero leftover theme edits or invasive scopes.');
        const sel = getIframeElCenter('demo-frame', '#select-persona');
        aimCursor(sec, sel.x, sel.y, 0.55);
      });
    }
    if (sec >= T_PERSONA_START + 0.7) {
      once('s2_pet', () => {
        const sel = demoDoc.querySelector('#select-persona');
        if (sel) { sel.value = 'pet'; sel.dispatchEvent(new Event('change')); }
        showPersonaToast('🐱', 'Kitten Persona', true);
      });
    }
    if (sec >= T_PERSONA_START + 1.9) {
      once('s2_boba', () => {
        const sel = demoDoc.querySelector('#select-persona');
        if (sel) { sel.value = 'boba'; sel.dispatchEvent(new Event('change')); }
        showPersonaToast('🧋', 'Boba Persona', true);
      });
    }
    if (sec >= T_PERSONA_START + 3.1) {
      once('s2_ghost', () => {
        const sel = demoDoc.querySelector('#select-persona');
        if (sel) { sel.value = 'ghost'; sel.dispatchEvent(new Event('change')); }
        showPersonaToast('👻', 'Ghost Persona', true);
      });
    }
    if (sec >= T_PERSONA_START + 4.3) {
      once('s2_dragon_vip', () => {
        const sel = demoDoc.querySelector('#select-persona');
        if (sel) { sel.value = 'dragon'; sel.dispatchEvent(new Event('change')); }
        showPersonaToast('🐉', 'Dragon Persona • VIP Unlocked!', true);
        const btn3 = demoDoc.querySelector('#quick-add-tier3');
        if (btn3) btn3.click();
      });
    }

    // Beat 4: Empathetic Exit-Intent Cart Saver
    if (sec >= T_EXIT_START) {
      once('s3_exit_start', () => {
        showPersonaToast('', '', false);
        setHeader(3, 'ADVANTAGE 3 • EXIT-INTENT SAVER', 'Rescue Abandoning Shoppers With Empathy', 'Detects exit intent & applies code SAVE10 in 1 click straight into checkout.');
        aimCursor(sec, isVertical ? 500 : 880, 12, 0.55);
      });
    }
    if (sec >= T_EXIT_START + 0.8) {
      once('s3_trigger_exit', () => {
        const btnExit = demoDoc.querySelector('#sim-exit-intent');
        if (btnExit) btnExit.click();
        camera.style.transformOrigin = isVertical ? '84% 88%' : '90% 88%';
        camera.style.transform = isVertical ? 'scale(1.06)' : 'scale(1.16)';
      });
    }
    if (sec >= T_EXIT_START + 2.8) {
      once('s3_checkout_preview', () => {
        camera.style.transform = 'scale(1)';
        const chkBtn = demoDoc.querySelector('#quick-checkout-btn');
        const pos = getIframeElCenter('demo-frame', '#quick-checkout-btn');
        aimCursor(sec, pos.x, pos.y, 0.35);
        triggerRipple(pos.x, pos.y);
        if (chkBtn) chkBtn.click();
      });
    }

    // Beat 5: Built-In Shopify Admin A/B Proof
    if (sec >= T_ADMIN_START) {
      once('s4_admin', () => {
        camera.style.transform = 'scale(1)';
        document.getElementById('url-bar').textContent = '🔒 admin.shopify.com/store/your-brand/apps/pulsemascot';
        setHeader(4, 'ADVANTAGE 4 • BUILT-IN A/B PROOF', 'Prove Exact Revenue Inside Shopify Admin', 'Live Mascot vs. Control cohort lift, Z-score confidence & AI threshold suggestions.');
        const tabBtn = adminDoc.querySelector('[data-tab="analytics"]');
        if (tabBtn) tabBtn.click();
        document.getElementById('layer-demo').classList.remove('visible');
        document.getElementById('layer-admin').classList.add('visible');
        moveCursor(300, 200, false);
        const adminWin = document.getElementById('admin-frame').contentWindow;
        if (adminWin) adminWin.scrollTo(0, isVertical ? 145 : 72);
      });
    }

    // Beat 6: Apple Minimalist CTA Finale
    if (sec >= T_OUTRO_START) {
      once('s5_outro', () => {
        document.getElementById('adv-badge').textContent = 'PULSEMASCOT • SHOPIFY APP STORE';
        document.getElementById('adv-title').textContent = 'Start Free Forever or Try Paid Tiers Risk-Free';
        document.getElementById('adv-sub').textContent = 'Free ($0/mo) • Growth ($19/mo) • Pro Plus ($49/mo) • Enterprise ($99/mo) — 15-day free trial.';
        [1, 2, 3, 4].forEach(i => document.getElementById('step-' + i).classList.add('active'));
        document.getElementById('outro-overlay').classList.add('visible');
      });
    }

    const cProg = Math.min(1, Math.max(0, (sec - cursorT0) / cursorDur));
    const ease = cProg < 0.5 ? 2 * cProg * cProg : 1 - Math.pow(-2 * cProg + 2, 2) / 2;
    const cx = cursorStart.x + (cursorTarget.x - cursorStart.x) * ease;
    const cy = cursorStart.y + (cursorTarget.y - cursorStart.y) * ease;
    if (sec >= T_DEMO_REVEAL && sec < T_ADMIN_START) {
      moveCursor(cx, cy, true);
    }
  };
</script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// 4. Same-Origin Proxy Server (:3098) -> Forwards /demo, /admin, /api to :3097
// ---------------------------------------------------------------------------
function startDirectorServer(port, upstreamPort, timeline) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const parsed = new URL(req.url, `http://127.0.0.1:${port}`);
      if (parsed.pathname === '/ad-director.html') {
        const mode = parsed.searchParams.get('mode') === 'vertical' ? 'vertical' : 'landscape';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
        res.end(buildDirectorHtml(mode, timeline));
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
        res.end(`Upstream :${upstreamPort} unavailable`);
      });
      req.pipe(proxyReq);
    });
    srv.listen(port, '127.0.0.1', () => resolve(srv));
  });
}

// ---------------------------------------------------------------------------
// 5. CDP Frame Capture & FFmpeg MP4 Compilation
// ---------------------------------------------------------------------------
async function renderVariant(mode, port, audioPath, totalDurationSec) {
  const isVertical = mode === 'vertical';
  const width = isVertical ? 1080 : 1920;
  const height = isVertical ? 1920 : 1080;
  const totalFrames = Math.round(totalDurationSec * FPS);
  const cdpPort = isVertical ? 9344 : 9343;
  const framesDir = path.join(TEMP_DIR, `frames_${mode}`);
  const profileDir = path.join(TEMP_DIR, `profile_${mode}`);
  fs.mkdirSync(framesDir, { recursive: true });
  fs.mkdirSync(profileDir, { recursive: true });

  console.log(`\n🎬 Rendering ${mode.toUpperCase()} (${width}x${height}, ${totalFrames} frames @ ${FPS}fps, ${totalDurationSec}s)...`);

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

  let targetWsUrl = null;
  for (let i = 0; i < 40; i++) {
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

    for (let i = 0; i < 60; i++) {
      const check = await call('Runtime.evaluate', {
        expression: 'Boolean(window.__directorReady && window.__directorReady())',
        returnByValue: true
      });
      if (check && check.result && check.result.value === true) break;
      await new Promise(r => setTimeout(r, 150));
    }
    await new Promise(r => setTimeout(r, 500));

    await call('Emulation.setVirtualTimePolicy', { policy: 'pause' });

    for (let f = 0; f < totalFrames; f++) {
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
      if ((f + 1) % 120 === 0 || f === totalFrames - 1) {
        console.log(`  Captured ${f + 1}/${totalFrames} (${Math.round(((f + 1) / totalFrames) * 100)}%)`);
      }
    }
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

  const outMp4 = path.join(
    OUTPUT_DIR,
    isVertical ? 'pulse-mascot-meta-ad-vertical.mp4' : 'pulse-mascot-meta-ad.mp4'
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
  const timelinePath = path.join(DEFAULT_TTS_DIR, 'timeline.json');
  const voiceoverMasterPath = path.join(DEFAULT_TTS_DIR, 'voiceover_master.wav');
  if (!fs.existsSync(timelinePath) || !fs.existsSync(voiceoverMasterPath)) {
    throw new Error(`Missing voiceover artifacts in ${DEFAULT_TTS_DIR}`);
  }
  const timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf8'));

  const musicPath = path.join(TEMP_DIR, 'apple_music.wav');
  const masterMixPath = path.join(TEMP_DIR, 'master_apple_mix.wav');

  const chimeTimes = [
    timeline.beats[0].endSec - 0.5,
    timeline.beats[1].startSec + 2.1,
    timeline.beats[1].startSec + 4.8,
    timeline.beats[2].startSec + 4.3,
    timeline.beats[4].startSec,
    timeline.beats[5].startSec
  ];

  console.log(`🎹 Synthesizing ${timeline.totalDurationSec}s Apple ambient piano soundtrack...`);
  synthesizeAppleMusic(musicPath, timeline.totalDurationSec, chimeTimes);

  console.log(`🎙️ Mastering Apple voiceover (${timeline.voice}) + sidechain music ducking...`);
  mixMasterAudio(musicPath, voiceoverMasterPath, masterMixPath);

  // Preserve data/analytics.json & showcase clean baseline revenue during video capture
  const analyticsPath = path.join(ROOT, 'data', 'analytics.json');
  const origAnalytics = fs.existsSync(analyticsPath) ? fs.readFileSync(analyticsPath, 'utf8') : null;
  if (origAnalytics) {
    try {
      const parsedAnalytics = JSON.parse(origAnalytics);
      parsedAnalytics.attributedRevenue = 15480.00;
      fs.writeFileSync(analyticsPath, JSON.stringify(parsedAnalytics, null, 2), 'utf8');
    } catch (_) {}
  }

  // Spin up ephemeral local server on :3097 so render script is 100% self-contained
  const upstreamPort = 3097;
  const serverProc = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    env: { ...process.env, PORT: String(upstreamPort) },
    stdio: 'ignore'
  });

  try {
    let ready = false;
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${upstreamPort}/privacy-policy`);
        if (res.ok) { ready = true; break; }
      } catch (_) {}
      await new Promise(r => setTimeout(r, 250));
    }
    if (!ready) throw new Error('Ephemeral app server failed to start');

    const proxyPort = 3098;
    const proxySrv = await startDirectorServer(proxyPort, upstreamPort, timeline);
    try {
      await renderVariant('landscape', proxyPort, masterMixPath, timeline.totalDurationSec);
      await renderVariant('vertical', proxyPort, masterMixPath, timeline.totalDurationSec);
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

  console.log(`\n🎉 Apple-Style Meta Ads with Voice-Over rendered in ${((Date.now() - tStart) / 1000).toFixed(1)}s!`);
})();
