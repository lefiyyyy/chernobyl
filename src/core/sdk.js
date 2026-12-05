// CrazyGames SDK v3 wrapper — safe in every environment (crazygames / local / disabled / offline)
const SAVE_PREFIX = 'chez_';
let sdk = null;
let gameplayOn = false;
const muteListeners = [];

export const SDK = {
  env: 'none',
  ready: false,
  muted: false,
  device: 'desktop',
  locale: 'en-US',

  async init() {
    try {
      const w = window.CrazyGames;
      if (w && w.SDK) {
        await Promise.race([w.SDK.init(), new Promise((_, rej) => setTimeout(() => rej(new Error('sdk timeout')), 6000))]);
        sdk = w.SDK;
        this.env = sdk.environment || 'disabled';
        if (this.env === 'disabled') { sdk = null; }
      }
    } catch (e) { console.warn('[SDK] init failed, continuing without SDK', e); sdk = null; }
    if (sdk) {
      this.ready = true;
      try {
        const si = sdk.user && sdk.user.systemInfo;
        if (si) {
          if (si.device && si.device.type) this.device = si.device.type; // desktop | tablet | mobile
          if (si.locale) this.locale = si.locale;
        }
      } catch (e) {}
      try {
        const st = sdk.game.settings;
        this.muted = !!(st && st.muteAudio);
        sdk.game.addSettingsChangeListener((s) => {
          this.muted = !!(s && s.muteAudio);
          muteListeners.forEach((f) => f(this.muted));
        });
      } catch (e) {}
    } else {
      // fallback device detection (UA based, not touch based — laptops with touchscreens stay desktop)
      const ua = navigator.userAgent || '';
      const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
      if (/iPad|Tablet/i.test(ua) || iPadOS) this.device = 'tablet';
      else if (/Android|iPhone|iPod|Mobile|IEMobile|Opera Mini/i.test(ua)) this.device = 'mobile';
      const q = new URLSearchParams(location.search);
      if (q.get('mobile') === '1') this.device = 'mobile';
      if (q.get('muteAudio') === 'true') this.muted = true;
    }
    return this;
  },
  get isTouch() { return this.device === 'mobile' || this.device === 'tablet'; },
  onMuteChange(f) { muteListeners.push(f); },
  loadingStart() { try { sdk && sdk.game.loadingStart(); } catch (e) {} },
  loadingStop() { try { sdk && sdk.game.loadingStop(); } catch (e) {} },
  gameplayStart() {
    if (gameplayOn) return; gameplayOn = true;
    try { sdk && sdk.game.gameplayStart(); } catch (e) {}
  },
  gameplayStop() {
    if (!gameplayOn) return; gameplayOn = false;
    try { sdk && sdk.game.gameplayStop(); } catch (e) {}
  },
  happytime() { try { sdk && sdk.game.happytime(); } catch (e) {} },
  getItem(k) {
    try { if (sdk && sdk.data) { const v = sdk.data.getItem(SAVE_PREFIX + k); if (v != null) return v; } } catch (e) {}
    try { return localStorage.getItem(SAVE_PREFIX + k); } catch (e) { return null; }
  },
  setItem(k, v) {
    try { if (sdk && sdk.data) { sdk.data.setItem(SAVE_PREFIX + k, v); return; } } catch (e) {}
    try { localStorage.setItem(SAVE_PREFIX + k, v); } catch (e) {}
  },
  removeItem(k) {
    try { if (sdk && sdk.data) sdk.data.removeItem(SAVE_PREFIX + k); } catch (e) {}
    try { localStorage.removeItem(SAVE_PREFIX + k); } catch (e) {}
  },
};
