
(function () {
  'use strict';
  const STATES = { IDLE: 'IDLE', CELEBRATE: 'CELEBRATE', SAD: 'SAD', NUDGE: 'NUDGE' };
  const PERSONAS = { ORB: 'orb', PET: 'pet', BOBA: 'boba', GHOST: 'ghost', DRAGON: 'dragon' };
  const FETCH_KEY = '__storeMascotFetchInterceptor__';
  const STORAGE_ANALYTICS_KEY = '__storeMascotAnalytics__';
  const SESSION_EXIT_KEY = '__storeMascotExitTriggered__';
  function ensureFetchInterceptor() {
    if (window[FETCH_KEY]) return window[FETCH_KEY];
    const subscribers = new Set();
    const wrapFetch = (baseFetch) => {
      if (typeof baseFetch !== 'function' || baseFetch.__isMascotWrapper) return baseFetch;
      const wrapped = async function (...args) {
        const res = await baseFetch.apply(this, args);
        try {
          const input = args[0];
          const url = typeof input === 'string' ? input : (input && input.url) || '';
          if (url && /\/cart\/(add|change|update|clear)(\.js)?(\?|$)|\/cart\.js(\?|$)/i.test(url)) {
            res.clone().json().then((data) => {
              subscribers.forEach((fn) => {
                try { fn(url, data, args[1]); } catch (_) {}
              });
            }).catch(() => {});
          }
        } catch (_) {}
        return res;
      };
      Object.assign(wrapped, baseFetch);
      wrapped.__isMascotWrapper = true;
      return wrapped;
    };
    let currentFetch = wrapFetch(window.fetch);
    try {
      Object.defineProperty(window, 'fetch', {
        configurable: true,
        enumerable: true,
        get: () => currentFetch,
        set: (fn) => { currentFetch = wrapFetch(fn); },
      });
    } catch (_) {
      window.fetch = currentFetch;
    }
    return (window[FETCH_KEY] = {
      subscribe(fn) {
        subscribers.add(fn);
        return () => subscribers.delete(fn);
      },
    });
  }
  class MascotSynth {
    constructor() {
      this._ctx = null;
    }
    _init() {
      if (!this._ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this._ctx = new AC();
      }
      if (this._ctx && this._ctx.state === 'suspended') {
        this._ctx.resume().catch(() => {});
      }
      return this._ctx;
    }
    play(type) {
      try {
        const ctx = this._init();
        if (!ctx) return;
        const now = ctx.currentTime;
        const t = (w, f1, f2, g, d, off = 0) => {
          const o = ctx.createOscillator(), gn = ctx.createGain(), st = now + off;
          o.type = w; o.frequency.setValueAtTime(f1, st);
          if (f2) o.frequency.exponentialRampToValueAtTime(f2, st + d);
          gn.gain.setValueAtTime(g, st);
          gn.gain.exponentialRampToValueAtTime(0.0001, st + d);
          o.connect(gn); gn.connect(ctx.destination);
          o.start(st); o.stop(st + d + 0.05);
        };
        if (type === 'celebrate') {
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => t('triangle', f, 0, 0.18, 0.38, i * 0.075));
        } else if (type === 'sad') {
          t('sine', 392.0, 261.63, 0.12, 0.38);
        } else if (type === 'pop') {
          t('sine', 440, 880, 0.08, 0.06);
        }
      } catch (_) {}
    }
  }
  class MascotAnalytics {
    static get() {
      try {
        const raw = localStorage.getItem(STORAGE_ANALYTICS_KEY);
        return raw ? JSON.parse(raw) : this.initial();
      } catch (_) {
        return this.initial();
      }
    }
    static initial() {
      return {
        impressions: 0,
        interactions: 0,
        milestonesReached: 0,
        exitOffersShown: 0,
        exitOffersConverted: 0,
        attributedRevenue: 0,
        installedAt: Date.now(),
      };
    }
    static record(key, amount = 1) {
      try {
        const data = this.get();
        if (typeof data[key] === 'number') {
          data[key] += amount;
          localStorage.setItem(STORAGE_ANALYTICS_KEY, JSON.stringify(data));
        }
      } catch (_) {}
    }
    static reset() {
      try {
        localStorage.removeItem(STORAGE_ANALYTICS_KEY);
      } catch (_) {}
    }
  }
  const STYLES = `:host{--surface:rgba(15,23,42,0.94);--border:rgba(255,255,255,0.14);--text:#f8fafc;--sub:#94a3b8;--accent:#6366f1;--accent-glow:rgba(99,102,241,0.35);--mascot-offset-x:24px;--mascot-offset-y:24px;position:fixed;right:var(--mascot-offset-x);bottom:var(--mascot-offset-y);left:auto;z-index:2147483000;display:block;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif;line-height:1.4;color:var(--text);user-select:none;-webkit-font-smoothing:antialiased;pointer-events:none;transition:right .22s ease,left .22s ease,bottom .22s ease}:host([position="bottom-left"]){left:var(--mascot-offset-x);right:auto}*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}.mascot-shell{position:relative;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none}:host([position="bottom-left"]) .mascot-shell{align-items:flex-start}.confetti-canvas{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:-1}.speech-bubble{position:relative;max-width:290px;min-width:220px;background:var(--surface);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid var(--border);border-radius:18px 18px 6px 18px;padding:13px 15px;box-shadow:0 20px 42px -10px rgba(0,0,0,0.5),0 0 0 1px rgba(255,255,255,0.06) inset;color:var(--text);transform-origin:bottom right;opacity:0;transform:translateY(10px) scale(0.92);transition:opacity .26s cubic-bezier(.16,1,.3,1),transform .32s cubic-bezier(.34,1.56,.64,1),border-color .25s ease;pointer-events:none;margin-bottom:4px}:host([position="bottom-left"]) .speech-bubble{border-radius:18px 18px 18px 6px;transform-origin:bottom left}.speech-bubble.visible{opacity:1;transform:translateY(0) scale(1);pointer-events:auto}.speech-bubble[data-tone="celebrate"]{border-color:rgba(16,185,129,0.6);box-shadow:0 20px 42px -10px rgba(16,185,129,0.32),0 0 0 1px rgba(16,185,129,0.2) inset}.speech-bubble[data-tone="nudge"],.speech-bubble[data-tone="exit"]{border-color:rgba(245,158,11,0.6);animation:bubblePulse 2.4s ease-in-out infinite}.speech-bubble[data-tone="sad"]{border-color:rgba(96,165,250,0.55)}.bubble-header{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}.bubble-badge{display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#a5b4fc;margin-bottom:4px}.speech-bubble[data-tone="celebrate"] .bubble-badge{color:#34d399}.speech-bubble[data-tone="nudge"] .bubble-badge,.speech-bubble[data-tone="exit"] .bubble-badge{color:#fbbf24}.speech-bubble[data-tone="sad"] .bubble-badge{color:#93c5fd}.bubble-close{appearance:none;border:none;background:rgba(255,255,255,0.08);color:var(--sub);width:18px;height:18px;border-radius:50%;font-size:11px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background .15s,color .15s;flex-shrink:0}.bubble-close:hover{background:rgba(255,255,255,0.22);color:#fff}.bubble-message{font-size:13.5px;font-weight:600;color:var(--text);letter-spacing:-.01em;word-break:break-word}.shipping-meter{margin-top:10px;position:relative}.shipping-meter.hidden{display:none}.meter-track{height:6px;width:100%;background:rgba(255,255,255,0.12);border-radius:999px;overflow:hidden;position:relative}.shipping-meter-fill{height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#6366f1,#ec4899,#10b981);background-size:200% 100%;transition:width .5s cubic-bezier(.22,1,.36,1);animation:shimmerBar 3s linear infinite}.meter-tiers-label{display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;line-height:1.3;margin-top:5px;font-size:9.5px;font-weight:600;color:#94a3b8;letter-spacing:.02em}.tier-tag.reached{color:#34d399;font-weight:700}.exit-cta-container{margin-top:10px;display:none}.exit-cta-container.visible{display:block}.exit-cta-btn{display:block;width:100%;padding:8px 12px;background:linear-gradient(135deg,#10b981,#059669);border:none;border-radius:8px;color:#ffffff;font-size:12.5px;font-weight:700;text-align:center;cursor:pointer;text-decoration:none;box-shadow:0 4px 14px rgba(16,185,129,0.36);transition:transform .18s,box-shadow .18s,filter .18s}.exit-cta-btn:hover{transform:translateY(-1px);filter:brightness(1.1);box-shadow:0 6px 18px rgba(16,185,129,0.5)}.mascot-stage{position:relative;width:96px;height:96px;display:flex;align-items:center;justify-content:center;cursor:pointer;pointer-events:auto;outline:none;-webkit-tap-highlight-color:transparent}.mascot-stage:focus-visible .mascot-svg,:host([data-editor-selected="true"]) .mascot-svg{filter:drop-shadow(0 0 0 3px #818cf8) drop-shadow(0 12px 22px rgba(79,70,229,0.5))}.mascot-svg{width:96px;height:96px;overflow:visible;filter:drop-shadow(0 12px 22px rgba(79,70,229,0.36));transition:filter .35s,transform .3s cubic-bezier(.34,1.56,.64,1)}.mascot-stage:hover .mascot-svg{transform:scale(1.06)}.mascot-stage:active .mascot-svg{transform:scale(0.94)}.character-root{transform-origin:50px 52px}:host([data-state="IDLE"]) .character-root{animation:floatIdle 3.8s ease-in-out infinite}:host([data-state="CELEBRATE"]) .character-root{animation:celebrateBounce .65s cubic-bezier(.34,1.56,.64,1) infinite}:host([data-state="SAD"]) .character-root{animation:sadShudder 2.2s ease-in-out infinite}:host([data-state="SAD"]) .mascot-svg{filter:drop-shadow(0 10px 18px rgba(59,130,246,0.32))}:host([data-state="NUDGE"]) .character-root{animation:nudgeLean 1.5s ease-in-out infinite}.persona-orb,.persona-pet,.persona-boba,.persona-ghost,.persona-dragon{display:none}:host(:not([persona])) .persona-orb,:host([persona="orb"]) .persona-orb{display:inline}:host([persona="pet"]) .persona-pet{display:inline}:host([persona="boba"]) .persona-boba{display:inline}:host([persona="ghost"]) .persona-ghost{display:inline}:host([persona="dragon"]) .persona-dragon{display:inline}.eyes-idle,.eyes-celebrate,.eyes-sad,.eyes-nudge{opacity:0;transition:opacity .16s;pointer-events:none}:host([data-state="IDLE"]) .eyes-idle,:host([data-state="CELEBRATE"]) .eyes-celebrate,:host([data-state="SAD"]) .eyes-sad,:host([data-state="NUDGE"]) .eyes-nudge{opacity:1}.eyelid-blink{transform-origin:50px 48px;animation:naturalBlink 5.2s infinite}.tear-left{animation:tearDrop 1.4s ease-in infinite;transform-origin:33px 55px}.tear-right{animation:tearDrop 1.4s ease-in .55s infinite;transform-origin:67px 55px}.celebrate-sparkles{opacity:0;transform-origin:50px 50px;transition:opacity .2s}:host([data-state="CELEBRATE"]) .celebrate-sparkles{opacity:1;animation:sparkleSpin 2.2s linear infinite}:host([persona="pet"]) .pet-ear-left{transform-origin:24px 28px;transition:transform .3s}:host([persona="pet"]) .pet-ear-right{transform-origin:76px 28px;transition:transform .3s}:host([persona="pet"][data-state="CELEBRATE"]) .pet-ear-left{animation:earWiggle .5s ease-in-out infinite alternate}:host([persona="pet"][data-state="CELEBRATE"]) .pet-ear-right{animation:earWiggle .5s ease-in-out infinite alternate-reverse}:host([persona="pet"][data-state="SAD"]) .pet-ear-left{transform:rotate(-18deg) translateY(4px)}:host([persona="pet"][data-state="SAD"]) .pet-ear-right{transform:rotate(18deg) translateY(4px)}:host([persona="boba"][data-state="CELEBRATE"]) .boba-pearl{animation:pearlBob .6s ease-in-out infinite alternate}.branding-footer{display:inline-flex;align-items:center;gap:4px;padding:3px 10px;border-radius:999px;background:rgba(15,23,42,0.82);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,0.1);color:#cbd5e1;font-size:10.5px;font-weight:500;letter-spacing:.01em;text-decoration:none;pointer-events:auto;transition:color .2s,background .2s,transform .2s,border-color .2s;box-shadow:0 4px 12px rgba(0,0,0,0.25)}.branding-footer:hover{background:rgba(15,23,42,0.98);color:#fff;border-color:rgba(129,140,248,0.5);transform:translateY(-1px)}.branding-footer.hidden{display:none !important}.branding-footer strong{font-weight:700;background:linear-gradient(90deg,#a5b4fc,#f472b6);-webkit-background-clip:text;-webkit-text-fill-color:transparent}.branding-bolt{width:10px;height:10px;fill:#fbbf24;flex-shrink:0}@keyframes floatIdle{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-6px) scale(1.015,.988)}}@keyframes celebrateBounce{0%,100%{transform:translateY(0) scale(1) rotate(0)}28%{transform:translateY(-12px) scale(.95,1.06) rotate(-4deg)}55%{transform:translateY(-4px) scale(1.05,.96) rotate(4deg)}80%{transform:translateY(-9px) scale(.98,1.03) rotate(-2deg)}}@keyframes sadShudder{0%,100%{transform:translateY(4px) rotate(0) scale(.97,.95)}25%{transform:translateY(5px) translateX(-1.8px) rotate(-2deg) scale(.96,.95)}50%{transform:translateY(5px) translateX(1.8px) rotate(2deg) scale(.96,.95)}75%{transform:translateY(6px) translateX(-1.2px) rotate(-1deg) scale(.96,.94)}}@keyframes nudgeLean{0%,100%{transform:translate(0,0) rotate(0)}50%{transform:translate(-5px,-4px) rotate(-5deg) scale(1.03)}}@keyframes naturalBlink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.06)}}@keyframes tearDrop{0%{opacity:0;transform:translateY(0) scale(.6)}25%{opacity:.95;transform:translateY(3px) scale(1)}85%{opacity:.9;transform:translateY(14px) scale(.9)}100%{opacity:0;transform:translateY(18px) scale(.4)}}@keyframes sparkleSpin{0%{transform:rotate(0) scale(.96)}50%{transform:rotate(180deg) scale(1.06)}100%{transform:rotate(360deg) scale(.96)}}@keyframes bubblePulse{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-3px) scale(1.015)}}@keyframes shimmerBar{0%{background-position:0% 50%}100%{background-position:200% 50%}}@keyframes earWiggle{0%{transform:rotate(-8deg)}100%{transform:rotate(8deg)}}@keyframes pearlBob{0%{transform:translateY(0)}100%{transform:translateY(-3px)}}@media (prefers-reduced-motion:reduce){.character-root,.speech-bubble[data-tone="nudge"],.eyelid-blink,.celebrate-sparkles{animation:none !important}}`;

  const HTML = `<canvas class="confetti-canvas" width="1" height="1" aria-hidden="true"></canvas><div class="mascot-shell"><div class="speech-bubble" role="status" aria-live="polite" data-tone="idle"><div class="bubble-header"><span class="bubble-badge">Store Companion</span><button class="bubble-close" type="button" aria-label="Dismiss message">&times;</button></div><div class="bubble-message"></div><div class="shipping-meter hidden" aria-hidden="true"><div class="meter-track"><div class="shipping-meter-fill"></div></div><div class="meter-tiers-label"><span class="tier-tag tier-1-tag">Tier 1</span><span class="tier-tag tier-2-tag">Tier 2</span><span class="tier-tag tier-3-tag">VIP</span></div></div><div class="exit-cta-container"><a class="exit-cta-btn" href="/checkout"></a></div></div><div class="mascot-stage" tabindex="0" role="button" aria-label="Store mascot companion"><svg class="mascot-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><radialGradient id="orbGradIdle" cx="35%" cy="28%" r="70%"><stop offset="0%" stop-color="#a5b4fc"/><stop offset="45%" stop-color="#6366f1"/><stop offset="100%" stop-color="#312e81"/></radialGradient><radialGradient id="orbGradCelebrate" cx="35%" cy="28%" r="70%"><stop offset="0%" stop-color="#6ee7b7"/><stop offset="45%" stop-color="#6366f1"/><stop offset="100%" stop-color="#4338ca"/></radialGradient><radialGradient id="orbGradSad" cx="38%" cy="35%" r="70%"><stop offset="0%" stop-color="#93c5fd"/><stop offset="55%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient><radialGradient id="orbGradNudge" cx="35%" cy="28%" r="70%"><stop offset="0%" stop-color="#fde68a"/><stop offset="40%" stop-color="#8b5cf6"/><stop offset="100%" stop-color="#4c1d95"/></radialGradient><radialGradient id="auraGrad" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#818cf8" stop-opacity="0.65"/><stop offset="100%" stop-color="#818cf8" stop-opacity="0"/></radialGradient><linearGradient id="visorGrad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient><radialGradient id="petBodyGrad" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#fed7aa"/><stop offset="55%" stop-color="#f97316"/><stop offset="100%" stop-color="#c2410c"/></radialGradient><radialGradient id="petEarGrad" cx="50%" cy="30%" r="70%"><stop offset="0%" stop-color="#fecdd3"/><stop offset="100%" stop-color="#f43f5e"/></radialGradient><linearGradient id="bobaCupGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="rgba(254,243,199,0.92)"/><stop offset="60%" stop-color="rgba(251,191,36,0.85)"/><stop offset="100%" stop-color="rgba(217,119,6,0.95)"/></linearGradient><linearGradient id="bobaTeaGrad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#fde68a"/><stop offset="100%" stop-color="#d97706"/></linearGradient><radialGradient id="ghostGrad" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#ffffff"/><stop offset="60%" stop-color="#e0e7ff"/><stop offset="100%" stop-color="#a5b4fc"/></radialGradient><radialGradient id="ghostAuraGrad" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#c084fc" stop-opacity="0.5"/><stop offset="100%" stop-color="#c084fc" stop-opacity="0"/></radialGradient><radialGradient id="dragonBodyGrad" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#a7f3d0"/><stop offset="55%" stop-color="#10b981"/><stop offset="100%" stop-color="#047857"/></radialGradient><radialGradient id="dragonHornGrad" cx="30%" cy="20%" r="80%"><stop offset="0%" stop-color="#fef08a"/><stop offset="100%" stop-color="#f59e0b"/></radialGradient></defs><ellipse class="ground-shadow" cx="50" cy="91" rx="24" ry="4.5" fill="rgba(15,23,42,0.32)"/><g class="celebrate-sparkles"><path d="M14 26 L16 31 L21 33 L16 35 L14 40 L12 35 L7 33 L12 31 Z" fill="#fbbf24"/><path d="M86 22 L87.5 26 L91.5 27.5 L87.5 29 L86 33 L84.5 29 L80.5 27.5 L84.5 26 Z" fill="#34d399"/><circle cx="15" cy="70" r="2.5" fill="#f472b6"/><circle cx="87" cy="66" r="2.5" fill="#60a5fa"/></g><g class="character-root" stroke-linecap="round"><g class="persona-orb"><circle class="aura-halo" cx="50" cy="52" r="42" fill="url(#auraGrad)" opacity="0.45"/><g class="antenna-group"><path d="M50 22 Q50 13 55 10" fill="none" stroke="#818cf8" stroke-width="3"/><circle class="antenna-tip" cx="56" cy="9.5" r="4.2" fill="#a5b4fc"/><circle cx="54.8" cy="8.2" r="1.4" fill="#fff" opacity="0.9"/></g><g class="ears-group"><rect x="12" y="44" width="7" height="16" rx="3.5" fill="#4f46e5"/><rect x="81" y="44" width="7" height="16" rx="3.5" fill="#4f46e5"/></g><circle class="orb-body-base" cx="50" cy="52" r="32" fill="url(#orbGradIdle)"/><ellipse cx="39" cy="31" rx="13" ry="6.5" transform="rotate(-22 39 31)" fill="rgba(255,255,255,0.28)"/><circle cx="29" cy="38" r="2.3" fill="rgba(255,255,255,0.22)"/><rect x="24" y="35" width="52" height="33" rx="16.5" fill="url(#visorGrad)" stroke="rgba(255,255,255,0.14)" stroke-width="1.2"/><ellipse cx="31" cy="56.5" rx="4.6" ry="2.4" fill="#f472b6" opacity="0.45"/><ellipse cx="69" cy="56.5" rx="4.6" ry="2.4" fill="#f472b6" opacity="0.45"/></g><g class="persona-pet"><g class="pet-ear-left"><polygon points="20,40 30,16 44,32" fill="#ea580c"/><polygon points="24,37 31,21 40,32" fill="url(#petEarGrad)"/></g><g class="pet-ear-right"><polygon points="80,40 70,16 56,32" fill="#ea580c"/><polygon points="76,37 69,21 60,32" fill="url(#petEarGrad)"/></g><circle cx="50" cy="54" r="33" fill="url(#petBodyGrad)"/><line x1="16" y1="52" x2="28" y2="53" stroke="rgba(255,255,255,0.5)" stroke-width="1.6"/><line x1="15" y1="58" x2="28" y2="56" stroke="rgba(255,255,255,0.5)" stroke-width="1.6"/><line x1="84" y1="52" x2="72" y2="53" stroke="rgba(255,255,255,0.5)" stroke-width="1.6"/><line x1="85" y1="58" x2="72" y2="56" stroke="rgba(255,255,255,0.5)" stroke-width="1.6"/><path d="M30 78 Q50 86 70 78" stroke="#0ea5e9" stroke-width="4.5" fill="none"/><circle cx="50" cy="84" r="4.2" fill="#fbbf24" stroke="#d97706" stroke-width="1"/><path d="M47 55 L53 55 L50 58 Z" fill="#f43f5e"/><circle cx="31" cy="57" r="4.5" fill="#fda4af" opacity="0.6"/><circle cx="69" cy="57" r="4.5" fill="#fda4af" opacity="0.6"/></g><g class="persona-boba"><polygon points="46,30 52,8 58,10 52,30" fill="#ec4899"/><circle cx="55" cy="9" r="3" fill="#f472b6"/><path d="M25 36 Q50 16 75 36 Z" fill="rgba(255,255,255,0.4)" stroke="rgba(255,255,255,0.6)" stroke-width="1.5"/><rect x="22" y="34" width="56" height="5" rx="2.5" fill="#ffffff" opacity="0.9"/><path d="M26 39 L32 84 Q50 90 68 84 L74 39 Z" fill="url(#bobaCupGrad)" stroke="rgba(255,255,255,0.3)" stroke-width="1.5"/><circle class="boba-pearl" cx="38" cy="74" r="5" fill="#1e1b4b"/><circle class="boba-pearl" cx="50" cy="78" r="5.2" fill="#1e1b4b"/><circle class="boba-pearl" cx="62" cy="74" r="5" fill="#1e1b4b"/><circle class="boba-pearl" cx="44" cy="81" r="4.5" fill="#312e81"/><circle class="boba-pearl" cx="57" cy="81" r="4.5" fill="#312e81"/><circle cx="34" cy="58" r="3.8" fill="#fb7185" opacity="0.55"/><circle cx="66" cy="58" r="3.8" fill="#fb7185" opacity="0.55"/></g><g class="persona-ghost"><circle cx="50" cy="50" r="42" fill="url(#ghostAuraGrad)" opacity="0.6"/><path d="M50 20 Q45 14 50 8 Q55 14 50 20 Z" fill="#c084fc" opacity="0.85"/><path d="M26 50 C26 28 74 28 74 50 C74 72 76 80 72 84 C68 87 63 80 58 84 C53 87 47 80 42 84 C37 87 32 80 28 84 C24 81 26 72 26 50 Z" fill="url(#ghostGrad)" stroke="rgba(255,255,255,0.4)" stroke-width="1.4"/><ellipse cx="21" cy="56" rx="5" ry="3.6" transform="rotate(-18 21 56)" fill="#e0e7ff"/><ellipse cx="79" cy="56" rx="5" ry="3.6" transform="rotate(18 79 56)" fill="#e0e7ff"/><ellipse cx="32" cy="56" rx="4.5" ry="2.2" fill="#c084fc" opacity="0.45"/><ellipse cx="68" cy="56" rx="4.5" ry="2.2" fill="#c084fc" opacity="0.45"/></g><g class="persona-dragon"><path d="M24 48 Q8 36 10 58 Q18 56 24 53 Z" fill="#059669" stroke="#047857" stroke-width="1.2"/><path d="M76 48 Q92 36 90 58 Q82 56 76 53 Z" fill="#059669" stroke="#047857" stroke-width="1.2"/><polygon points="32,32 20,12 36,22" fill="url(#dragonHornGrad)"/><polygon points="68,32 80,12 64,22" fill="url(#dragonHornGrad)"/><circle cx="50" cy="54" r="33" fill="url(#dragonBodyGrad)"/><path d="M38 64 Q50 78 62 64 Q50 84 38 64 Z" fill="#fde68a" opacity="0.95"/><line x1="42" y1="68" x2="58" y2="68" stroke="#d97706" stroke-width="1.2"/><line x1="45" y1="73" x2="55" y2="73" stroke="#d97706" stroke-width="1.2"/><ellipse cx="50" cy="58" rx="6" ry="3.5" fill="#047857" opacity="0.4"/><circle cx="48" cy="58" r="0.9" fill="#064e3b"/><circle cx="52" cy="58" r="0.9" fill="#064e3b"/><ellipse cx="32" cy="57" rx="4.2" ry="2.4" fill="#f43f5e" opacity="0.4"/><ellipse cx="68" cy="57" rx="4.2" ry="2.4" fill="#f43f5e" opacity="0.4"/></g><g class="face-group"><g class="eyes-idle"><g class="eyelid-blink"><circle cx="38" cy="48" r="6.5" fill="#1e293b"/><circle cx="62" cy="48" r="6.5" fill="#1e293b"/><g class="pupils-track"><circle cx="38" cy="48" r="5.2" fill="#38bdf8"/><circle cx="38" cy="48" r="2.7" fill="#0f172a"/><circle cx="36.2" cy="46.1" r="1.7" fill="#fff"/><circle cx="39.8" cy="49.8" r="0.8" fill="#fff" opacity="0.8"/><circle cx="62" cy="48" r="5.2" fill="#38bdf8"/><circle cx="62" cy="48" r="2.7" fill="#0f172a"/><circle cx="60.2" cy="46.1" r="1.7" fill="#fff"/><circle cx="63.8" cy="49.8" r="0.8" fill="#fff" opacity="0.8"/></g></g><path d="M45.5 59 Q50 63 54.5 59" fill="none" stroke="#e2e8f0" stroke-width="2.2"/></g><g class="eyes-celebrate"><path d="M32 49 Q38 41 44 49" fill="none" stroke="#34d399" stroke-width="3.4"/><path d="M56 49 Q62 41 68 49" fill="none" stroke="#34d399" stroke-width="3.4"/><path d="M43 56 Q50 66 57 56 Z" fill="#f43f5e" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/><path d="M46 60 Q50 63 54 60" fill="none" stroke="#fda4af" stroke-width="2"/></g><g class="eyes-sad"><path d="M31 42 Q36 40 42 43" fill="none" stroke="#93c5fd" stroke-width="2.2"/><path d="M69 42 Q64 40 58 43" fill="none" stroke="#93c5fd" stroke-width="2.2"/><circle cx="38" cy="49.5" r="6" fill="#60a5fa"/><circle cx="38" cy="49.5" r="3.2" fill="#1e3a8a"/><circle cx="36.2" cy="47.5" r="2.2" fill="#fff"/><circle cx="40" cy="51.5" r="1.1" fill="#fff"/><circle cx="62" cy="49.5" r="6" fill="#60a5fa"/><circle cx="62" cy="49.5" r="3.2" fill="#1e3a8a"/><circle cx="60.2" cy="47.5" r="2.2" fill="#fff"/><circle cx="64" cy="51.5" r="1.1" fill="#fff"/><path d="M32.5 54 Q38 57 43.5 54" fill="none" stroke="#bae6fd" stroke-width="1.8"/><path d="M56.5 54 Q62 57 67.5 54" fill="none" stroke="#bae6fd" stroke-width="1.8"/><path class="tear-left" d="M33 54 C31.5 57 31.5 59.5 33 60.5 C34.5 59.5 34.5 57 33 54 Z" fill="#38bdf8"/><path class="tear-right" d="M67 54 C65.5 57 65.5 59.5 67 60.5 C68.5 59.5 68.5 57 67 54 Z" fill="#38bdf8"/><path d="M45 61 Q50 56.5 55 61" fill="none" stroke="#cbd5e1" stroke-width="2.2"/></g><g class="eyes-nudge"><path d="M33 40 Q38 37 43 40" fill="none" stroke="#fbbf24" stroke-width="2.4"/><path d="M57 39 Q62 36 67 39" fill="none" stroke="#fbbf24" stroke-width="2.4"/><g class="pupils-track"><circle cx="38" cy="48.5" r="5.6" fill="#fbbf24"/><circle cx="38" cy="48.5" r="2.8" fill="#0f172a"/><circle cx="36.2" cy="46.6" r="1.8" fill="#fff"/><circle cx="62" cy="48.5" r="5.6" fill="#fbbf24"/><circle cx="62" cy="48.5" r="2.8" fill="#0f172a"/><circle cx="60.2" cy="46.6" r="1.8" fill="#fff"/></g><path d="M45 59 Q51 63 56 57.5" fill="none" stroke="#fef08a" stroke-width="2.4"/></g></g></g></svg></div><a class="branding-footer" href="https://shopify.com" target="_blank" rel="noopener noreferrer"><svg class="branding-bolt" viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 1.5L3 9h4.5l-1 5.5L13 7H8.5l1-5.5z"/></svg><span>Powered by <strong class="brand-name">PulseMascot</strong></span></a></div>
`;
  class StoreMascot extends HTMLElement {
    static get observedAttributes() {
      return [
        'show-branding',
        'free-shipping-threshold',
        'tier1-threshold',
        'tier1-reward',
        'tier1-discount-code',
        'tier2-threshold',
        'tier2-reward',
        'tier2-gift-variant-id',
        'tier2-gift-title',
        'tier2-discount-code',
        'tier3-threshold',
        'tier3-reward',
        'tier3-discount-code',
        'persona',
        'enable-sound',
        'enable-exit-intent',
        'exit-discount-code',
        'exit-discount-percent',
        'exit-discount-text',
        'app-name',
        'brand-url',
        'currency-symbol',
        'position',
        'offset-x',
        'offset-y',
        'data-initial-cart-total',
        'data-initial-item-count',
        'enable-ab-test',
        'ab-split',
      ];
    }
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._state = STATES.IDLE;
      this._cartTotalDollars = 0;
      this._itemCount = 0;
      this._stateTimer = null;
      this._bubbleTimer = null;
      this._synth = new MascotSynth();
      this._cohort = 'variant_a';
      this._isControlGroup = false;
      this._activeDiscountCode = '';
      this._isSyncingGift = false;
      this._cachedGiftVariantId = null;
      this._hasGiftInCart = false;
      this._lastExitOfferTime = 0;
      this._onVisibilityChange = null;
      this._onPageHide = null;
      this._onCartDocClick = null;
      this._targetEyeX = 0;
      this._targetEyeY = 0;
      this._currentEyeX = 0;
      this._currentEyeY = 0;
      this._scrollOffsetY = 0;
      this._lastScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
      this._rafId = null;
      this._particles = [];
      this._confettiRafId = null;
      this._onMouseMove = (e) => this._handleMouseMove(e);
      this._onScroll = () => this._handleScroll();
      this._onResize = () => this._handleResize();
      this._onDocOver = (e) => this._handleDocumentMouseOver(e);
      this._onDocClick = (e) => this._handleDocClick(e);
      this._onCartEvent = (e) => this._handleCartCustomEvent(e);
      this._onFetch = (u, d) => this._handleFetchIntercepted(u, d);
      this._onBlockSelect = (e) => this._handleBlockSelect(e);
      this._onBlockDeselect = (e) => this._handleBlockDeselect(e);
      this._onWindowMouseLeave = (e) => this._handleExitIntent(e);
      this._onTouch = (e) => this._handleTouch(e);
    }
    connectedCallback() {
      const allMascots = Array.from(document.querySelectorAll('store-mascot'));
      if (allMascots.length > 1 && allMascots[0] !== this) {
        this.remove();
        return;
      }
      const abAttr = this.getAttribute('enable-ab-test');
      const isAbEnabled = abAttr === 'true' || abAttr === '';
      if (isAbEnabled) {
        const split = parseFloat(this.getAttribute('ab-split')) || 50;
        let assigned = null;
        try {
          assigned = sessionStorage.getItem('__pulseMascotCohort__');
          if (!assigned) {
            assigned = (Math.random() * 100 < split) ? 'variant_a' : 'variant_b';
            sessionStorage.setItem('__pulseMascotCohort__', assigned);
          }
        } catch (_) {
          assigned = 'variant_a';
        }
        this._cohort = assigned;
      } else {
        this._cohort = 'variant_a';
      }
      if (this._cohort === 'variant_b') {
        this.style.display = 'none';
        this._isControlGroup = true;
        ['cart:updated', 'cart:refresh'].forEach((evt) => {
          window.addEventListener(evt, this._onCartEvent);
          document.addEventListener(evt, this._onCartEvent);
        });
        this._unsubFetch = ensureFetchInterceptor().subscribe(this._onFetch);
        this._hydrateFromLiquid();
        this._sendTelemetry('impression', { cohort: 'variant_b', control: true });
        return;
      }
      this._render();
      this._syncAttributes();
      this.setAttribute('data-state', this._state);
      window.addEventListener('mousemove', this._onMouseMove, { passive: true });
      window.addEventListener('touchmove', this._onTouch, { passive: true });
      window.addEventListener('touchstart', this._onTouch, { passive: true });
      window.addEventListener('scroll', this._onScroll, { passive: true });
      window.addEventListener('resize', this._onResize, { passive: true });
      document.addEventListener('mouseover', this._onDocOver, { passive: true });
      document.addEventListener('click', this._onDocClick, { capture: true });
      document.addEventListener('mouseleave', this._onWindowMouseLeave, { passive: true });
      ['cart:updated', 'cart:refresh'].forEach((evt) => {
        window.addEventListener(evt, this._onCartEvent);
        document.addEventListener(evt, this._onCartEvent);
      });
      document.addEventListener('shopify:block:select', this._onBlockSelect);
      document.addEventListener('shopify:block:deselect', this._onBlockDeselect);
      this._unsubFetch = ensureFetchInterceptor().subscribe(this._onFetch);
      this._handleResize();
      this._startTrackingLoop();
      this._hydrateFromLiquid();
      this._loadStoreSettings();
      this._setupCartPageAbandonmentTracker();
      if (typeof window !== 'undefined' && window.Shopify && window.Shopify.designMode) {
        this.setAttribute('data-editor-selected', 'true');
        setTimeout(() => {
          const status = this._calculateTierStatus();
          if (status.hasAnyTier) {
            const tiers = [];
            if (this.tier1Threshold > 0 && this.tier1Reward) tiers.push(`${this.tier1Reward} ($${this.tier1Threshold})`);
            if (this.tier2Threshold > 0 && this.tier2Reward) tiers.push(`${this.tier2Reward} ($${this.tier2Threshold})`);
            if (this.tier3Threshold > 0 && this.tier3Reward) tiers.push(`${this.tier3Reward} ($${this.tier3Threshold})`);
            this.nudge(`Welcome! ⚡ Active Goals: ${tiers.join(', ')}!`, {
              badge: 'Theme Editor Preview',
              duration: 0,
              showMeter: true,
            });
          } else {
            this.nudge(`Store Companion active! Configure milestone thresholds in Theme Settings to display rewards.`, {
              badge: 'Theme Editor Preview',
              duration: 0,
              showMeter: false,
            });
          }
        }, 300);
      }
      MascotAnalytics.record('impressions', 1);
      this._sendTelemetry('impression', { cohort: 'variant_a' });
    }
    disconnectedCallback() {
      window.removeEventListener('mousemove', this._onMouseMove);
      window.removeEventListener('touchmove', this._onTouch);
      window.removeEventListener('touchstart', this._onTouch);
      window.removeEventListener('scroll', this._onScroll);
      window.removeEventListener('resize', this._onResize);
      document.removeEventListener('mouseover', this._onDocOver);
      document.removeEventListener('click', this._onDocClick, { capture: true });
      document.removeEventListener('mouseleave', this._onWindowMouseLeave);
      if (this._onVisibilityChange) document.removeEventListener('visibilitychange', this._onVisibilityChange);
      if (this._onPageHide) {
        window.removeEventListener('pagehide', this._onPageHide);
        window.removeEventListener('beforeunload', this._onPageHide);
      }
      if (this._onCartDocClick) document.removeEventListener('click', this._onCartDocClick, true);
      ['cart:updated', 'cart:refresh'].forEach((evt) => {
        window.removeEventListener(evt, this._onCartEvent);
        document.removeEventListener(evt, this._onCartEvent);
      });
      document.removeEventListener('shopify:block:select', this._onBlockSelect);
      document.removeEventListener('shopify:block:deselect', this._onBlockDeselect);
      if (this._unsubFetch) this._unsubFetch();
      if (this._rafId) cancelAnimationFrame(this._rafId);
      if (this._confettiRafId) cancelAnimationFrame(this._confettiRafId);
      if (this._stateTimer) clearTimeout(this._stateTimer);
      if (this._bubbleTimer) clearTimeout(this._bubbleTimer);
    }
    attributeChangedCallback(name, oldVal, newVal) {
      if (!this._isRendered || oldVal === newVal) return;
      this._syncAttributes();
      if (
        name.includes('threshold') ||
        name.includes('discount') ||
        name.includes('gift') ||
        name === 'currency-symbol' ||
        name === 'persona'
      ) {
        if (this._itemCount > 0 || (this._bubbleEl && this._bubbleEl.classList.contains('visible'))) {
          this._renderHydratedCartState(false);
        }
      }
    }
    get tier1Threshold() {
      const raw = this.getAttribute('tier1-threshold') ?? this.getAttribute('free-shipping-threshold') ?? '';
      const s = String(raw).trim();
      if (s === '' || s === '0' || s === 'none' || s === 'disabled') return 0;
      const v = parseFloat(s);
      return Number.isFinite(v) && v > 0 ? v : 0;
    }
    get freeShippingThreshold() { return this.tier1Threshold; }
    get tier1Reward() { return this.getAttribute('tier1-reward') || ''; }
    get tier1DiscountCode() {
      const c = this.getAttribute('tier1-discount-code');
      if (c === null) return '';
      const s = String(c).trim();
      if (s === '' || s === '0' || s.toLowerCase() === 'none' || s.toLowerCase() === 'disabled') return '';
      return s;
    }
    get tier2Threshold() {
      const raw = this.getAttribute('tier2-threshold') ?? '';
      const s = String(raw).trim();
      if (s === '' || s === '0' || s === 'none' || s === 'disabled') return 0;
      const v = parseFloat(s);
      return Number.isFinite(v) && v > 0 ? v : 0;
    }
    get tier2Reward() { return this.getAttribute('tier2-reward') || ''; }
    get tier2GiftVariantId() { return (this.getAttribute('tier2-gift-variant-id') || '').trim(); }
    get tier2GiftTitle() { return this.getAttribute('tier2-gift-title') || ''; }
    get tier2DiscountCode() {
      const c = this.getAttribute('tier2-discount-code');
      if (c === null) return '';
      const s = String(c).trim();
      if (s === '' || s === '0' || s.toLowerCase() === 'none' || s.toLowerCase() === 'disabled') return '';
      return s;
    }
    get tier3Threshold() {
      const raw = this.getAttribute('tier3-threshold') ?? '';
      const s = String(raw).trim();
      if (s === '' || s === '0' || s === 'none' || s === 'disabled') return 0;
      const v = parseFloat(s);
      return Number.isFinite(v) && v > 0 ? v : 0;
    }
    get tier3Reward() { return this.getAttribute('tier3-reward') || ''; }
    get tier3DiscountCode() {
      const c = this.getAttribute('tier3-discount-code');
      if (c === null) return '';
      const s = String(c).trim();
      if (s === '' || s === '0' || s.toLowerCase() === 'none' || s.toLowerCase() === 'disabled') return '';
      return s;
    }
    get currencySymbol() { return this.getAttribute('currency-symbol') || '$'; }
    get persona() {
      const p = (this.getAttribute('persona') || 'orb').toLowerCase();
      return PERSONAS[p.toUpperCase()] || 'orb';
    }
    get enableSound() {
      const s = this.getAttribute('enable-sound');
      return s === null ? true : String(s).toLowerCase() !== 'false';
    }
    get enableExitIntent() {
      const e = this.getAttribute('enable-exit-intent');
      if (e === null) return true;
      const s = String(e).toLowerCase().trim();
      if (s === 'false' || s === '0' || s === 'no' || s === 'off') return false;
      return true;
    }
    get exitDiscountCode() {
      const c = this.getAttribute('exit-discount-code');
      if (c === null) return 'SAVE10';
      const s = String(c).trim();
      if (s === '' || s === '0' || s.toLowerCase() === 'none' || s.toLowerCase() === 'disabled') return '';
      return s;
    }
    get exitDiscountPercent() {
      const p = this.getAttribute('exit-discount-percent');
      if (p === null) return '10%';
      const s = String(p).trim();
      if (s === '' || s === '0' || s === '0%' || s.toLowerCase() === 'none' || s.toLowerCase() === 'disabled') return '';
      return s;
    }
    get exitDiscountText() {
      if (!this.exitDiscountCode || !this.exitDiscountPercent) return '';
      const custom = this.getAttribute('exit-discount-text');
      if (custom && (!custom.includes('Take 10% OFF!') || this.exitDiscountPercent === '10%')) {
        return custom;
      }
      return `Wait! Don't leave empty-handed 🥺 Take ${this.exitDiscountPercent} OFF with code ${this.exitDiscountCode}!`;
    }
    get appName() { return this.getAttribute('app-name') || 'PulseMascot'; }
    get brandUrl() { return this.getAttribute('brand-url') || 'https://apps.shopify.com/pulsemascot'; }
    get showBranding() {
      const a = this.getAttribute('show-branding');
      return a === null ? true : String(a).toLowerCase() !== 'false';
    }
    get position() {
      const p = String(this.getAttribute('position') || 'bottom-right').toLowerCase();
      return p === 'bottom-left' ? 'bottom-left' : 'bottom-right';
    }
    get offsetX() {
      const x = parseFloat(this.getAttribute('offset-x'));
      return Number.isFinite(x) ? Math.min(100, Math.max(10, x)) : 24;
    }
    get offsetY() {
      const y = parseFloat(this.getAttribute('offset-y'));
      return Number.isFinite(y) ? Math.min(100, Math.max(10, y)) : 24;
    }
    get state() { return this._state; }
    getAnalytics() {
      return MascotAnalytics.get();
    }
    resetAnalytics() {
      MascotAnalytics.reset();
    }
    _hydrateFromLiquid() {
      const rawTotal = parseFloat(this.getAttribute('data-initial-cart-total'));
      const rawCount = parseInt(this.getAttribute('data-initial-item-count'), 10);
      if (Number.isFinite(rawTotal) && rawTotal >= 0) this._cartTotalDollars = rawTotal;
      if (Number.isFinite(rawCount) && rawCount >= 0) this._itemCount = rawCount;
      if (this._itemCount > 0) {
        this._renderHydratedCartState(true);
      }
    }
    async _loadStoreSettings() {
      if (this.hasAttribute('data-shopify-block-id')) return;
      try {
        const shop = this.getAttribute('shop-domain') ||
          (typeof window !== 'undefined' && window.Shopify && window.Shopify.shop) || '';
        const apiUrl = this.getAttribute('api-url') ||
          (typeof window !== 'undefined' && window.__PULSE_MASCOT_API_URL__) ||
          'https://pulse-mascot.onrender.com';
        const endpoints = [
          `${apiUrl}/api/settings?shop=${encodeURIComponent(shop)}`,
          `/api/settings?shop=${encodeURIComponent(shop)}`
        ];
        let settings = null;
        for (const ep of endpoints) {
          try {
            const res = await fetch(ep, { headers: { 'Accept': 'application/json' } });
            if (res.ok) {
              const data = await res.json();
              if (data && typeof data === 'object') {
                settings = data;
                break;
              }
            }
          } catch (_) {}
        }
        if (settings) {
          this._applyServerSettings(settings);
        }
      } catch (err) {
        console.debug('[PulseMascot] Theme fallback settings active:', err);
      }
    }
    _applyServerSettings(s) {
      if (!s || typeof s !== 'object' || this.hasAttribute('data-shopify-block-id')) return;
      const setIfMissing = (attr, val) => {
        if (!this.hasAttribute(attr) && typeof val !== 'undefined' && val !== null) {
          this.setAttribute(attr, val);
        }
      };
      setIfMissing('tier1-threshold', s.tier1Threshold);
      setIfMissing('tier1-reward', s.tier1Reward);
      setIfMissing('tier1-discount-code', s.tier1DiscountCode);
      setIfMissing('tier2-threshold', s.tier2Threshold);
      setIfMissing('tier2-reward', s.tier2Reward);
      setIfMissing('tier2-discount-code', s.tier2DiscountCode);
      setIfMissing('tier3-threshold', s.tier3Threshold);
      setIfMissing('tier3-reward', s.tier3Reward);
      setIfMissing('tier3-discount-code', s.tier3DiscountCode);
      setIfMissing('exit-discount-code', s.exitDiscountCode);
      setIfMissing('exit-discount-percent', s.exitDiscountPercent);
      setIfMissing('exit-discount-text', s.exitDiscountText);
      setIfMissing('persona', s.persona);
      setIfMissing('enable-sound', String(s.enableSound));
      setIfMissing('enable-exit-intent', String(s.enableExitIntent));
      this._syncAttributes();
      if (this._itemCount > 0) {
        this._renderHydratedCartState(false);
      }
    }
    _renderHydratedCartState(allowConfetti = false, items = null) {
      try {
        const navigatedAway = sessionStorage.getItem('mascot_cart_navigated_away');
        if (navigatedAway === 'true' && this._itemCount > 0 && this.enableExitIntent && this.exitDiscountCode) {
          sessionStorage.removeItem('mascot_cart_navigated_away');
          setTimeout(() => {
            this._triggerExitIntentOffer(true);
          }, 350);
          return;
        }
      } catch (_) {}
      const status = this._calculateTierStatus(items);
      if (status.activeDiscountCode) {
        this._syncCheckoutDiscounts(status.activeDiscountCode);
      } else {
        this._clearCheckoutDiscounts();
      }
      this._syncGift(status.shouldHaveGift, items);
      if (!status.hasAnyTier) {
        if (this._meterEl) {
          this._meterEl.classList.add('hidden');
          this._meterEl.style.display = 'none';
        }
        const countMsg = this._itemCount === 1 ? '1 item in your cart! Ready when you are ✨' : `${this._itemCount} items in your cart! Ready when you are ✨`;
        this.setState(STATES.IDLE, {
          message: countMsg,
          badge: 'Cart Companion',
          showMeter: false,
          duration: 4000
        });
        return;
      }
      if (status.isAllUnlocked) {
        const discountHint = status.activeDiscountCode ? ` (${status.activeDiscountCode} applied)` : '';
        const giftHint = status.shouldHaveGift ? (this._hasGiftInCart ? `, ${this.tier2Reward} in cart` : '') : '';
        this.setState(STATES.CELEBRATE, {
          message: `All Rewards Unlocked! You're a VIP! 👑 ${status.lastUnlockedReward}${discountHint}${giftHint} applied at checkout! 🎉`,
          badge: 'VIP Status Unlocked',
          confetti: allowConfetti,
          sound: allowConfetti,
          showMeter: true,
        });
      } else if (status.currentTierAchieved === 2) {
        const giftDesc = this._hasGiftInCart ? `${status.lastUnlockedReward} Added to Cart! 🎁` : `${status.lastUnlockedReward} Unlocked! 🎁`;
        const shipHint = this.tier1Threshold > 0 && this.tier1DiscountCode ? ` (${this.tier1DiscountCode} applied)` : '';
        this.setState(STATES.CELEBRATE, {
          message: `${giftDesc}${shipHint} Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} for ${status.nextReward}!`,
          badge: 'Reward Unlocked',
          confetti: allowConfetti,
          sound: allowConfetti,
          showMeter: true,
        });
      } else if (status.currentTierAchieved === 1) {
        const shipHint = this.tier1DiscountCode ? ` (${this.tier1DiscountCode} applied)` : '';
        this.setState(STATES.CELEBRATE, {
          message: `${status.lastUnlockedReward} Unlocked! 🚚${shipHint} Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} for ${status.nextReward}!`,
          badge: 'Reward Unlocked',
          confetti: allowConfetti,
          sound: allowConfetti,
          showMeter: true,
        });
      } else {
        this.nudge(`Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} more for ${status.nextReward}!`, {
          badge: status.remainingToNext <= (this.tier1Threshold || 50) * 0.4 ? 'Almost There!' : 'Shopping Goal',
          showMeter: true,
        });
      }
    }
    _calculateTierStatus(items = null) {
      let total = this._cartTotalDollars;
      if (Array.isArray(items)) {
        for (const it of items) {
          const isGift = it.properties && (it.properties['_mascot_gift'] === 'true' || it.properties['_mascot_gift'] === true);
          if (isGift && typeof it.final_line_price === 'number') {
            total = Math.max(0, total - (it.final_line_price / 100));
          }
        }
      }
      const t1 = this.tier1Threshold;
      const t2 = this.tier2Threshold;
      const t3 = this.tier3Threshold;
      const activeTiers = [];
      if (t1 > 0 && this.tier1Reward) activeTiers.push({ tier: 1, threshold: t1, reward: this.tier1Reward, code: this.tier1DiscountCode, isGift: false });
      if (t2 > 0 && this.tier2Reward) activeTiers.push({ tier: 2, threshold: t2, reward: this.tier2Reward, code: this.tier2DiscountCode, isGift: true });
      if (t3 > 0 && this.tier3Reward) activeTiers.push({ tier: 3, threshold: t3, reward: this.tier3Reward, code: this.tier3DiscountCode, isGift: false });
      activeTiers.sort((a, b) => a.threshold - b.threshold);
      if (activeTiers.length === 0) {
        return {
          hasAnyTier: false,
          isAllUnlocked: false,
          currentTierAchieved: 0,
          lastUnlockedReward: '',
          nextReward: '',
          remainingToNext: 0,
          progressPct: 0,
          activeDiscountCode: '',
          shouldHaveGift: false
        };
      }
      const achieved = activeTiers.filter(t => total >= t.threshold - 0.005);
      const next = activeTiers.find(t => total < t.threshold - 0.005);
      if (!next) {
        const top = activeTiers[activeTiers.length - 1];
        return {
          hasAnyTier: true,
          isAllUnlocked: true,
          currentTierAchieved: top.tier,
          lastUnlockedReward: top.reward,
          nextReward: '',
          remainingToNext: 0,
          progressPct: 100,
          activeDiscountCode: top.code || (activeTiers.find(t => t.code)?.code || ''),
          shouldHaveGift: activeTiers.some(t => t.isGift)
        };
      }
      const prevThreshold = achieved.length > 0 ? achieved[achieved.length - 1].threshold : 0;
      const span = Math.max(1, next.threshold - prevThreshold);
      const progressPct = Math.min(100, Math.max(0, ((total - prevThreshold) / span) * 100));
      const topAchieved = achieved.length > 0 ? achieved[achieved.length - 1] : null;
      return {
        hasAnyTier: true,
        isAllUnlocked: false,
        currentTierAchieved: topAchieved ? topAchieved.tier : 0,
        lastUnlockedReward: topAchieved ? topAchieved.reward : '',
        nextReward: next.reward,
        remainingToNext: Math.max(0, next.threshold - total),
        progressPct,
        activeDiscountCode: topAchieved ? (topAchieved.code || '') : '',
        shouldHaveGift: achieved.some(t => t.isGift)
      };
    }
    _syncCheckoutDiscounts(code) {
      if (!code) return;
      this._activeDiscountCode = code;
      try {
        if (typeof window !== 'undefined' && window.fetch) {
          window.fetch('/discount/' + encodeURIComponent(code), {
            method: 'GET',
            credentials: 'same-origin',
          }).catch(() => {});
        }
      } catch (_) {}
      try {
        const forms = document.querySelectorAll('form[action*="/cart"], form[action*="/checkout"]');
        forms.forEach((form) => {
          let input = form.querySelector('input.mascot-discount-field');
          if (!input) {
            input = document.createElement('input');
            input.type = 'hidden';
            input.name = 'discount';
            input.className = 'mascot-discount-field';
            form.appendChild(input);
          }
          input.value = code;
        });
      } catch (_) {}
      try {
        const links = document.querySelectorAll('a[href*="/checkout"]');
        links.forEach((a) => {
          try {
            const url = new URL(a.href, window.location.origin);
            if (url.pathname.includes('/checkout')) {
              url.searchParams.set('discount', code);
              a.href = url.pathname + url.search + url.hash;
            }
          } catch (_) {}
        });
      } catch (_) {}
    }
    _clearCheckoutDiscounts() {
      this._activeDiscountCode = '';
      try {
        const inputs = document.querySelectorAll('input.mascot-discount-field');
        inputs.forEach((input) => input.remove());
      } catch (_) {}
      try {
        const links = document.querySelectorAll('a[href*="/checkout"]');
        links.forEach((a) => {
          try {
            const url = new URL(a.href, window.location.origin);
            if (url.searchParams.has('discount')) {
              url.searchParams.delete('discount');
              a.href = url.pathname + (url.search ? url.search : '') + url.hash;
            }
          } catch (_) {}
        });
      } catch (_) {}
    }
    _handleDocClick(e) {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      const checkoutEl = target.closest('[name="checkout"], .checkout-btn, [href*="/checkout"], [data-mascot-checkout]');
      if (checkoutEl && this._activeDiscountCode) {
        if (checkoutEl.tagName === 'A' && checkoutEl.href) {
          try {
            const url = new URL(checkoutEl.href, window.location.origin);
            url.searchParams.set('discount', this._activeDiscountCode);
            checkoutEl.href = url.pathname + url.search + url.hash;
          } catch (_) {}
        }
        const form = checkoutEl.closest('form');
        if (form) {
          let input = form.querySelector('input.mascot-discount-field');
          if (!input) {
            input = document.createElement('input');
            input.type = 'hidden';
            input.name = 'discount';
            input.className = 'mascot-discount-field';
            form.appendChild(input);
          }
          input.value = this._activeDiscountCode;
        }
      }
    }
    _checkCartForGift(items) {
      if (!Array.isArray(items)) return { hasGift: false, line: -1, variantId: null };
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const isGiftProp = it.properties && (it.properties['_mascot_gift'] === 'true' || it.properties['_mascot_gift'] === true);
        const isGiftId = (this.tier2GiftVariantId && String(it.id) === String(this.tier2GiftVariantId)) ||
                         (this._cachedGiftVariantId && String(it.id) === String(this._cachedGiftVariantId));
        if (isGiftProp || isGiftId) {
          return { hasGift: true, line: i + 1, variantId: it.id, quantity: it.quantity };
        }
      }
      return { hasGift: false, line: -1, variantId: null };
    }
    async _getGiftVariantId() {
      if (this.tier2GiftVariantId) return this.tier2GiftVariantId;
      if (this._cachedGiftVariantId) return this._cachedGiftVariantId;
      const endpoints = [
        '/products.json?limit=8',
        '/collections/all/products.json?limit=8',
        '/search/suggest.json?q=gift&resources[type]=product'
      ];
      for (const ep of endpoints) {
        try {
          const res = await window.fetch(ep, { credentials: 'same-origin' });
          if (res.ok) {
            const data = await res.json();
            const list = data.products || (data.resources && data.resources.results && data.resources.results.products);
            if (Array.isArray(list) && list.length > 0) {
              for (const prod of list) {
                if (Array.isArray(prod.variants) && prod.variants.length > 0) {
                  const avail = prod.variants.find((v) => v.available !== false) || prod.variants[0];
                  if (avail && avail.id) {
                    this._cachedGiftVariantId = String(avail.id);
                    return this._cachedGiftVariantId;
                  }
                }
              }
            }
          }
        } catch (_) {}
      }
      return null;
    }
    async _syncGift(shouldHaveGift, cartItems) {
      if (this._isSyncingGift || this.tier2Threshold <= 0) return;
      const giftInfo = this._checkCartForGift(cartItems);
      if (shouldHaveGift && !giftInfo.hasGift) {
        this._isSyncingGift = true;
        try {
          const vId = await this._getGiftVariantId();
          if (vId) {
            const res = await window.fetch('/cart/add.js', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({
                items: [
                  {
                    id: vId,
                    quantity: 1,
                    properties: {
                      '_mascot_gift': 'true',
                      'Milestone Reward': this.tier2Reward || 'Tier 2 Free Gift 🎁',
                    },
                  },
                ],
              }),
            });
            if (res && res.ok) {
              this._hasGiftInCart = true;
              this.dispatchEvent(new CustomEvent('mascot:gift_added', {
                detail: { variantId: vId, reward: this.tier2Reward },
                bubbles: true,
                composed: true,
              }));
              document.dispatchEvent(new CustomEvent('cart:refresh', { bubbles: true }));
              document.dispatchEvent(new CustomEvent('cart:updated', { bubbles: true, detail: { variantId: vId } }));
              document.dispatchEvent(new CustomEvent('cart:change', { bubbles: true }));
            }
          }
        } catch (_) {
        } finally {
          this._isSyncingGift = false;
        }
      } else if (!shouldHaveGift && giftInfo.hasGift) {
        this._isSyncingGift = true;
        try {
          const changePayload = giftInfo.line > 0
            ? { line: giftInfo.line, quantity: 0 }
            : { id: giftInfo.variantId, quantity: 0 };
          await window.fetch('/cart/change.js', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(changePayload),
          });
          this._hasGiftInCart = false;
          this.dispatchEvent(new CustomEvent('mascot:gift_removed', {
            bubbles: true,
            composed: true,
          }));
          document.dispatchEvent(new CustomEvent('cart:refresh', { bubbles: true }));
          document.dispatchEvent(new CustomEvent('cart:updated', { bubbles: true }));
          document.dispatchEvent(new CustomEvent('cart:change', { bubbles: true }));
        } catch (_) {
        } finally {
          this._isSyncingGift = false;
        }
      }
    }
    _handleBlockSelect(e) {
      if (!this._matchesBlockEvent(e)) return;
      this.setAttribute('data-editor-selected', 'true');
      this._syncAttributes();
      const status = this._calculateTierStatus();
      this.nudge(this._getShippingMessage(), {
        badge: 'Theme Editor Preview',
        duration: 0,
        showMeter: status.hasAnyTier,
      });
    }
    _handleBlockDeselect(e) {
      if (!this._matchesBlockEvent(e)) return;
      this.removeAttribute('data-editor-selected');
      this._syncAttributes();
      this.setIdle({ hideBubble: true });
    }
    _matchesBlockEvent(e) {
      const blockId = this.getAttribute('data-shopify-block-id');
      const evtBlockId = e && e.detail && e.detail.blockId;
      if (blockId && evtBlockId) return String(blockId) === String(evtBlockId);
      return Boolean(e && (e.target === this || (e.target && e.target.contains && e.target.contains(this))));
    }
    setState(nextState, options = {}) {
      const norm = String(nextState || '').toUpperCase();
      if (!STATES[norm]) return;
      if (this._stateTimer) {
        clearTimeout(this._stateTimer);
        this._stateTimer = null;
      }
      this._state = norm;
      this.setAttribute('data-state', norm);
      this._updateBodyGradient(norm);
      const {
        message,
        badge,
        duration = norm === STATES.IDLE ? 0 : 5000,
        confetti = norm === STATES.CELEBRATE,
        sound = true,
        showMeter = false,
        isExitOffer = false,
      } = options;
      if (confetti) this.launchConfetti();
      if (sound && this.enableSound) {
        if (norm === STATES.CELEBRATE) this._synth.play('celebrate');
        else if (norm === STATES.SAD) this._synth.play('sad');
        else if (norm === STATES.NUDGE) this._synth.play('pop');
      }
      if (message) {
        this.showSpeechBubble(message, {
          tone: isExitOffer ? 'exit' : norm.toLowerCase(),
          badge: badge || this._defaultBadge(norm),
          showMeter,
          isExitOffer,
          autoHideMs: duration > 0 ? duration + 1500 : 0,
        });
      } else if (norm === STATES.IDLE && options.hideBubble) {
        this.hideSpeechBubble();
      }
      if (duration > 0 && norm !== STATES.IDLE) {
        this._stateTimer = setTimeout(() => this.setIdle(), duration);
      }
      this.dispatchEvent(
        new CustomEvent('mascot:statechange', {
          detail: { state: norm, cartTotal: this._cartTotalDollars, itemCount: this._itemCount },
          bubbles: true,
          composed: true,
        })
      );
    }
    setIdle(opts = {}) { this.setState(STATES.IDLE, opts); }
    celebrate(msg, opts = {}) {
      MascotAnalytics.record('milestonesReached', 1);
      this.setState(STATES.CELEBRATE, {
        message: msg || `${this.tier1Reward} Unlocked! 🎉`,
        confetti: true,
        showMeter: true,
        ...opts,
      });
    }
    sad(msg = 'Aww, item removed from your cart.', opts = {}) {
      this.setState(STATES.SAD, { message: msg, confetti: false, showMeter: true, ...opts });
    }
    nudge(msg, opts = {}) {
      this.setState(STATES.NUDGE, {
        message: msg || this._getShippingMessage(),
        confetti: false,
        showMeter: true,
        ...opts,
      });
    }
    showSpeechBubble(message, opts = {}) {
      if (!this._bubbleEl) return;
      if (this._bubbleTimer) {
        clearTimeout(this._bubbleTimer);
        this._bubbleTimer = null;
      }
      this._bubbleEl.setAttribute('data-tone', opts.tone || this._state.toLowerCase());
      this._badgeEl.textContent = opts.badge || this._defaultBadge(this._state);
      this._messageEl.textContent = message;
      if (opts.showMeter) {
        const status = this._calculateTierStatus();
        if (status.hasAnyTier) {
          this._meterEl.classList.remove('hidden');
          this._meterEl.style.display = 'block';
          this._meterFillEl.style.width = `${status.progressPct.toFixed(1)}%`;
          if (this._tier1Tag) {
            if (this.tier1Threshold > 0 && this.tier1Reward) {
              this._tier1Tag.style.display = 'inline';
              this._tier1Tag.textContent = this.tier1Reward;
              this._tier1Tag.classList.toggle('reached', this._cartTotalDollars >= this.tier1Threshold - 0.005);
            } else {
              this._tier1Tag.style.display = 'none';
            }
          }
          if (this._tier2Tag) {
            if (this.tier2Threshold > 0 && this.tier2Reward) {
              this._tier2Tag.style.display = 'inline';
              this._tier2Tag.textContent = this.tier2Reward;
              this._tier2Tag.classList.toggle('reached', this._cartTotalDollars >= this.tier2Threshold - 0.005);
            } else {
              this._tier2Tag.style.display = 'none';
            }
          }
          if (this._tier3Tag) {
            if (this.tier3Threshold > 0 && this.tier3Reward) {
              this._tier3Tag.style.display = 'inline';
              this._tier3Tag.textContent = this.tier3Reward;
              this._tier3Tag.classList.toggle('reached', this._cartTotalDollars >= this.tier3Threshold - 0.005);
            } else {
              this._tier3Tag.style.display = 'none';
            }
          }
        } else {
          this._meterEl.classList.add('hidden');
          this._meterEl.style.display = 'none';
        }
      } else {
        this._meterEl.classList.add('hidden');
        this._meterEl.style.display = 'none';
      }
      if (opts.isExitOffer) {
        this._exitCtaContainer.classList.add('visible');
        this._exitCtaBtn.textContent = `Apply ${this.exitDiscountCode} & Checkout →`;
        this._exitCtaBtn.setAttribute('href', `/discount/${encodeURIComponent(this.exitDiscountCode)}?redirect=/checkout`);
      } else {
        this._exitCtaContainer.classList.remove('visible');
      }
      this._bubbleEl.classList.add('visible');
      if (opts.autoHideMs > 0 && !opts.isExitOffer) {
        this._bubbleTimer = setTimeout(() => this.hideSpeechBubble(), opts.autoHideMs);
      }
    }
    hideSpeechBubble() {
      if (this._bubbleEl) this._bubbleEl.classList.remove('visible');
    }
    processCartUpdate(payload = {}, actionType = 'refresh') {
      if (this._isSyncingGift) return;
      const prevTotal = this._cartTotalDollars;
      const prevCount = this._itemCount;
      this._cartTotalDollars = Math.max(0, this._extractTotal(payload, actionType, prevTotal));
      this._itemCount = Math.max(0, this._extractCount(payload, actionType, prevCount));
      const items = Array.isArray(payload.items) ? payload.items : null;
      if (this._isControlGroup) {
        if (this._cartTotalDollars > prevTotal) {
          this._sendTelemetry('cart_activity', { cohort: 'variant_b', cartTotal: this._cartTotalDollars });
        }
        return;
      }
      const status = this._calculateTierStatus(items);
      if (status.activeDiscountCode) {
        this._syncCheckoutDiscounts(status.activeDiscountCode);
      } else {
        this._clearCheckoutDiscounts();
      }
      this._syncGift(status.shouldHaveGift, items);
      const isRemoval =
        actionType === 'clear' ||
        this._cartTotalDollars < prevTotal - 0.005 ||
        (actionType === 'change' && (this._itemCount < prevCount || this._cartTotalDollars <= prevTotal));
      if (!status.hasAnyTier) {
        if (isRemoval) {
          this.sad(`Item removed from cart.`, { badge: 'Cart Updated', showMeter: false });
        } else if (actionType === 'add') {
          this.celebrate(`Added to cart! ✨`, { badge: 'Added to Cart', showMeter: false });
        } else {
          this.setIdle({ message: `${this._itemCount} item${this._itemCount === 1 ? '' : 's'} in cart`, badge: 'Cart Companion', showMeter: false });
        }
        return;
      }
      if (isRemoval) {
        const msg = status.isAllUnlocked
          ? `All VIP Rewards Unlocked! 👑 ${status.lastUnlockedReward} applied!`
          : (status.currentTierAchieved > 0
              ? `${status.lastUnlockedReward} Active! Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} for ${status.nextReward}!`
              : `Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} more for ${status.nextReward}!`);
        this.sad(msg, { badge: 'Cart Updated', showMeter: true });
        return;
      }
      if (status.isAllUnlocked && prevTotal < (this.tier3Threshold || this.tier1Threshold)) {
        const reward = status.lastUnlockedReward;
        const discountMsg = status.activeDiscountCode ? ` (${status.activeDiscountCode} applied)` : '';
        const giftDesc = this._hasGiftInCart ? `, ${this.tier2Reward} in cart` : '';
        const shipDesc = this.tier1Threshold > 0 ? `${this.tier1Reward}` : '';
        this.celebrate(`All Rewards Unlocked! You're a VIP! 👑 ${shipDesc}${giftDesc} & ${reward}${discountMsg} applied at checkout! 🎉`, { badge: 'Top Tier VIP', showMeter: true });
        this.dispatchEvent(new CustomEvent('mascot:milestone_reached', { detail: { tier: 'VIP', reward, discountCode: status.activeDiscountCode } }));
        this._sendTelemetry('milestone', { label: `VIP Unlocked (${reward})`, revenue: this._cartTotalDollars });
        this._firePixelEvent('MascotMilestoneReached', { tier: 'VIP', reward, value: this._cartTotalDollars, currency: 'USD' });
      } else if (status.currentTierAchieved === 2 && prevTotal < this.tier2Threshold) {
        const giftDesc = this._hasGiftInCart ? `${status.lastUnlockedReward} Added to Cart! 🎁` : `${status.lastUnlockedReward} Unlocked! 🎁`;
        const shipHint = this.tier1Threshold > 0 && this.tier1DiscountCode ? ` (${this.tier1DiscountCode} applied)` : '';
        this.celebrate(`${giftDesc}${shipHint} Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} for ${status.nextReward}!`, { badge: 'Free Gift Unlocked', showMeter: true });
        this.dispatchEvent(new CustomEvent('mascot:milestone_reached', { detail: { tier: 2, reward: status.lastUnlockedReward } }));
        this._sendTelemetry('milestone', { label: `${status.lastUnlockedReward} Unlocked`, revenue: this._cartTotalDollars });
        this._firePixelEvent('MascotMilestoneReached', { tier: 2, reward: status.lastUnlockedReward, value: this._cartTotalDollars, currency: 'USD' });
      } else if (status.currentTierAchieved === 1 && prevTotal < this.tier1Threshold) {
        const shipHint = this.tier1DiscountCode ? ` (Code: ${this.tier1DiscountCode} applied)` : '';
        this.celebrate(`${status.lastUnlockedReward} Unlocked! 🚚${shipHint} Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} for ${status.nextReward}!`, { badge: 'Free Shipping Unlocked', showMeter: true });
        this.dispatchEvent(new CustomEvent('mascot:milestone_reached', { detail: { tier: 1, reward: status.lastUnlockedReward, discountCode: this.tier1DiscountCode } }));
        this._sendTelemetry('milestone', { label: `${status.lastUnlockedReward} Unlocked`, revenue: this._cartTotalDollars });
        this._firePixelEvent('MascotMilestoneReached', { tier: 1, reward: status.lastUnlockedReward, value: this._cartTotalDollars, currency: 'USD' });
      } else if (status.currentTierAchieved > 0 && this._cartTotalDollars >= prevTotal) {
        this.celebrate(`${status.lastUnlockedReward} Active! 🎉 Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} for ${status.nextReward}!`, { badge: 'Milestone Active', showMeter: true });
      } else if (actionType === 'add') {
        this.celebrate(`Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} more for ${status.nextReward}!`, {
          badge: 'Added to Cart',
          showMeter: true,
        });
      } else {
        this.nudge(`Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} more for ${status.nextReward}!`, {
          badge: status.remainingToNext <= (this.tier1Threshold || 50) * 0.4 ? 'Almost There!' : 'Shopping Goal',
          showMeter: true,
        });
      }
    }
    _extractTotal(p, action, prev) {
      if (action === 'clear') return 0;
      if (!p || typeof p !== 'object') return prev;
      if (typeof p.total_price_dollars === 'number') return p.total_price_dollars;
      if (typeof p.total_price === 'number') return this._scaleCents(p.total_price, p);
      if (typeof p.items_subtotal_price === 'number') return this._scaleCents(p.items_subtotal_price, p);
      if (typeof p.final_line_price === 'number') return prev + this._scaleCents(p.final_line_price, p);
      if (typeof p.line_price === 'number') return prev + this._scaleCents(p.line_price, p);
      if (typeof p.price === 'number') return prev + this._scaleCents(p.price * (p.quantity || 1), p);
      if (Array.isArray(p.items)) {
        const sum = p.items.reduce(
          (a, i) => a + (typeof i.final_line_price === 'number' ? i.final_line_price : (i.price || 0) * (i.quantity || 1)),
          0
        );
        return this._scaleCents(sum, p);
      }
      return prev;
    }
    _extractCount(p, action, prev) {
      if (action === 'clear') return 0;
      if (!p || typeof p !== 'object') return prev;
      if (typeof p.item_count === 'number') return p.item_count;
      if (Array.isArray(p.items)) return p.items.reduce((s, i) => s + (i.quantity || 1), 0);
      return action === 'add' ? prev + (p.quantity || 1) : prev;
    }
    _scaleCents(val, p) {
      if (p && p.currency_unit === 'dollars') return val;
      if (!Number.isInteger(val)) return val;
      return val / 100;
    }
    _formatAmount(n) {
      const r = Math.round(n * 100) / 100;
      return Number.isInteger(r) ? String(r) : r.toFixed(2);
    }
    _getShippingMessage() {
      const status = this._calculateTierStatus();
      if (!status.hasAnyTier) {
        return this._itemCount > 0
          ? `${this._itemCount} item${this._itemCount === 1 ? '' : 's'} in your cart! Ready to checkout ✨`
          : 'Welcome to our store! ✨ Add items to your cart to get started.';
      }
      if (status.isAllUnlocked) {
        const giftDesc = this._hasGiftInCart ? `, ${this.tier2Reward} in cart` : '';
        const shipDesc = this.tier1Threshold > 0 ? `${this.tier1Reward}` : '';
        return `All Rewards Unlocked! 👑 ${shipDesc}${giftDesc} & ${status.lastUnlockedReward} applied at checkout! 🎉`;
      }
      if (status.currentTierAchieved === 2) {
        const giftDesc = this._hasGiftInCart ? `${status.lastUnlockedReward} in Cart` : `${status.lastUnlockedReward} Unlocked`;
        const shipDesc = this.tier1Threshold > 0 ? ` & ${this.tier1Reward}!` : '!';
        return `${giftDesc}${shipDesc} Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} more for ${status.nextReward}!`;
      }
      if (status.currentTierAchieved === 1) {
        return `${status.lastUnlockedReward} Active! 🚚 Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} more for ${status.nextReward}!`;
      }
      return `Add ${this.currencySymbol}${this._formatAmount(status.remainingToNext)} more for ${status.nextReward}!`;
    }
    _handleFetchIntercepted(url, data) {
      let action = 'refresh';
      if (/\/cart\/add/i.test(url)) action = 'add';
      else if (/\/cart\/(change|update)/i.test(url)) action = 'change';
      else if (/\/cart\/clear/i.test(url)) action = 'clear';
      this.processCartUpdate(data, action);
    }
    _handleCartCustomEvent(e) {
      const d = (e && e.detail) || {};
      this.processCartUpdate(d.cart || d, d.action || 'refresh');
    }
    _setupCartPageAbandonmentTracker() {
      if (typeof window === 'undefined') return;
      const isCartPage = typeof window.location !== 'undefined' && Boolean(window.location.pathname.includes('/cart'));
      try {
        const navigatedAway = sessionStorage.getItem('mascot_cart_navigated_away');
        if (navigatedAway === 'true' && !isCartPage) {
          sessionStorage.removeItem('mascot_cart_navigated_away');
          setTimeout(() => {
            if (this._itemCount > 0 && this.enableExitIntent && this.exitDiscountCode) {
              this._triggerExitIntentOffer(true);
            }
          }, 600);
        }
      } catch (_) {}
      if (isCartPage) {
        const flagDeparture = () => {
          try {
            if (this._itemCount > 0 && this.enableExitIntent && this.exitDiscountCode) {
              sessionStorage.setItem('mascot_cart_navigated_away', 'true');
            }
          } catch (_) {}
        };
        this._onVisibilityChange = () => {
          if (document.hidden) flagDeparture();
        };
        document.addEventListener('visibilitychange', this._onVisibilityChange);
        this._onPageHide = () => flagDeparture();
        window.addEventListener('pagehide', this._onPageHide);
        window.addEventListener('beforeunload', this._onPageHide);
        this._onCartDocClick = (e) => {
          if (!this.enableExitIntent || !this.exitDiscountCode || this._itemCount <= 0) return;
          const a = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href]') : null;
          if (!a) return;
          const href = a.getAttribute('href') || '';
          if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
          if (href.includes('/checkout') || a.name === 'checkout') {
            try { sessionStorage.removeItem('mascot_cart_navigated_away'); } catch (_) {}
            return;
          }
          flagDeparture();
          const now = Date.now();
          if (now - this._lastExitOfferTime > 25000) {
            e.preventDefault();
            this._lastExitOfferTime = now;
            this._triggerExitIntentOffer(true);
            setTimeout(() => {
              if (a.target === '_blank') {
                window.open(a.href, '_blank');
              } else {
                window.location.href = a.href;
              }
            }, 3200);
          }
        };
        document.addEventListener('click', this._onCartDocClick, true);
      }
    }
    _handleMouseMove(e) {
      if (this.enableExitIntent && this.exitDiscountCode && this._itemCount > 0 && e.clientY <= 14 && e.movementY < 0) {
        this._triggerExitIntentOffer();
      }
      if (!this._stageEl) return;
      const r = this._stageEl.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy) || 1;
      const f = Math.min(1, dist / 260) * 4.2;
      this._targetEyeX = (dx / dist) * f;
      this._targetEyeY = (dy / dist) * f;
    }
    _handleTouch(e) {
      if (!e.touches || !e.touches[0] || !this._stageEl) return;
      const touch = e.touches[0];
      const r = this._stageEl.getBoundingClientRect();
      const dx = touch.clientX - (r.left + r.width / 2);
      const dy = touch.clientY - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy) || 1;
      const f = Math.min(1, dist / 260) * 4.2;
      this._targetEyeX = (dx / dist) * f;
      this._targetEyeY = (dy / dist) * f;
    }
    _handleExitIntent(e) {
      if (this.enableExitIntent && this.exitDiscountCode && this._itemCount > 0 && (!e.relatedTarget || e.clientY <= 0)) {
        this._triggerExitIntentOffer();
      }
    }
    _triggerExitIntentOffer(force = false) {
      if (!this.enableExitIntent) return;
      if (!this.exitDiscountCode || !this.exitDiscountPercent) return;
      if (this._itemCount <= 0) return;
      const now = Date.now();
      if (!force && (now - this._lastExitOfferTime < 20000)) return;
      this._lastExitOfferTime = now;
      this._syncCheckoutDiscounts(this.exitDiscountCode);
      MascotAnalytics.record('exitOffersShown', 1);
      this._firePixelEvent('MascotExitOfferSeen', {
        code: this.exitDiscountCode,
        value: this._cartTotalDollars,
        currency: 'USD'
      });
      this.setState(STATES.SAD, {
        message: this.exitDiscountText,
        badge: 'Special Gift 🎁',
        isExitOffer: true,
        duration: 0,
        showMeter: false,
      });
      this.dispatchEvent(new CustomEvent('mascot:exit_intent_shown', {
        detail: { code: this.exitDiscountCode, cartTotal: this._cartTotalDollars }
      }));
    }
    _handleScroll() {
      const y = window.scrollY || window.pageYOffset || 0;
      this._scrollOffsetY = Math.max(-4.5, Math.min(4.5, this._scrollOffsetY + (y - this._lastScrollY) * 0.08));
      this._lastScrollY = y;
    }
    _handleDocumentMouseOver(e) {
      const t = e.target;
      if (
        t &&
        typeof t.closest === 'function' &&
        t.closest('[name="checkout"], .checkout-btn, [href*="/checkout"], [data-mascot-checkout]') &&
        this._state !== STATES.CELEBRATE
      ) {
        this.nudge(this._getShippingMessage(), { badge: 'Checkout Nudge', duration: 4200 });
      }
    }
    _startTrackingLoop() {
      const step = () => {
        this._currentEyeX += (this._targetEyeX - this._currentEyeX) * 0.16;
        this._currentEyeY += (this._targetEyeY + this._scrollOffsetY - this._currentEyeY) * 0.16;
        this._scrollOffsetY *= 0.88;
        if (this._pupilGroups && this._faceGroup) {
          const px = this._currentEyeX.toFixed(2);
          const py = this._currentEyeY.toFixed(2);
          const fx = (this._currentEyeX * 0.45).toFixed(2);
          const fy = (this._currentEyeY * 0.45).toFixed(2);
          for (let i = 0; i < this._pupilGroups.length; i++) {
            this._pupilGroups[i].setAttribute('transform', `translate(${px}, ${py})`);
          }
          this._faceGroup.setAttribute('transform', `translate(${fx}, ${fy})`);
        }
        this._rafId = requestAnimationFrame(step);
      };
      this._rafId = requestAnimationFrame(step);
    }
    _handleResize() {
      if (!this._canvasEl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this._canvasEl.width = window.innerWidth * dpr;
      this._canvasEl.height = window.innerHeight * dpr;
      this._dpr = dpr;
    }
    launchConfetti() {
      if (!this._canvasEl || !this._stageEl) return;
      this._handleResize();
      const r = this._stageEl.getBoundingClientRect();
      const ox = r.left + r.width / 2;
      const oy = r.top + r.height / 3;
      const colors = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#38bdf8', '#a855f7', '#fde047'];
      const shapes = ['rect', 'circle', 'star'];
      for (let i = 0; i < 76; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.58) * 1.45;
        const s = 6.5 + Math.random() * 11.5;
        this._particles.push({
          x: ox,
          y: oy,
          vx: Math.cos(a) * s + (Math.random() - 0.5) * 2.5,
          vy: Math.sin(a) * s - Math.random() * 3,
          size: 5 + Math.random() * 5.5,
          color: colors[i % colors.length],
          shape: shapes[i % shapes.length],
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.24,
          wobble: Math.random() * 10,
          wSpeed: 0.08 + Math.random() * 0.08,
          opacity: 1,
          decay: 0.011 + Math.random() * 0.009,
        });
      }
      if (!this._confettiRafId) this._runConfettiLoop();
    }
    _runConfettiLoop() {
      const ctx = this._canvasEl.getContext('2d');
      const dpr = this._dpr || 1;
      const frame = () => {
        ctx.clearRect(0, 0, this._canvasEl.width, this._canvasEl.height);
        ctx.save();
        ctx.scale(dpr, dpr);
        for (let i = this._particles.length - 1; i >= 0; i--) {
          const p = this._particles[i];
          p.x += p.vx + Math.sin(p.wobble) * 0.9;
          p.y += p.vy;
          p.vy += 0.32;
          p.vx *= 0.985;
          p.rot += p.vRot;
          p.wobble += p.wSpeed;
          p.opacity -= p.decay;
          if (p.opacity <= 0 || p.y > window.innerHeight + 40) {
            this._particles.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.opacity);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.shape === 'star') {
            this._drawStar(ctx, p.size * 0.65);
          } else {
            ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
          }
          ctx.restore();
        }
        ctx.restore();
        if (this._particles.length > 0) {
          this._confettiRafId = requestAnimationFrame(frame);
        } else {
          ctx.clearRect(0, 0, this._canvasEl.width, this._canvasEl.height);
          this._confettiRafId = null;
        }
      };
      this._confettiRafId = requestAnimationFrame(frame);
    }
    _drawStar(ctx, r) {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const m = a + Math.PI / 4;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.lineTo(Math.cos(m) * (r * 0.38), Math.sin(m) * (r * 0.38));
      }
      ctx.closePath();
      ctx.fill();
    }
    _render() {
      const style = document.createElement('style');
      style.textContent = STYLES;
      const tpl = document.createElement('div');
      tpl.innerHTML = HTML;
      this.shadowRoot.innerHTML = '';
      this.shadowRoot.appendChild(style);
      while (tpl.firstChild) this.shadowRoot.appendChild(tpl.firstChild);
      const q = (s) => this.shadowRoot.querySelector(s);
      this._canvasEl = q('.confetti-canvas');
      this._bubbleEl = q('.speech-bubble');
      this._badgeEl = q('.bubble-badge');
      this._messageEl = q('.bubble-message');
      this._closeBtn = q('.bubble-close');
      this._meterEl = q('.shipping-meter');
      this._meterFillEl = q('.shipping-meter-fill');
      this._tier1Tag = q('.tier-1-tag');
      this._tier2Tag = q('.tier-2-tag');
      this._tier3Tag = q('.tier-3-tag');
      this._exitCtaContainer = q('.exit-cta-container');
      this._exitCtaBtn = q('.exit-cta-btn');
      this._stageEl = q('.mascot-stage');
      this._orbBodyEl = q('.orb-body-base');
      this._faceGroup = q('.face-group');
      this._pupilGroups = this.shadowRoot.querySelectorAll('.pupils-track');
      this._brandingEl = q('.branding-footer');
      this._brandNameEl = q('.brand-name');
      this._closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.hideSpeechBubble();
      });
      this._exitCtaBtn.addEventListener('click', (e) => {
        this._syncCheckoutDiscounts(this.exitDiscountCode);
        this._firePixelEvent('MascotDiscountClaimed', {
          code: this.exitDiscountCode,
          value: this._cartTotalDollars,
          currency: 'USD'
        });
        MascotAnalytics.record('exitOffersConverted', 1);
        MascotAnalytics.record('attributedRevenue', this._cartTotalDollars);
        this._sendTelemetry('exit_intent', { code: this.exitDiscountCode, revenue: this._cartTotalDollars });
        const evt = new CustomEvent('mascot:exit_intent_converted', {
          detail: { code: this.exitDiscountCode, cartTotal: this._cartTotalDollars },
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        const notCancelled = this.dispatchEvent(evt);
        if (!notCancelled) {
          e.preventDefault();
        }
      });
      this._stageEl.addEventListener('click', () => {
        MascotAnalytics.record('interactions', 1);
        this._sendTelemetry('interaction');
        const status = this._calculateTierStatus();
        if (status.isAllUnlocked) this.celebrate(`All Rewards Unlocked! You're a VIP! 👑🎉`);
        else this.nudge(this._getShippingMessage());
      });
      this._stageEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this._stageEl.click();
        }
      });
      this._isRendered = true;
    }
    _firePixelEvent(eventName, payload = {}) {
      try {
        if (typeof window.fbq === 'function') {
          window.fbq('trackCustom', eventName, payload);
        }
        if (window.ttq && typeof window.ttq.track === 'function') {
          window.ttq.track(eventName, payload);
        }
        if (typeof window.gtag === 'function') {
          window.gtag('event', eventName, payload);
        }
      } catch (_) {}
    }
    _syncAttributes() {
      this.style.setProperty('--mascot-offset-x', `${this.offsetX}px`);
      this.style.setProperty('--mascot-offset-y', `${this.offsetY}px`);
      this.setAttribute('persona', this.persona);
      const p = this.persona;
      ['orb','pet','boba','ghost','dragon'].forEach(k => {
        const el = this.shadowRoot && this.shadowRoot.querySelector(`.persona-${k}`);
        if (el) el.style.display = (p === k) ? '' : 'none';
      });
      if (!this._brandingEl || !this._brandNameEl) return;
      this._brandNameEl.textContent = this.appName;
      this._brandingEl.setAttribute('href', this.brandUrl);
      this._brandingEl.classList.toggle('hidden', !this.showBranding);
    }
    _updateBodyGradient(state) {
      if (!this._orbBodyEl) return;
      const map = { IDLE: 'url(#orbGradIdle)', CELEBRATE: 'url(#orbGradCelebrate)', SAD: 'url(#orbGradSad)', NUDGE: 'url(#orbGradNudge)' };
      this._orbBodyEl.setAttribute('fill', map[state] || map.IDLE);
    }
    _defaultBadge(state) {
      return state === STATES.CELEBRATE ? 'Milestone Goal' : (state === STATES.SAD ? 'Cart Update' : (state === STATES.NUDGE ? 'Friendly Nudge' : 'Store Companion'));
    }
    _sendTelemetry(type, payload = {}) {
      try {
        const s = typeof window !== 'undefined' && window.Shopify && window.Shopify.shop;
        const body = JSON.stringify({ type, cohort: this._cohort || 'variant_a', shop: s || 'demo-store.myshopify.com', timestamp: Date.now(), ...payload });
        if (s && navigator.sendBeacon) navigator.sendBeacon('/apps/pulse-mascot/telemetry', body);
        else if (typeof window !== 'undefined' && window.fetch) window.fetch('/api/telemetry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
      } catch (_) {}
    }
  }
  if (!customElements.get('store-mascot')) {
    customElements.define('store-mascot', StoreMascot);
  }
})();