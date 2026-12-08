/* ============================================================================
 *  Addis Taxi Rush · ታክሲ  —  TikTok LIVE interactive minibus game (Phaser 3)
 *  Logical canvas 1080x1920 (9:16). Everything is procedurally drawn: no image
 *  or audio assets are required. Events arrive from server.js over WebSocket,
 *  or from the keyboard simulator (keys 1-9, 0, D, M, Shift+R).
 *  URL options: ?debug=1  ?fps=30  ?canvas=1  ?mute=1  ?ws=ws://host:8080
 * ==========================================================================*/
'use strict';
(() => {
  const W = 1080, H = 1920;
  const QS = new URLSearchParams(location.search);

  // ------------------------------------------------------------ Balance ----
  const CONFIG = {
    commentCooldownMs: 8000,   // per-user command cooldown (client side)
    queueMax: 40,              // roadside queue cap; extra riders are turned away
    boardInterval: 0.35,       // seconds between two boardings
    baseFare: 10,              // ETB per leg (x seat mult x hype/turbo/contract)
    destBonus: 20,             // ETB bonus for riding to your chosen stop
    weyalaCut: 0.10,           // Weyala earns this share of every fare collected
    giftPointsPerDiamond: 5,
    followBonus: 50,
    likePower: 0.6,            // hype per like (100 = TURBO)
    hypeDecay: 3,              // hype lost per second
    turboSeconds: 10,
    baseSpeed: 260,            // road scroll px/s
    legSeconds: 22,            // seconds per stop-to-stop leg at base speed
    stopSeconds: 3.5,
    maxLegs: 8,                // safety: riders leave after this many stops
    trafikSeconds: 12,
    trafikBaseLikes: 40, trafikLikesPerTerf: 25, trafikFinePerTerf: 25,
    contractSeconds: 45, contractExtend: 30, contractMax: 120,
    weyalaGifts: ['hand hearts', 'perfume', 'hat and mustache'], // dedicated "claim the door" gifts
    maxAvatarTextures: 90,
    maxEventsPerFrame: 10,
  };

  const FONT = '"Fredoka", "Noto Sans Ethiopic", Kefa, "Arial Rounded MT Bold", Arial, sans-serif';
  const STOPS = [
    { id: 'bole', en: 'Bole', am: 'ቦሌ', color: 0x42a5f5 },
    { id: 'megenagna', en: 'Megenagna', am: 'መገናኛ', color: 0x66bb6a },
    { id: 'gibi', en: 'Gibi', am: 'ግቢ', color: 0xffa726 },
    { id: 'piassa', en: 'Piassa', am: 'ፒያሳ', color: 0xef5350 },
  ];
  const CALLOUTS = ['መገናኛ! Megenagna!', 'ቦሌ! Bole!', 'ፒያሳ! Piassa!', 'ወረዳ! Wereda!', 'ግቢ! Gibi!',
    'ጠጋ በሉ! Squeeze in!', 'ወራጅ አለ? Anyone off?', 'ሂሳብ! Fare please!'];

  // Minibus geometry (bus-relative coordinates, front of the bus is up)
  const BUS_X = 530, BUS_Y = 960, BUS_W = 500, BUS_H = 1220;
  const DOOR = { x: 240, y: -230 };
  const SEAT_DEFS = [
    { id: 'F1', type: 'front', x: 0, y: -420 }, { id: 'F2', type: 'front', x: 150, y: -420 },
    { id: 'BAT', type: 'battery', x: -70, y: -250 },
    { id: 'R1A', type: 'standard', x: -165, y: -70 }, { id: 'R1B', type: 'standard', x: -50, y: -70 }, { id: 'R1T', type: 'terf', x: 85, y: -60 },
    { id: 'R2A', type: 'standard', x: -165, y: 125 }, { id: 'R2B', type: 'standard', x: -50, y: 125 }, { id: 'R2T', type: 'terf', x: 85, y: 135 },
    { id: 'R3A', type: 'standard', x: -165, y: 320 }, { id: 'R3B', type: 'standard', x: -50, y: 320 }, { id: 'R3T', type: 'terf', x: 85, y: 330 },
    { id: 'BK1', type: 'standard', x: -150, y: 500, sx: -180 }, { id: 'BK2', type: 'standard', x: 0, y: 500, sx: -60 },
    { id: 'BK3', type: 'standard', x: 150, y: 500, sx: 60 }, { id: 'BKT', type: 'terf', x: 180, y: 500, hidden: true },
  ];
  const STANDARD_IDS = ['R1A', 'R1B', 'R2A', 'R2B', 'R3A', 'R3B', 'BK1', 'BK2', 'BK3'];
  const TERF_IDS = ['R1T', 'R2T', 'R3T', 'BKT'];
  const ORDER_COMMENT = [...STANDARD_IDS, 'BAT', 'F1', 'F2', ...TERF_IDS]; // standard first, Terf last
  const ORDER_GIFT = ['F1', 'F2', ...STANDARD_IDS, 'BAT', ...TERF_IDS];    // gifters go VIP first
  const SEAT_STYLE = {
    front: { mult: 1.5, ring: 0xffd54f, ph: 'VIP\nx1.5' },
    battery: { mult: 1.3, ring: 0x00e5ff, ph: '🔋\nx1.3' },
    standard: { mult: 1.0, ring: 0xffffff, ph: '' },
    terf: { mult: 1.0, ring: 0xff7043, ph: 'ትርፍ' },
  };

  const SIM_NAMES = ['abebe_b', 'selam.t', 'kidus_k', 'hanna_addis', 'dawit_d', 'meron.m', 'yonas_y', 'tigist_t',
    'biniam_b', 'liya.l', 'nahom_n', 'saba.s', 'eyob_e', 'ruth.r', 'henok_h', 'mahi_m', 'fikru_f', 'betty.b'];

  // ------------------------------------------------------------ Helpers ----
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  const trunc = (s, n) => { const a = [...String(s)]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const style = (size, color = '#ffffff', extra = {}) => ({
    fontFamily: FONT, fontSize: size + 'px', fontStyle: 'bold', color,
    stroke: '#0b1220', strokeThickness: Math.max(3, Math.round(size / 7)), align: 'center', ...extra,
  });
  const hashColor = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return [0x1e88e5, 0x43a047, 0xf4511e, 0x8e24aa, 0x00897b, 0xc0ca33, 0xe53935, 0x3949ab, 0x6d4c41, 0x00acc1][h % 10]; };

  // ------------------------------------------------ Web Audio synthesizer ----
  class Sfx {
    constructor() { this.ctx = null; this.muted = QS.get('mute') === '1'; this.lastCoin = 0; }
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, len);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.startEngine();
    }
    resume() { this.init(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
    get ok() { return this.ctx && this.ctx.state === 'running' && !this.muted; }
    toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.5; return this.muted; }
    tone(type, f0, f1, dur, vol, delay = 0) {
      if (!this.ok) return;
      const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
    }
    noise(dur, freq, vol, delay = 0, type = 'lowpass', freqEnd) {
      if (!this.ok) return;
      const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      s.buffer = this.noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t);
      if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
    }
    horn() { for (const d of [0, 0.24]) { this.tone('square', 392, 392, 0.17, 0.11, d); this.tone('square', 494, 494, 0.17, 0.09, d); } }
    coin() { const n = performance.now(); if (n - this.lastCoin < 70) return; this.lastCoin = n; this.tone('sine', 988, 988, 0.08, 0.13); this.tone('sine', 1319, 1319, 0.2, 0.13, 0.07); }
    pop() { this.tone('sine', 480, 920, 0.12, 0.14); }
    bump() { this.noise(0.18, 200, 0.45); this.tone('sine', 95, 45, 0.22, 0.3); }
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.17, i * 0.12)); this.tone('triangle', 1047, 1047, 0.6, 0.17, 0.5); this.tone('triangle', 1319, 1319, 0.6, 0.12, 0.5); }
    whoosh() { this.noise(0.7, 300, 0.35, 0, 'bandpass', 3000); }
    fail() { this.tone('sawtooth', 330, 110, 0.55, 0.11); this.tone('sawtooth', 247, 82, 0.6, 0.08, 0.15); }
    whistle() {
      if (!this.ok) return;
      for (const d of [0, 0.42]) {
        const t = this.ctx.currentTime + d, o = this.ctx.createOscillator(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(), g = this.ctx.createGain();
        o.type = 'sine'; o.frequency.value = 2750; lfo.frequency.value = 32; lg.gain.value = 160;
        lfo.connect(lg); lg.connect(o.frequency);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.setValueAtTime(0.12, t + 0.26); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        o.connect(g); g.connect(this.master); o.start(t); lfo.start(t); o.stop(t + 0.4); lfo.stop(t + 0.4);
      }
    }
    startEngine() {
      const o = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = 40; o2.type = 'square'; o2.frequency.value = 20;
      f.type = 'lowpass'; f.frequency.value = 240; g.gain.value = 0.02;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(this.master); o.start(); o2.start();
      this.eng = { o, o2, g };
    }
    setEngine(x) {
      if (!this.eng || !this.ctx) return;
      const t = this.ctx.currentTime;
      this.eng.o.frequency.setTargetAtTime(38 + x * 60, t, 0.3);
      this.eng.o2.frequency.setTargetAtTime(19 + x * 30, t, 0.3);
      this.eng.g.gain.setTargetAtTime(0.018 + x * 0.025, t, 0.3);
    }
  }
  const sfx = new Sfx();

  // -------------------------------------------------- WebSocket client ----
  function connectWS(onMsg, onState) {
    const url = QS.get('ws') || `ws://${location.hostname || 'localhost'}:8080`;
    let delay = 1000;
    const open = () => {
      let ws;
      try { ws = new WebSocket(url); } catch { setTimeout(open, delay); return; }
      ws.onopen = () => { delay = 1000; onState('open'); };
      ws.onmessage = e => { try { onMsg(JSON.parse(e.data)); } catch { /* ignore bad frames */ } };
      ws.onclose = () => { onState('closed'); setTimeout(open, delay); delay = Math.min(delay * 2, 15000); };
      ws.onerror = () => {};
    };
    open();
  }

  // ===================================================================== //
  class TaxiScene extends Phaser.Scene {
    constructor() { super('taxi'); }

    create() {
      this.t = 0;
      this.users = new Map();
      this.seats = SEAT_DEFS.map(d => ({ ...d, cx: d.x, occupant: null }));
      this.seatById = Object.fromEntries(this.seats.map(s => [s.id, s]));
      this.queue = [];
      this.weyala = null;
      this.bank = 0;
      this.hype = 0; this.turboT = 0;
      this.contractT = 0; this.contractUser = null;
      this.trafik = null; this.trafikPending = []; this.terfBlockT = 0;
      this.speed = 0; this.legProgress = 0; this.stopIdx = 0; this.dir = 1; this.stopT = 0;
      this.inbox = []; this.eventLog = []; this.evCount = 0; this.evRate = 0;
      this.timers = { board: 0, callout: 4, hud: 0, lb: 0, save: 10, dbg: 0, prune: 30, eng: 0, hazard: 9, traffic: 2, rate: 1, hint: 10 };
      this.bounce = { y: 0 };
      this.wsState = 'connecting'; this.serverStatus = null;
      this.simCounter = 0;
      this.avatarSeen = new Map();

      this.loadSave();
      this.genTextures();
      this.buildRoad();
      this.buildBus();
      this.buildQueueUI();
      this.buildHUD();
      this.buildFx();
      this.buildInput();

      connectWS(msg => this.onServer(msg), st => { this.wsState = st; });
      this.renderAllSeats(); this.renderWeyala(); this.refreshQueue(); this.updateLeaderboard();
      this.banner('ADDIS TAXI RUSH', 'Comment !taxi to ride · ታክሲ ይያዙ', 0x1565c0, 2600);
      window.__taxi = this;
    }

    // ================================================== Texture factory ====
    gfx(key, w, h, draw) { const g = this.make.graphics({ x: 0, y: 0, add: false }); draw(g); g.generateTexture(key, w, h); g.destroy(); }

    genTextures() {
      // Road (tiles vertically every 512px). Yellow/black curbs as seen all over Addis.
      this.gfx('road', W, 512, g => {
        g.fillStyle(0x8f8f8f).fillRect(0, 0, 96, 512);
        g.lineStyle(2, 0x7b7b7b); for (let y = 0; y < 512; y += 64) g.lineBetween(0, y, 86, y);
        g.fillStyle(0x3a3d42).fillRect(96, 0, 708, 512);
        for (let i = 0; i < 520; i++) g.fillStyle(Math.random() > 0.5 ? 0x45484e : 0x2f3236).fillRect(rand(96, 800), rand(0, 509), 3, 3);
        g.fillStyle(0xcbbfab).fillRect(814, 0, 266, 512);
        g.lineStyle(2, 0xb5a891);
        for (let y = 0; y <= 512; y += 64) g.lineBetween(814, y, W, y);
        for (let x = 878; x < W; x += 64) g.lineBetween(x, 0, x, 512);
        for (let y = 0; y < 512; y += 64) { const c = (y / 64) % 2 ? 0x161616 : 0xfdd835; g.fillStyle(c).fillRect(86, y, 12, 64).fillRect(800, y, 14, 64); }
        g.fillStyle(0xeeeeee, 0.75).fillRect(108, 0, 5, 512).fillRect(788, 0, 5, 512);
        for (let y = 0; y < 512; y += 256) g.fillStyle(0xffffff, 0.9).fillRect(268, y + 30, 8, 150);
      });
      this.gfx('speedlines', W, 512, g => { for (let i = 0; i < 46; i++) g.fillStyle(0xffffff, rand(0.15, 0.5)).fillRect(rand(0, W), rand(0, 400), 3, rand(60, 180)); });
      this.gfx('tree', 150, 150, g => {
        g.fillStyle(0x000000, 0.22).fillCircle(84, 84, 62);
        g.fillStyle(0x2e7d32).fillCircle(75, 75, 60);
        g.fillStyle(0x388e3c).fillCircle(55, 60, 30).fillCircle(95, 62, 28).fillCircle(78, 98, 30);
        g.fillStyle(0x4caf50, 0.8).fillCircle(60, 52, 14).fillCircle(98, 56, 12).fillCircle(80, 92, 13);
      });
      [[0x1e88e5, 0x1565c0], [0xe53935, 0xb71c1c], [0x43a047, 0x2e7d32]].forEach(([c, d], i) => this.gfx('kiosk' + i, 140, 120, g => {
        g.fillStyle(0x000000, 0.25).fillRect(8, 8, 132, 112);
        g.fillStyle(c).fillRect(0, 0, 132, 112);
        g.lineStyle(3, d); for (let x = 8; x < 132; x += 12) g.lineBetween(x, 0, x, 112);
        g.fillStyle(0xfdd835).fillRect(0, 50, 132, 10);
      }));
      this.gfx('lada', 124, 224, g => {
        g.fillStyle(0x000000, 0.25).fillRoundedRect(8, 8, 116, 216, 26);
        g.fillStyle(0x1565c0).fillRoundedRect(2, 2, 116, 216, 26);
        g.fillStyle(0xffffff).fillRoundedRect(16, 70, 88, 100, 14);
        g.fillStyle(0x263238).fillRoundedRect(18, 44, 84, 28, 8).fillRoundedRect(22, 172, 76, 22, 8);
        g.fillStyle(0xfff59d).fillRect(12, 4, 22, 8).fillRect(86, 4, 22, 8);
      });
      this.gfx('bajaj', 96, 156, g => {
        g.fillStyle(0x000000, 0.25).fillRoundedRect(14, 24, 74, 128, 26);
        g.fillStyle(0x1e88e5).fillRoundedRect(10, 18, 74, 128, 26);
        g.fillStyle(0x212121).fillRoundedRect(15, 42, 64, 92, 16);
        g.fillStyle(0x111111).fillRect(41, 2, 12, 20);
      });
      this.gfx('truck', 154, 326, g => {
        g.fillStyle(0x000000, 0.25).fillRoundedRect(10, 10, 144, 316, 16);
        g.fillStyle(0x2e7d32).fillRoundedRect(4, 4, 140, 84, 18);
        g.fillStyle(0x263238).fillRect(16, 16, 116, 22);
        g.fillStyle(0xf9a825).fillRect(8, 92, 132, 228);
        g.lineStyle(4, 0xf57f17); for (let y = 110; y < 320; y += 26) g.lineBetween(8, y, 140, y);
      });
      this.gfx('pothole', 150, 84, g => {
        g.fillStyle(0x55585e).fillEllipse(75, 42, 146, 78);
        g.fillStyle(0x1f2124).fillEllipse(72, 44, 118, 56);
        g.fillStyle(0x121315).fillEllipse(68, 46, 70, 30);
      });
      this.gfx('sbump', 440, 44, g => {
        g.fillStyle(0x000000, 0.3).fillRoundedRect(0, 8, 440, 36, 14);
        for (let x = 0; x < 440; x += 40) g.fillStyle((x / 40) % 2 ? 0x161616 : 0xfdd835).fillRect(x, 0, 40, 36);
      });
      this.gfx('police', 130, 130, g => {
        g.fillStyle(0x000000, 0.25).fillEllipse(70, 78, 116, 64);
        g.fillStyle(0x1a237e).fillEllipse(65, 72, 112, 62);
        g.fillStyle(0xc6ff00).fillRect(20, 62, 90, 10);
        g.fillStyle(0xffffff).fillCircle(10, 74, 11).fillCircle(118, 28, 12);
        g.fillStyle(0x1a237e).fillRoundedRect(96, 30, 20, 44, 8);
        g.fillStyle(0xffffff).fillCircle(65, 60, 28);
        g.fillStyle(0x0d1442).fillEllipse(65, 40, 46, 16);
        g.fillStyle(0xfdd835).fillCircle(65, 60, 6);
      });
      this.gfx('cone', 54, 54, g => { g.fillStyle(0xff6d00).fillCircle(27, 27, 25); g.fillStyle(0xffffff).fillCircle(27, 27, 15); g.fillStyle(0xff6d00).fillCircle(27, 27, 8); });
      this.gfx('dot', 16, 16, g => g.fillStyle(0xffffff).fillCircle(8, 8, 8));
      this.gfx('confetti', 14, 8, g => g.fillStyle(0xffffff).fillRect(0, 0, 14, 8));
      this.gfx('smoke', 40, 40, g => { for (let r = 20; r > 2; r -= 3) g.fillStyle(0xffffff, 0.12).fillCircle(20, 20, r); });
      this.gfx('coin', 30, 30, g => { g.fillStyle(0xff8f00).fillCircle(15, 15, 15); g.fillStyle(0xffc107).fillCircle(15, 15, 12); g.fillStyle(0xffe082).fillCircle(12, 12, 5); });
      this.gfx('heart', 32, 30, g => { g.fillStyle(0xffffff).fillCircle(9, 10, 9).fillCircle(23, 10, 9).fillTriangle(1, 13, 31, 13, 16, 29); });
      this.gfx('ring', 112, 112, g => { g.lineStyle(8, 0xffffff).strokeCircle(56, 56, 50); });
      this.gfx('ringDash', 112, 112, g => {
        g.lineStyle(5, 0xffffff, 0.9);
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.beginPath(); g.arc(56, 56, 48, a, a + 0.22); g.strokePath(); }
      });
      this.drawBusTexture('bus', false);
      this.drawBusTexture('busGold', true);
      this.makeHostAvatar();
    }

    // Top-down cut-away Addis minibus: blue & white body, maroon patterned seats.
    drawBusTexture(key, gold) {
      const P = gold
        ? { body: 0xffa000, trim: 0xffe082, stripe: 0xff6f00, glass: 0xfff59d }
        : { body: 0x1565c0, trim: 0xf5f7fa, stripe: 0x1e88e5, glass: 0x4fc3f7 };
      const ox = 30, oy = 10, w = BUS_W, h = BUS_H, cx = ox + w / 2, cy = oy + h / 2;
      this.gfx(key, w + 60, h + 20, g => {
        g.fillStyle(0x111111);
        for (const wy of [180, 960]) { g.fillRoundedRect(ox - 12, oy + wy, 28, 124, 8); g.fillRoundedRect(ox + w - 16, oy + wy, 28, 124, 8); }
        g.fillStyle(0x212121).fillRoundedRect(ox - 28, oy + 140, 32, 46, 8).fillRoundedRect(ox + w - 4, oy + 140, 32, 46, 8);
        g.fillStyle(P.body).fillRoundedRect(ox, oy, w, h, { tl: 110, tr: 110, bl: 40, br: 40 });
        g.fillStyle(P.trim).fillRoundedRect(ox + 8, oy + 8, w - 16, h - 16, { tl: 102, tr: 102, bl: 34, br: 34 });
        g.fillStyle(P.stripe).fillRect(ox + 10, oy + 300, 7, 820).fillRect(ox + w - 17, oy + 300, 7, 820);
        g.fillStyle(P.glass).fillRoundedRect(ox + 40, oy + 26, w - 80, 94, { tl: 44, tr: 44, bl: 10, br: 10 });
        g.fillStyle(0xffffff, 0.35).fillTriangle(ox + 90, oy + 40, ox + 180, oy + 40, ox + 80, oy + 110);
        g.fillStyle(0xfff9c4).fillRoundedRect(ox + 30, oy + 2, 64, 12, 6).fillRoundedRect(ox + w - 94, oy + 2, 64, 12, 6);
        g.fillStyle(0x263238).fillRect(ox + 26, oy + 120, w - 52, 42);
        // floor + rubber ridges
        g.fillStyle(0x455a64).fillRect(ox + 26, oy + 162, w - 52, h - 232);
        g.lineStyle(2, 0x546e7a, 0.7); for (let y = oy + 175; y < oy + h - 72; y += 22) g.lineBetween(ox + 30, y, ox + w - 30, y);
        // sliding door opening on the right + rail + slid-back panel
        g.fillStyle(0x37474f).fillRect(ox + w - 26, cy - 345, 26, 230);
        g.fillStyle(0x90a4ae).fillRect(ox + w - 2, cy - 352, 6, 480);
        g.fillStyle(P.body).fillRect(ox + w + 4, cy - 112, 14, 232);
        // rear
        g.fillStyle(P.glass).fillRoundedRect(ox + 60, oy + h - 62, w - 120, 36, 10);
        g.fillStyle(0xe53935).fillRect(ox + 14, oy + h - 58, 26, 40).fillRect(ox + w - 40, oy + h - 58, 26, 40);
        // seats
        const seat = (bx, by, sw, sh, base = 0x8e1b2c, pat = 0xb71c3c, back = 0x5d0f1c) => {
          const x = cx + bx - sw / 2, y = cy + by - sh / 2;
          g.fillStyle(0x000000, 0.3).fillRoundedRect(x + 4, y + 6, sw, sh, 14);
          g.fillStyle(base).fillRoundedRect(x, y, sw, sh, 14);
          g.fillStyle(pat, 0.9); for (let px = x + 14; px < x + sw - 10; px += 26) for (let py = y + 14; py < y + sh - 26; py += 24) g.fillTriangle(px, py + 6, px + 6, py, px + 12, py + 6);
          g.fillStyle(back).fillRoundedRect(x - 4, y + sh - 20, sw + 8, 24, 10);
        };
        seat(-150, -410, 124, 112);              // driver
        seat(75, -410, 280, 112);                // front bench (2 VIP)
        // battery box + tricolor pillow
        g.fillStyle(0x000000, 0.3).fillRoundedRect(cx - 155 + 5, cy - 295 + 6, 170, 92, 12);
        g.fillStyle(0x78909c).fillRoundedRect(cx - 155, cy - 295, 170, 92, 12);
        g.lineStyle(3, 0x607d8b); for (let x = cx - 145; x < cx + 10; x += 16) g.lineBetween(x, cy - 290, x, cy - 208);
        g.fillStyle(0x2e7d32).fillRoundedRect(cx - 130, cy - 284, 120, 24, { tl: 12, tr: 12, bl: 0, br: 0 });
        g.fillStyle(0xfdd835).fillRect(cx - 130, cy - 260, 120, 22);
        g.fillStyle(0xd32f2f).fillRoundedRect(cx - 130, cy - 238, 120, 24, { tl: 0, tr: 0, bl: 12, br: 12 });
        for (const ry of [-70, 125, 320]) {
          seat(-107, ry, 240, 112);
          seat(85, ry + 8, 92, 86, 0xbf360c, 0xff8a65, 0x8d2a09); // fold-down Terf jump seat
        }
        seat(0, 500, 462, 116);                  // back bench
        // steering wheel + gear stick
        g.lineStyle(7, 0x212121).strokeCircle(cx - 150, cy - 494, 30);
        g.lineBetween(cx - 180, cy - 494, cx - 120, cy - 494).lineBetween(cx - 150, cy - 494, cx - 150, cy - 466);
        g.fillStyle(0x111111).fillCircle(cx - 76, cy - 472, 9);
      });
    }

    // Driver avatar: public/host.png if present, else a drawn driver badge.
    makeHostAvatar() {
      const tex = this.textures.createCanvas('drv_host', 128, 128), ctx = tex.getContext();
      ctx.fillStyle = '#0d47a1'; ctx.beginPath(); ctx.arc(64, 64, 64, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6d4c41'; ctx.beginPath(); ctx.arc(64, 70, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(38, 58, 52, 12); // sunglasses
      ctx.fillStyle = '#fafafa'; ctx.fillRect(30, 30, 68, 16); ctx.fillRect(24, 42, 80, 8); // cap
      tex.refresh();
      if (location.protocol === 'file:') return;
      const img = new Image();
      img.onload = () => this.paintCircle(tex, img);
      img.src = 'host.png';
    }

    // ================================================== Avatars ============
    paintCircle(tex, img) {
      const ctx = tex.getContext(), s = 128;
      ctx.clearRect(0, 0, s, s);
      ctx.save(); ctx.beginPath(); ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
      const iw = img.naturalWidth || s, ih = img.naturalHeight || s, k = Math.max(s / iw, s / ih);
      ctx.drawImage(img, (s - iw * k) / 2, (s - ih * k) / 2, iw * k, ih * k);
      ctx.restore();
      tex.refresh();
    }

    avatarKey(user) {
      const key = 'av_' + String(user.id).replace(/[^\w.-]/g, '_');
      this.avatarSeen.set(key, this.t);
      if (this.textures.exists(key)) return key;
      // 1) instant fallback: colored circle with initials
      const tex = this.textures.createCanvas(key, 128, 128), ctx = tex.getContext();
      ctx.fillStyle = hex(hashColor(user.id)); ctx.beginPath(); ctx.arc(64, 64, 64, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `bold 54px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText([...String(user.name || '?').replace(/^[@_.]+/, '')].slice(0, 2).join('').toUpperCase(), 64, 68);
      tex.refresh();
      // 2) real TikTok picture (proxied → same-origin, so the WebGL texture is never tainted)
      const url = user.avatar;
      if (url && location.protocol !== 'file:') {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => { if (this.textures.exists(key)) this.paintCircle(tex, img); };
        img.onerror = () => {}; // keep fallback
        img.src = /^https?:/i.test(url) ? '/avatar?u=' + encodeURIComponent(url) : url;
      }
      return key;
    }

    pruneAvatars() {
      const keys = [...this.avatarSeen.keys()];
      if (keys.length <= CONFIG.maxAvatarTextures) return;
      const active = new Set();
      const mark = u => u && active.add('av_' + String(u.id).replace(/[^\w.-]/g, '_'));
      this.seats.forEach(s => s.occupant && mark(s.occupant.user));
      this.queue.forEach(q => mark(q.user)); mark(this.weyala);
      keys.filter(k => !active.has(k) && this.t - this.avatarSeen.get(k) > 30)
        .sort((a, b) => this.avatarSeen.get(a) - this.avatarSeen.get(b))
        .slice(0, keys.length - CONFIG.maxAvatarTextures)
        .forEach(k => { this.textures.remove(k); this.avatarSeen.delete(k); });
    }

    // ================================================== World ==============
    buildRoad() {
      this.road = this.add.tileSprite(W / 2, H / 2, W, H, 'road').setDepth(0);
      this.props = [];
      for (let i = 0; i < 7; i++) this.props.push(this.add.image(0, 0, 'tree').setDepth(1).setData('side', 'L'));
      for (let i = 0; i < 6; i++) this.props.push(this.add.image(0, 0, 'tree').setDepth(1).setData('side', 'R'));
      for (let i = 0; i < 4; i++) this.props.push(this.add.image(0, 0, 'kiosk0').setDepth(1).setData('side', 'K'));
      this.props.forEach((p, i) => this.placeProp(p, (i % 7) * 300 - 100 + rand(0, 120)));
      this.traffic = []; this.hazards = [];
      this.speedlines = this.add.tileSprite(W / 2, H / 2, W, H, 'speedlines').setDepth(3.5).setAlpha(0);
      this.officer = this.add.image(800, -200, 'police').setDepth(9.5).setVisible(false);
      this.cones = [this.add.image(800, -200, 'cone').setDepth(9.5).setVisible(false), this.add.image(800, -200, 'cone').setDepth(9.5).setVisible(false)];
    }

    placeProp(p, y) {
      const side = p.getData('side');
      if (side === 'L') p.setTexture('tree').setPosition(rand(20, 60), y).setScale(rand(0.8, 1.1)).setAngle(rand(0, 360));
      else if (side === 'R') p.setTexture('tree').setPosition(rand(838, 870), y).setScale(rand(0.7, 0.95)).setAngle(rand(0, 360));
      else p.setTexture('kiosk' + Math.floor(rand(0, 3))).setPosition(rand(1010, 1050), y).setAngle(0).setScale(1);
    }

    buildBus() {
      this.busShadow = this.add.rectangle(BUS_X + 14, BUS_Y + 18, BUS_W, BUS_H, 0x000000, 0.28).setDepth(4);
      this.bus = this.add.container(BUS_X, BUS_Y).setDepth(5);
      this.busImg = this.add.image(0, 0, 'bus');
      this.busGold = this.add.image(0, 0, 'busGold').setAlpha(0);
      this.bus.add([this.busImg, this.busGold]);
      this.bus.add(this.add.text(0, -540, 'ቦሌ ⇄ ፒያሳ', style(30, '#0d47a1', { stroke: '#e3f2fd', strokeThickness: 4 })).setOrigin(0.5));
      this.bus.add(this.add.text(75, -503, '👑 VIP FRONT', style(18, '#ffd54f')).setOrigin(0.5));
      this.bus.add(this.add.text(-188, -250, 'BATTERY', style(16, '#80deea')).setOrigin(0.5).setAngle(-90));
      this.bus.add(this.add.text(DOOR.x - 30, DOOR.y - 135, 'DOOR', style(16, '#b0bec5')).setOrigin(0.5).setAngle(90));

      // driver
      const d = this.seatViewBase(-150, -420, 0x42a5f5);
      d.av.setTexture('drv_host').setDisplaySize(88, 88);
      d.name.setText('ሹፌር DRIVER').setColor('#90caf9');
      d.c.setVisible(true);

      // passenger seats
      for (const s of this.seats) {
        const st = SEAT_STYLE[s.type];
        s.ph = this.add.container(s.x, s.y);
        s.ph.add(this.add.image(0, 0, 'ringDash').setTint(st.ring).setAlpha(0.55).setDisplaySize(92, 92));
        if (st.ph) s.ph.add(this.add.text(0, 0, st.ph, style(s.type === 'terf' ? 26 : 22, hex(st.ring), { strokeThickness: 4 })).setOrigin(0.5));
        this.bus.add(s.ph);
        s.view = this.seatViewBase(s.x, s.y, st.ring);
      }

      // Weyala at the sliding door
      this.wy = this.seatViewBase(DOOR.x, DOOR.y, 0x76ff03, 104);
      this.wy.badge = this.add.text(0, -76, 'ወያላ', style(26, '#b2ff59')).setOrigin(0.5);
      this.wy.cut = this.add.text(0, 92, '', style(18, '#ccff90')).setOrigin(0.5);
      this.wy.c.add([this.wy.badge, this.wy.cut]);
      this.wy.ph = this.add.container(DOOR.x, DOOR.y);
      this.wy.ph.add([
        this.add.image(0, 0, 'ringDash').setTint(0x76ff03).setDisplaySize(104, 104),
        this.add.text(0, 0, '🎁', style(40)).setOrigin(0.5),
        this.add.text(0, -76, 'ወያላ', style(26, '#b2ff59')).setOrigin(0.5),
        this.add.text(0, 76, 'Top gifter\n= Weyala', style(16, '#ccff90')).setOrigin(0.5),
      ]);
      this.bus.add(this.wy.ph);
    }

    seatViewBase(x, y, ringColor, size = 88) {
      const c = this.add.container(x, y).setVisible(false);
      const ring = this.add.image(0, 0, 'ring').setTint(ringColor).setDisplaySize(size + 14, size + 14);
      const av = this.add.image(0, 0, 'drv_host').setDisplaySize(size, size);
      const name = this.add.text(0, size / 2 + 14, '', style(20)).setOrigin(0.5);
      const dest = this.add.text(0, -size / 2 - 14, '', style(18)).setOrigin(0.5);
      const lock = this.add.text(size / 2 - 6, -size / 2 + 6, '🔒', style(24)).setOrigin(0.5).setVisible(false);
      c.add([ring, av, name, dest, lock]);
      this.bus.add(c);
      return { c, ring, av, name, dest, lock, size };
    }

    // ================================================== Queue UI ===========
    buildQueueUI() {
      const g = this.add.graphics().setDepth(9);
      g.fillStyle(0x0b1220, 0.62).fillRoundedRect(822, 350, 246, 1225, 22);
      g.lineStyle(3, 0xfdd835, 0.8).strokeRoundedRect(822, 350, 246, 1225, 22);
      this.add.text(945, 384, '🚏 ፌርማታ', style(30, '#fdd835')).setOrigin(0.5).setDepth(10);
      this.queueTitle = this.add.text(945, 422, 'ROADSIDE · 0', style(20, '#fff59d')).setOrigin(0.5).setDepth(10);
      this.qSlots = [];
      for (let i = 0; i < 8; i++) {
        const y = 510 + i * 128, c = this.add.container(945, y).setDepth(10).setVisible(false);
        const ring = this.add.image(0, 0, 'ring').setDisplaySize(94, 94);
        const av = this.add.image(0, 0, 'drv_host').setDisplaySize(80, 80);
        const name = this.add.text(0, 54, '', style(19)).setOrigin(0.5);
        const wave = this.add.text(48, -30, '👋', style(30)).setOrigin(0.5, 0.9);
        const star = this.add.text(-46, -32, '⭐', style(24)).setOrigin(0.5).setVisible(false);
        c.add([ring, av, name, wave, star]);
        this.qSlots.push({ c, ring, av, name, wave, star, y });
      }
      this.queueMore = this.add.text(945, 1530, '', style(22, '#fff59d')).setOrigin(0.5).setDepth(10);
      this.queueHint = this.add.text(945, 900, 'Comment\n!taxi\nto wave\ndown the\ntaxi 👋', style(28, '#ffffff', { lineSpacing: 6 })).setOrigin(0.5).setDepth(10);
    }

    queueSlotPos(i) { return { x: 945, y: 510 + Math.min(i, 7) * 128 }; }

    refreshQueue() {
      this.qSlots.forEach((s, i) => {
        const q = this.queue[i];
        s.c.setVisible(!!q);
        if (!q) return;
        s.av.setTexture(this.avatarKey(q.user)).setDisplaySize(80, 80);
        s.name.setText(trunc(q.user.name, 9));
        s.ring.setTint(q.priority ? 0xffd54f : 0xffffff);
        s.star.setVisible(!!q.priority);
      });
      const extra = this.queue.length - this.qSlots.length;
      this.queueMore.setText(extra > 0 ? `+${extra} more waiting` : '');
      this.queueTitle.setText(`ROADSIDE · ${this.queue.length}`);
      this.queueHint.setVisible(this.queue.length === 0);
    }

    // ================================================== HUD ================
    buildHUD() {
      const D = 10, g = this.add.graphics().setDepth(D - 1);
      g.fillStyle(0x0b1220, 0.78).fillRoundedRect(12, 12, 1056, 140, 24).fillRoundedRect(12, 162, 1056, 100, 22);
      // route sign (blue & white, like the real windshield boards)
      g.fillStyle(0xffffff).fillRoundedRect(320, 22, 440, 120, 16);
      g.fillStyle(0x1565c0).fillRoundedRect(320, 82, 440, 60, { tl: 0, tr: 0, bl: 16, br: 16 });
      this.add.text(40, 36, 'ታክሲ', style(46, '#fdd835')).setDepth(D);
      this.add.text(40, 94, 'ADDIS TAXI RUSH', style(24, '#ffffff')).setDepth(D);
      this.add.text(540, 52, 'BOLE ↔ PIASSA', style(40, '#0d47a1', { stroke: '#ffffff', strokeThickness: 2 })).setOrigin(0.5).setDepth(D);
      this.nextText = this.add.text(540, 102, '', style(26, '#ffffff', { strokeThickness: 3, stroke: '#0d47a1' })).setOrigin(0.5).setDepth(D);
      this.progBg = this.add.rectangle(340, 132, 400, 8, 0x0d47a1).setOrigin(0, 0.5).setDepth(D);
      this.progFill = this.add.rectangle(340, 132, 400, 8, 0xfdd835).setOrigin(0, 0.5).setDepth(D);
      this.bankText = this.add.text(1050, 40, '💰 0', style(42, '#ffd54f')).setOrigin(1, 0).setDepth(D);
      this.add.text(1050, 96, 'ETB · ብር collected', style(20, '#fff8e1')).setOrigin(1, 0).setDepth(D);
      this.connDot = this.add.circle(30, 140, 6, 0x9e9e9e).setDepth(D);
      this.connText = this.add.text(44, 140, '', style(15, '#cfd8dc', { strokeThickness: 2 })).setOrigin(0, 0.5).setDepth(D);

      // hype / turbo meter
      this.hypeLabel = this.add.text(30, 176, '❤️ WEYALA HYPE', style(26, '#ff80ab')).setDepth(D);
      this.hypeMult = this.add.text(690, 176, 'x1.00', style(26, '#ffffff')).setOrigin(1, 0).setDepth(D);
      this.add.rectangle(30, 232, 660, 30, 0x263238).setOrigin(0, 0.5).setDepth(D);
      this.hypeFill = this.add.rectangle(30, 232, 660, 30, 0xff4081).setOrigin(0, 0.5).setDepth(D).setScale(0, 1);
      this.terfBox = this.add.rectangle(880, 212, 340, 84, 0x263238).setDepth(D).setStrokeStyle(3, 0xff7043);
      this.terfText = this.add.text(880, 192, 'ትርፍ TERF 0/4', style(28, '#ffab91')).setOrigin(0.5).setDepth(D);
      this.seatText = this.add.text(880, 232, '💺 0/16 seats', style(22, '#ffffff')).setOrigin(0.5).setDepth(D);

      // event ribbon (Trafik countdown / Contract timer)
      this.ribbonBg = this.add.rectangle(540, 302, 1056, 54, 0xd50000, 0.92).setDepth(D).setVisible(false);
      this.ribbonText = this.add.text(540, 302, '', style(28)).setOrigin(0.5).setDepth(D).setVisible(false);
      this.escBg = this.add.rectangle(540, 336, 600, 12, 0x263238).setDepth(D).setVisible(false);
      this.escFill = this.add.rectangle(240, 336, 600, 12, 0x00e676).setOrigin(0, 0.5).setDepth(D).setVisible(false);

      // leaderboard
      const lb = this.add.graphics().setDepth(D - 1);
      lb.fillStyle(0x0b1220, 0.72).fillRoundedRect(12, 350, 252, 420, 22);
      lb.lineStyle(3, 0xffd54f, 0.7).strokeRoundedRect(12, 350, 252, 420, 22);
      this.add.text(138, 382, '🏆 TOP RIDERS', style(26, '#ffd54f')).setOrigin(0.5).setDepth(D);
      this.add.text(138, 414, 'by ETB earned', style(16, '#fff8e1')).setOrigin(0.5).setDepth(D);
      this.lbRows = [];
      for (let i = 0; i < 6; i++) {
        const y = 456 + i * 52;
        this.lbRows.push({
          name: this.add.text(26, y, '', style(21, '#ffffff', { align: 'left' })).setOrigin(0, 0.5).setDepth(D),
          score: this.add.text(252, y + 20, '', style(17, '#ffe082', { align: 'right' })).setOrigin(1, 0.5).setDepth(D),
        });
      }

      // how-to-play legend
      const lg = this.add.graphics().setDepth(D - 1);
      lg.fillStyle(0x0b1220, 0.82).fillRoundedRect(12, 1588, 1056, 320, 24);
      lg.lineStyle(3, 0x42a5f5, 0.8).strokeRoundedRect(12, 1588, 1056, 320, 24);
      this.add.text(540, 1614, 'HOW TO PLAY · እንዴት ይጫወታሉ', style(30, '#fdd835')).setOrigin(0.5).setDepth(D);
      this.add.text(540, 1664, '💬 Comment  !taxi  !bole  !piassa  !megenagna  !gibi  → board', style(27, '#ffffff')).setOrigin(0.5).setDepth(D);
      const rows = [
        ['❤️ Likes → Hype ⚡ Turbo (faster, 2x ETB)', '🌹 Small gift → Terf squeeze / steal seat'],
        ['➕ Follow → skip the roadside queue', '🍩 Medium gift → 🚨 Trafik checkpoint!'],
        ['🎁 Top gifter → ወያላ Weyala (10% of fares)', '🦁 Large gift → 👑 ኮንትራት Contract 3x'],
      ];
      rows.forEach((r, i) => {
        this.add.text(36, 1718 + i * 56, r[0], style(23, '#e3f2fd', { align: 'left' })).setOrigin(0, 0.5).setDepth(D);
        this.add.text(552, 1718 + i * 56, r[1], style(23, '#e3f2fd', { align: 'left' })).setOrigin(0, 0.5).setDepth(D);
      });
      this.add.text(540, 1884, 'Seats fill first, then riders squeeze into ትርፍ Terf spots — watch out for Trafik!', style(19, '#ffab91')).setOrigin(0.5).setDepth(D);

      // central announcement banner
      this.bannerC = this.add.container(540, 860).setDepth(12).setVisible(false);
      this.bannerBg = this.add.graphics();
      this.bannerTitle = this.add.text(0, -26, '', style(62)).setOrigin(0.5);
      this.bannerSub = this.add.text(0, 44, '', style(30, '#ffffff')).setOrigin(0.5);
      this.bannerC.add([this.bannerBg, this.bannerTitle, this.bannerSub]);
      this.bannerQueue = []; this.bannerBusy = false;

      // floating text pool
      this.popPool = [];
      for (let i = 0; i < 40; i++) this.popPool.push(this.add.text(0, 0, '', style(30)).setOrigin(0.5).setDepth(11).setVisible(false));
    }

    buildFx() {
      this.fxCoins = this.add.particles(0, 0, 'coin', { speed: { min: 140, max: 340 }, angle: { min: 220, max: 320 }, gravityY: 650, lifespan: 900, scale: { start: 0.9, end: 0.4 }, emitting: false }).setDepth(11);
      this.fxConfetti = this.add.particles(0, 0, 'confetti', { speed: { min: 300, max: 750 }, angle: { min: 200, max: 340 }, gravityY: 700, lifespan: 2000, rotate: { start: 0, end: 720 }, tint: [0x2e7d32, 0xfdd835, 0xd32f2f, 0x42a5f5, 0xffffff], emitting: false }).setDepth(11);
      this.fxHearts = this.add.particles(0, 0, 'heart', { speedY: { min: -420, max: -220 }, speedX: { min: -80, max: 80 }, lifespan: 1500, scale: { start: 1, end: 0.4 }, alpha: { start: 1, end: 0 }, tint: [0xff4081, 0xff80ab, 0xf50057], emitting: false }).setDepth(11);
      this.fxSmoke = this.add.particles(0, 0, 'smoke', { speed: { min: 30, max: 120 }, lifespan: 900, scale: { start: 1.2, end: 3 }, alpha: { start: 0.6, end: 0 }, tint: 0x9e9e9e, emitting: false }).setDepth(6);
      this.exhaust = this.add.particles(BUS_X - 170, BUS_Y + BUS_H / 2 + 6, 'smoke', { speedY: { min: 50, max: 120 }, speedX: { min: -25, max: 25 }, lifespan: 1000, scale: { start: 0.6, end: 2.2 }, alpha: { start: 0.35, end: 0 }, tint: 0x9e9e9e, frequency: 140 }).setDepth(4);
      this.sparkle = this.add.particles(BUS_X, BUS_Y, 'dot', { lifespan: 900, scale: { start: 0.9, end: 0 }, alpha: { start: 1, end: 0 }, tint: [0xffd700, 0xfff59d, 0xffffff], frequency: 60, emitting: false, blendMode: 'ADD', emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(-BUS_W / 2, -BUS_H / 2, BUS_W, BUS_H) } }).setDepth(7);
    }

    buildInput() {
      this.input.keyboard.on('keydown', e => {
        sfx.resume();
        if (e.key === 'd' || e.key === 'D' || e.key === '`') return this.toggleDebug();
        if (e.key === 'R' && e.shiftKey) return this.sim('R');
        if (e.key === 'm' || e.key === 'M') return this.sim('m');
        if (/^[0-9]$/.test(e.key)) this.sim(e.key);
      });
      this.input.on('pointerdown', () => sfx.resume());
      document.querySelectorAll('#debug button').forEach(b => b.addEventListener('click', () => { sfx.resume(); this.sim(b.dataset.sim); }));
      if (QS.get('debug') === '1') this.toggleDebug();
      sfx.resume(); // OBS's browser source allows autoplay; normal browsers wait for a key/click
    }

    toggleDebug() { document.getElementById('debug').classList.toggle('on'); }

    // ================================================== Events ============
    onServer(msg) {
      if (msg.type === 'status') { this.serverStatus = msg; return; }
      this.inbox.push(msg);
      if (this.inbox.length > 400) {
        // chat burst protection: drop the oldest plain comments, never gifts/follows
        const keep = this.inbox.filter(e => e.type !== 'chat' && e.type !== 'like');
        const likes = this.inbox.filter(e => e.type === 'like').reduce((a, e) => a + e.count, 0);
        const chats = this.inbox.filter(e => e.type === 'chat').slice(-120);
        this.inbox = [...keep, ...chats];
        if (likes) this.inbox.push({ type: 'like', count: likes, user: null });
      }
    }

    drainInbox() {
      for (let n = 0; n < CONFIG.maxEventsPerFrame && this.inbox.length; n++) {
        const ev = this.inbox.shift();
        this.evCount++;
        try { this.handleEvent(ev); } catch (err) { console.error('event failed', ev, err); }
      }
    }

    getUser(u) {
      if (!u) return null;
      const id = String(u.id || u.name || 'guest');
      let user = this.users.get(id);
      if (!user) { user = { id, name: u.name || id, avatar: u.avatar || '', score: 0, gifted: 0, lastCmd: -Infinity, likeAcc: 0 }; this.users.set(id, user); }
      if (u.name) user.name = u.name;
      if (u.avatar && !user.avatar) user.avatar = u.avatar;
      return user;
    }

    log(s) { this.eventLog.unshift(`${new Date().toLocaleTimeString()} ${s}`); this.eventLog.length = Math.min(this.eventLog.length, 14); }

    handleEvent(ev) {
      const user = this.getUser(ev.user);
      switch (ev.type) {
        case 'chat': this.log(`💬 ${user.name}: ${ev.comment}`); return this.onCommand(user, ev.comment);
        case 'like': return this.onLike(user, Number(ev.count) || 1);
        case 'follow': this.log(`➕ ${user.name}`); return this.onFollow(user);
        case 'gift': this.log(`🎁 ${user.name}: ${ev.gift} x${ev.count} (${ev.tier})`); return this.onGift(user, ev);
      }
    }

    parseDest(c) {
      const s = String(c).toLowerCase();
      if (/bole|ቦሌ/.test(s)) return 0;
      if (/megenagna|መገናኛ/.test(s)) return 1;
      if (/gibi|ግቢ/.test(s)) return 2;
      if (/piassa|piazza|ፒያሳ/.test(s)) return 3;
      if (/taxi|ታክሲ/.test(s)) return -1;
      return null;
    }
    randomDest() { const opts = STOPS.map((_, i) => i).filter(i => i !== this.stopIdx); return pick(opts); }

    onCommand(user, comment) {
      let dest = this.parseDest(comment);
      if (dest === null) return;
      const now = performance.now();
      if (now - user.lastCmd < CONFIG.commentCooldownMs) return;
      user.lastCmd = now;
      if (dest === -1) dest = this.randomDest();
      if (this.weyala === user) { this.popup(this.doorWorld(), STOPS[dest].am + '! ' + STOPS[dest].en + '!', '#b2ff59', 40); return; }
      const seat = this.seatOfUser(user.id);
      if (seat) {
        if (dest !== seat.occupant.dest) { seat.occupant.dest = dest; this.renderSeat(seat); this.popup(this.seatWorld(seat), '→ ' + STOPS[dest].en, hex(STOPS[dest].color), 28); }
        return;
      }
      const qi = this.queue.findIndex(q => q.user === user);
      if (qi >= 0) { this.queue[qi].dest = dest; return; }
      this.enqueue({ user, dest });
    }

    enqueue(q, front = false) {
      if (this.queue.some(e => e.user === q.user) || this.weyala === q.user) return;
      if (front) { q.priority = true; this.queue.unshift(q); }
      else if (this.queue.length < CONFIG.queueMax) this.queue.push(q);
      else return;
      if (this.queue.length > CONFIG.queueMax) this.queue.length = CONFIG.queueMax;
      this.refreshQueue();
    }
    removeFromQueue(user) { const i = this.queue.findIndex(q => q.user === user); if (i >= 0) { this.queue.splice(i, 1); this.refreshQueue(); } }

    onLike(user, count) {
      if (user) { user.likeAcc += count; if (user.likeAcc >= 10) { user.score += Math.floor(user.likeAcc / 10); user.likeAcc %= 10; } }
      if (this.trafik) this.trafik.likes += count;
      if (this.turboT <= 0) { this.hype = Math.min(100, this.hype + count * CONFIG.likePower); if (this.hype >= 100) this.startTurbo(); }
      if (this.t - (this.lastHeart || 0) > 0.25) { this.lastHeart = this.t; this.fxHearts.explode(Math.min(10, 2 + Math.floor(count / 5)), rand(870, 1020), 1540); }
    }

    onFollow(user) {
      user.score += CONFIG.followBonus;
      this.toast(`➕ ${trunc(user.name, 14)} followed! +${CONFIG.followBonus}`, '#80d8ff', 32);
      const seat = this.seatOfUser(user.id);
      if (seat || this.weyala === user) return;
      this.removeFromQueue(user);
      this.enqueue({ user, dest: this.randomDest() }, true);
    }

    onGift(user, ev) {
      const count = Math.max(1, ev.count | 0), diamonds = Math.max(1, ev.diamonds | 0);
      user.gifted += diamonds * count;
      user.score += diamonds * count * CONFIG.giftPointsPerDiamond;
      sfx.coin();
      const name = String(ev.gift || 'Gift'), lname = name.toLowerCase();

      if (CONFIG.weyalaGifts.includes(lname)) { this.setWeyala(user, `${name} claims the door!`); return; }
      if (ev.tier === 'large') { this.setWeyala(user, 'Crowned by Full Contract 👑'); this.startContract(user, name); return; }
      if (!this.weyala || (this.weyala !== user && user.gifted > this.weyala.gifted)) this.setWeyala(user, `Top gifter · ${fmt(user.gifted)} 💎`);

      if (ev.tier === 'medium') {
        this.banner(`🚨 ${name.toUpperCase()}!`, `${trunc(user.name, 16)} called the Trafik!`, 0xd50000, 1800);
        if (this.weyala !== user) this.giftSeat(user);
        this.startTrafik(user);
      } else {
        this.toast(`🌹 ${trunc(user.name, 14)} · ${name}${count > 1 ? ' x' + count : ''}`, '#ff80ab', 34);
        if (this.weyala !== user) this.giftSeat(user);
      }
    }

    // ================================================== Seats =============
    seatOfUser(id) { return this.seats.find(s => s.occupant && s.occupant.user.id === id) || null; }
    freeSeat(order) { for (const id of order) { const s = this.seatById[id]; if (!s.occupant) return s; } return null; }
    seatWorld(s) { return { x: BUS_X + s.cx, y: BUS_Y + s.y + this.bounce.y }; }
    doorWorld() { return { x: BUS_X + DOOR.x, y: BUS_Y + DOOR.y }; }
    terfCount() { return TERF_IDS.reduce((n, id) => n + (this.seatById[id].occupant ? 1 : 0), 0); }
    seatedCount() { return this.seats.reduce((n, s) => n + (s.occupant ? 1 : 0), 0); }
    fareMult() { return (this.contractT > 0 ? 3 : 1) * (this.turboT > 0 ? 2 : 1 + this.hype / 200); }
    speedMult() { return (this.turboT > 0 ? 2.5 : 1 + this.hype / 100) * (this.contractT > 0 ? 1.4 : 1); }

    renderSeat(s) {
      const p = s.occupant, show = p && !p.arriving, v = s.view;
      v.c.setVisible(!!show);
      s.ph.setVisible(!p && !s.hidden);
      if (!show) return;
      v.av.setTexture(this.avatarKey(p.user)).setDisplaySize(v.size, v.size);
      v.name.setText(trunc(p.user.name, 10));
      v.dest.setText('→ ' + STOPS[p.dest].am).setColor(hex(STOPS[p.dest].color));
      v.lock.setVisible(!!p.locked);
    }
    renderAllSeats() { this.seats.forEach(s => this.renderSeat(s)); }

    updateBackBench() {
      const squeezed = !!this.seatById.BKT.occupant;
      for (const id of ['BK1', 'BK2', 'BK3']) {
        const s = this.seatById[id], x = squeezed ? s.sx : s.x;
        if (s.cx === x) continue;
        s.cx = x;
        this.tweens.add({ targets: [s.view.c, s.ph], x, duration: 300, ease: 'Back.Out' });
      }
    }

    flyAvatar(user, from, to, opts = {}) {
      const img = this.add.image(from.x, from.y, this.avatarKey(user)).setDisplaySize(84, 84).setDepth(8);
      const finish = () => { if (opts.fade) this.tweens.add({ targets: img, alpha: 0, duration: 250, onComplete: () => img.destroy() }); else img.destroy(); opts.done && opts.done(); };
      const leg2 = () => this.tweens.add({ targets: img, x: to.x, y: to.y, duration: opts.d2 || 320, ease: 'Sine.InOut', onComplete: finish });
      if (opts.via) this.tweens.add({ targets: img, x: opts.via.x, y: opts.via.y, duration: opts.d1 || 300, ease: 'Sine.Out', onComplete: leg2 });
      else leg2();
    }

    boardPassenger(user, dest, seat, opts = {}) {
      const p = { user, dest, seat, locked: !!opts.locked, legs: 0, arriving: true };
      seat.occupant = p;
      this.renderSeat(seat);
      if (seat.id === 'BKT') this.updateBackBench();
      sfx.pop();
      this.flyAvatar(user, opts.from || this.queueSlotPos(0), this.seatWorld(seat), {
        via: this.doorWorld(),
        done: () => {
          if (seat.occupant !== p) return; // bumped mid-flight
          p.arriving = false;
          this.renderSeat(seat);
          this.tweens.add({ targets: seat.view.c, scale: { from: 1.35, to: 1 }, duration: 280, ease: 'Back.Out' });
          if (seat.type === 'terf') this.popup(this.seatWorld(seat), 'ትርፍ! Squeeze in!', '#ff8a65', 26);
          else if (seat.type === 'battery') this.popup(this.seatWorld(seat), '🔋 Battery seat!', '#80deea', 26);
          if (p.locked) this.popup(this.seatWorld(seat), '🔒 LOCKED', '#ffd54f', 24, 0.35);
          this.collectFare(p);
          if (this.seatedCount() === this.seats.length && this.weyala && this.t - (this.lastFullCall || 0) > 12) { this.lastFullCall = this.t; this.popup(this.doorWorld(), 'ሞልቷል! FULL!', '#b2ff59', 40); }
        },
      });
      return p;
    }

    vacate(seat) {
      const p = seat.occupant;
      seat.occupant = null;
      this.renderSeat(seat);
      if (seat.id === 'BKT') this.updateBackBench();
      return p;
    }

    moveSeat(p, from, to) {
      from.occupant = null; to.occupant = p; p.seat = to; p.arriving = true;
      this.renderSeat(from); this.renderSeat(to); this.updateBackBench();
      this.flyAvatar(p.user, this.seatWorld(from), this.seatWorld(to), { d2: 380, done: () => { if (to.occupant === p) { p.arriving = false; this.renderSeat(to); } } });
    }

    alight(p, atDest) {
      const seat = p.seat;
      if (seat.occupant !== p) return;
      const from = this.seatWorld(seat);
      this.vacate(seat);
      if (atDest) {
        const bonus = Math.round(CONFIG.destBonus * SEAT_STYLE[seat.type].mult * this.fareMult());
        p.user.score += bonus; this.bank += bonus;
        this.popup(from, `ወራጅ! +${bonus}`, '#b9f6ca', 28);
      }
      const door = this.doorWorld();
      this.flyAvatar(p.user, from, { x: door.x + 120, y: door.y + rand(200, 500) }, { via: door, fade: true });
    }

    bumpPassenger(p, toBack = false, label = 'BUMPED! 😱') {
      const seat = p.seat, from = this.seatWorld(seat);
      this.vacate(seat);
      this.popup(from, label, '#ff5252', 30);
      this.flyAvatar(p.user, from, this.queueSlotPos(toBack ? 7 : 0), { via: this.doorWorld(), done: () => this.enqueue({ user: p.user, dest: p.dest }, !toBack) });
    }

    pickVictim() {
      const c = this.seats.filter(s => s.occupant && !s.occupant.locked && !s.occupant.arriving).map(s => s.occupant);
      const plain = c.filter(p => p.user.gifted === 0);
      const terf = plain.filter(p => p.seat.type === 'terf');
      return terf.length ? pick(terf) : plain.length ? pick(plain) : c.length ? pick(c) : null;
    }

    // Small gift: "Terf squeeze / Seat steal" — board now (bumping someone if full) and lock the seat.
    giftSeat(user) {
      const cur = this.seatOfUser(user.id);
      if (cur) {
        const p = cur.occupant;
        p.locked = true;
        let better = null;
        if (cur.type !== 'front') better = this.freeSeat(['F1', 'F2']);
        if (!better && cur.type === 'terf') better = this.freeSeat([...STANDARD_IDS, 'BAT']);
        if (better && !p.arriving) this.moveSeat(p, cur, better);
        else this.renderSeat(cur);
        this.popup(this.seatWorld(better || cur), '🔒 SEAT LOCKED', '#ffd54f', 28);
        return;
      }
      this.removeFromQueue(user);
      let seat = this.freeSeat(ORDER_GIFT);
      if (!seat) { const v = this.pickVictim(); if (v) { seat = v.seat; this.bumpPassenger(v); } }
      if (seat) this.boardPassenger(user, this.randomDest(), seat, { from: { x: W + 60, y: BUS_Y - 230 }, locked: true });
      else this.enqueue({ user, dest: this.randomDest() }, true);
    }

    // ================================================== Weyala ============
    setWeyala(user, why) {
      if (this.weyala === user) { this.popup(this.doorWorld(), why, '#b2ff59', 26); return; }
      const s = this.seatOfUser(user.id);
      if (s) this.vacate(s);
      this.removeFromQueue(user);
      const old = this.weyala;
      this.weyala = user;
      this.renderWeyala();
      this.banner('ወያላ NEW WEYALA', `${trunc(user.name, 16)} · ${why}`, 0x33691e, 2200);
      this.fxConfetti.explode(40, BUS_X + DOOR.x, BUS_Y + DOOR.y);
      sfx.horn();
      if (old) { this.popup(this.doorWorld(), `${trunc(old.name, 12)} → passenger`, '#ccff90', 24, 0.4); this.enqueue({ user: old, dest: this.randomDest() }, true); }
    }

    renderWeyala() {
      const u = this.weyala;
      this.wy.c.setVisible(!!u); this.wy.ph.setVisible(!u);
      if (!u) return;
      this.wy.av.setTexture(this.avatarKey(u)).setDisplaySize(this.wy.size, this.wy.size);
      this.wy.name.setText(trunc(u.name, 8)).setY(this.wy.size / 2 + 16);
      this.wy.dest.setText(this.contractUser === u && this.contractT > 0 ? '👑' : '').setFontSize(34).setY(-this.wy.size / 2 - 40);
      this.wy.cut.setText(`${Math.round(CONFIG.weyalaCut * 100)}% cut`);
    }

    collectFare(p) {
      const fare = Math.max(1, Math.round(CONFIG.baseFare * SEAT_STYLE[p.seat.type].mult * this.fareMult()));
      p.user.score += fare; this.bank += fare;
      const pos = this.seatWorld(p.seat);
      this.popup(pos, `+${fare}`, this.contractT > 0 ? '#ffd700' : '#ffe082', 26);
      this.fxCoins.explode(3, pos.x, pos.y);
      if (this.weyala && this.weyala !== p.user) this.weyala.score += Math.max(1, Math.round(fare * CONFIG.weyalaCut));
      sfx.coin();
    }

    // ================================================== Route =============
    nextIdx() { let n = this.stopIdx + this.dir; if (n < 0 || n >= STOPS.length) n = this.stopIdx - this.dir; return n; }

    arrive() {
      this.stopIdx = this.nextIdx();
      if (this.stopIdx === STOPS.length - 1) this.dir = -1; else if (this.stopIdx === 0) this.dir = 1;
      const s = STOPS[this.stopIdx];
      this.stopT = CONFIG.stopSeconds; this.legProgress = 0;
      this.banner(`🚏 ${s.en.toUpperCase()} · ${s.am}`, 'ወራጅ አለ? Anyone getting off?', s.color, 2000);
      sfx.horn();
      const leaving = [];
      for (const seat of this.seats) {
        const p = seat.occupant;
        if (!p || p.arriving) continue;
        p.legs++;
        if (p.dest === this.stopIdx || p.legs >= CONFIG.maxLegs) leaving.push(p);
      }
      leaving.forEach((p, i) => this.time.delayedCall(250 + i * 180, () => this.alight(p, p.dest === this.stopIdx)));
      this.time.delayedCall(1100, () => this.seats.forEach(seat => { const p = seat.occupant; if (p && !p.arriving && !leaving.includes(p)) this.collectFare(p); }));
      if (this.weyala) this.time.delayedCall(600, () => this.popup(this.doorWorld(), `${s.am}! ${s.en}!`, '#b2ff59', 40));
    }

    depart() { sfx.horn(); this.popup({ x: BUS_X, y: BUS_Y - 640 }, 'እንሂድ! Let\'s go!', '#ffffff', 30); }

    // ================================================== Hype / events =====
    startTurbo() {
      this.turboT = CONFIG.turboSeconds; this.hype = 100;
      this.banner('⚡ TURBO!', 'Weyala Hype MAX · faster & 2x ETB', 0xff6d00, 1800);
      sfx.whoosh();
      this.tweens.add({ targets: this.speedlines, alpha: 0.55, duration: 400 });
      this.cameras.main.shake(250, 0.004);
      if (this.trafik && this.trafik.phase === 'approach') this.resolveTrafik(true);
    }
    endTurbo() { this.hype = 45; this.tweens.add({ targets: this.speedlines, alpha: 0, duration: 600 }); }

    startTrafik(user) {
      if (this.contractT > 0) {
        user.score += 20;
        this.toast('👮 Contract taxi — Trafik waves us through!', '#ffd54f', 30);
        return;
      }
      if (this.trafik) { if (this.trafikPending.length < 3) this.trafikPending.push(user); return; }
      this.trafik = { user, t: CONFIG.trafikSeconds, likes: 0, phase: 'approach' };
      this.officer.setVisible(true).setPosition(800, -100);
      this.cones.forEach(c => c.setVisible(true));
      sfx.whistle();
    }

    trafikTarget() { return CONFIG.trafikBaseLikes + CONFIG.trafikLikesPerTerf * this.terfCount(); }

    resolveTrafik(escapedByTurbo = false, waved = false) {
      const tr = this.trafik;
      if (!tr || tr.phase !== 'approach') return;
      tr.phase = 'done';
      const terf = this.seats.filter(s => s.type === 'terf' && s.occupant && !s.occupant.arriving).map(s => s.occupant);
      terf.forEach(p => { p.seat.view.c.setScale(1).setAlpha(1); });
      if (waved) {
        this.toast('👮 Contract! Trafik salutes the boss', '#ffd54f', 30);
      } else if (terf.length && (escapedByTurbo || tr.likes >= this.trafikTarget())) {
        this.banner('ቀጥል! ESCAPED!', escapedByTurbo ? 'TURBO outran the Trafik ⚡' : 'Likes hid the Terf riders 🙈', 0x00c853, 2000);
        terf.forEach(p => { p.user.score += 15; this.popup(this.seatWorld(p.seat), '+15 😅', '#b9f6ca', 26); });
        tr.user.score += 10;
        sfx.fanfare();
      } else if (terf.length) {
        const fine = CONFIG.trafikFinePerTerf * terf.length;
        this.bank = Math.max(0, this.bank - fine);
        tr.user.score += fine;
        this.banner('🚨 CAUGHT! ቅጣት', `${terf.length} Terf rider${terf.length > 1 ? 's' : ''} kicked off · -${fine} ETB fine`, 0xd50000, 2400);
        this.cameras.main.shake(450, 0.012);
        sfx.whistle(); sfx.fail();
        terf.forEach((p, i) => this.time.delayedCall(i * 200, () => { p.user.score = Math.max(0, p.user.score - 10); if (p.seat.occupant === p) this.bumpPassenger(p, true, 'ቅጣት! Kicked off 👮'); }));
        this.terfBlockT = 10; // Trafik is watching: no Terf boarding for a while
      } else {
        this.banner('✅ CLEAN INSPECTION', 'No Terf on board — everyone +5', 0x2e7d32, 1800);
        this.seats.forEach(s => { if (s.occupant) s.occupant.user.score += 5; });
        tr.user.score += 10;
        sfx.coin();
      }
      this.time.delayedCall(1800, () => {
        this.trafik = null;
        if (this.trafikPending.length) this.time.delayedCall(1500, () => { const u = this.trafikPending.shift(); if (u) this.startTrafik(u); });
      });
    }

    startContract(user, giftName) {
      const fresh = this.contractT <= 0;
      this.contractT = Math.min(CONFIG.contractMax, this.contractT + (fresh ? CONFIG.contractSeconds : CONFIG.contractExtend));
      this.contractUser = user;
      this.banner('👑 ኮንትራት FULL CONTRACT', `${trunc(user.name, 16)} hired the whole taxi · 3x FARE`, 0xffab00, 2800);
      this.fxConfetti.explode(120, 540, 900);
      this.cameras.main.shake(350, 0.008);
      sfx.fanfare(); sfx.horn();
      this.tweens.add({ targets: this.busGold, alpha: 1, duration: 600 });
      this.sparkle.start();
      this.hazards.forEach(h => { this.fxSmoke.explode(6, h.x, h.y); h.destroy(); });
      this.hazards = [];
      if (this.trafik && this.trafik.phase === 'approach') this.resolveTrafik(false, true);
      this.trafikPending = [];
      this.renderWeyala();
      this.log(`👑 contract by ${user.name} (${giftName}) ${Math.round(this.contractT)}s`);
    }
    endContract() {
      this.contractT = 0; this.contractUser = null;
      this.tweens.add({ targets: this.busGold, alpha: 0, duration: 800 });
      this.sparkle.stop();
      this.banner('Contract finished', 'Back to the regular route · ወደ መስመር', 0x1565c0, 1600);
      this.renderWeyala();
    }

    roadBump(power = 1) {
      sfx.bump();
      this.cameras.main.shake(140, 0.004 * power);
      this.tweens.add({ targets: this.bounce, y: { from: 0, to: 8 * power }, duration: 90, yoyo: true, ease: 'Quad.Out' });
      const bat = this.seatById.BAT;
      if (bat.occupant && !bat.occupant.arriving) {
        this.tweens.add({ targets: bat.view.c, scale: { from: 1, to: 1.4 }, y: bat.y - 18, duration: 170, yoyo: true, ease: 'Quad.Out' });
        if (power >= 1) this.popup(this.seatWorld(bat), 'BOING! 🔋', '#80deea', 28);
      }
      this.seats.forEach(s => { if (s !== bat && s.occupant && !s.occupant.arriving) this.tweens.add({ targets: s.view.c, scale: { from: 1, to: 1.06 }, duration: 110, yoyo: true }); });
    }

    // ================================================== Presentation ======
    // Center-screen notices rotate through 3 lanes so bursts don't overlap.
    toast(text, color, size) {
      this.toastLane = ((this.toastLane || 0) + 1) % 3;
      this.popup({ x: 540, y: 430 + this.toastLane * 50 }, text, color, size);
    }

    popup(pos, text, color = '#ffffff', size = 30, delay = 0) {
      const tx = this.popPool.find(t => !t.visible);
      if (!tx) return;
      tx.setText(text).setColor(color).setFontSize(size).setStroke('#0b1220', Math.max(3, Math.round(size / 7)))
        .setPosition(pos.x, pos.y).setAlpha(0).setScale(0.6).setVisible(true);
      this.tweens.add({
        targets: tx, y: pos.y - 90, alpha: { from: 1, to: 0 }, scale: 1, delay: delay * 1000, duration: 1400, ease: 'Cubic.Out',
        onStart: () => tx.setAlpha(1), onComplete: () => tx.setVisible(false),
      });
    }

    banner(title, sub, color = 0x1565c0, dur = 2000) {
      this.bannerQueue.push({ title, sub, color, dur });
      if (this.bannerQueue.length > 4) this.bannerQueue.splice(0, this.bannerQueue.length - 4);
      if (!this.bannerBusy) this.nextBanner();
    }
    nextBanner() {
      const b = this.bannerQueue.shift();
      if (!b) { this.bannerBusy = false; return; }
      this.bannerBusy = true;
      this.bannerTitle.setText(b.title); this.bannerSub.setText(b.sub || '');
      const w = Math.min(1040, Math.max(this.bannerTitle.width, this.bannerSub.width) + 80);
      this.bannerBg.clear().fillStyle(b.color, 0.94).fillRoundedRect(-w / 2, -90, w, 180, 28).lineStyle(5, 0xffffff, 0.9).strokeRoundedRect(-w / 2, -90, w, 180, 28);
      this.bannerC.setVisible(true).setAlpha(1).setScale(0.5);
      this.tweens.add({ targets: this.bannerC, scale: 1, duration: 260, ease: 'Back.Out' });
      this.tweens.add({ targets: this.bannerC, alpha: 0, delay: b.dur, duration: 250, onComplete: () => { this.bannerC.setVisible(false); this.nextBanner(); } });
    }

    updateHUD() {
      const next = STOPS[this.nextIdx()];
      this.nextText.setText(this.stopT > 0 ? `STOP ▸ ${STOPS[this.stopIdx].en} ${STOPS[this.stopIdx].am}` : `NEXT ▸ ${next.en} ${next.am}`);
      this.progFill.setScale(this.stopT > 0 ? 1 : Math.min(1, this.legProgress / (CONFIG.baseSpeed * CONFIG.legSeconds)), 1);
      this.bankText.setText('💰 ' + fmt(this.bank));
      const turbo = this.turboT > 0;
      this.hypeFill.setScale(this.hype / 100, 1).setFillStyle(turbo ? (Math.sin(this.t * 20) > 0 ? 0xffea00 : 0xff6d00) : 0xff4081);
      this.hypeLabel.setText(turbo ? `⚡ TURBO! ${Math.ceil(this.turboT)}s` : '❤️ WEYALA HYPE');
      this.hypeMult.setText(`x${this.fareMult().toFixed(2)} ETB`);
      const terf = this.terfCount();
      this.terfText.setText(terf ? `⚠ ትርፍ TERF ${terf}/4` : 'ትርፍ TERF 0/4');
      this.terfBox.setFillStyle(terf ? (Math.sin(this.t * 8) > 0 ? 0xb71c1c : 0x4a0d0d) : 0x263238);
      this.seatText.setText(terf ? `OVERLOADED · ${this.seatedCount()}/16` : `💺 ${this.seatedCount()}/16 seats`);

      // connection
      const st = this.serverStatus;
      let col = 0x9e9e9e, txt = 'offline · sim keys 1-9';
      if (this.wsState === 'open' && st) {
        if (st.mode === 'mock') { col = 0xffd54f; txt = 'MOCK simulation'; }
        else { col = st.state === 'connected' ? 0x00e676 : st.state === 'connecting' ? 0xffd54f : 0xff5252; txt = `@${st.username} · ${st.state}`; }
      }
      this.connDot.setFillStyle(col); this.connText.setText(txt);

      // ribbon
      let rib = null, ribCol = 0xd50000;
      if (this.trafik && this.trafik.phase === 'approach') {
        const tgt = this.trafikTarget();
        rib = terf ? `🚨 TRAFIK in ${Math.ceil(this.trafik.t)}s · HIDE THE TERF! ❤️ ${Math.min(this.trafik.likes, tgt)}/${tgt}` : `🚨 TRAFIK CHECKPOINT in ${Math.ceil(this.trafik.t)}s · no Terf = clean`;
        this.escFill.setScale(terf ? Math.min(1, this.trafik.likes / tgt) : 1, 1);
      } else if (this.contractT > 0 && this.contractUser) {
        rib = `👑 ኮንትራት CONTRACT · ${trunc(this.contractUser.name, 14)} · 3x FARE · ${Math.ceil(this.contractT)}s`; ribCol = 0xff8f00;
      }
      const showEsc = !!(this.trafik && this.trafik.phase === 'approach');
      this.ribbonBg.setVisible(!!rib).setFillStyle(ribCol, 0.92);
      this.ribbonText.setVisible(!!rib).setText(rib || '');
      this.escBg.setVisible(showEsc); this.escFill.setVisible(showEsc);
    }

    updateLeaderboard() {
      const top = [...this.users.values()].filter(u => u.score > 0).sort((a, b) => b.score - a.score).slice(0, this.lbRows.length);
      const medals = ['🥇', '🥈', '🥉', '4.', '5.', '6.'];
      this.lbRows.forEach((r, i) => {
        const u = top[i];
        r.name.setText(u ? `${medals[i]} ${trunc(u.name, 11)}${u === this.weyala ? ' ⓦ' : ''}` : '');
        r.score.setText(u ? `${fmt(u.score)} ETB` : '');
      });
    }

    // ================================================== Persistence =======
    loadSave() {
      try {
        const s = JSON.parse(localStorage.getItem('addisTaxiRush.v1') || 'null');
        if (!s) return;
        this.bank = s.bank || 0;
        (s.users || []).forEach(u => this.users.set(u.id, { id: u.id, name: u.name, avatar: u.avatar || '', score: u.score || 0, gifted: u.gifted || 0, lastCmd: -Infinity, likeAcc: 0 }));
      } catch { /* corrupted save: start fresh */ }
    }
    save() {
      try {
        const users = [...this.users.values()].sort((a, b) => b.score - a.score).slice(0, 100).map(({ id, name, avatar, score, gifted }) => ({ id, name, avatar, score, gifted }));
        localStorage.setItem('addisTaxiRush.v1', JSON.stringify({ bank: this.bank, users }));
      } catch { /* storage full or disabled */ }
    }
    resetScores() {
      this.users.forEach(u => { u.score = 0; u.gifted = 0; });
      this.bank = 0; this.save(); this.updateLeaderboard();
      this.banner('Scores reset', 'New session · አዲስ ጉዞ', 0x455a64, 1400);
    }

    // ================================================== Simulator =========
    simUser(unique) {
      const n = unique ? `rider_${++this.simCounter}` : pick(SIM_NAMES);
      const broken = Math.random() < 0.1;
      return { id: n, name: n, avatar: broken ? `/mock-avatar-broken/${n}.png` : `/mock-avatar/${n}.svg` };
    }
    sim(key) {
      const push = ev => this.inbox.push(ev);
      const cmds = ['!taxi', '!bole', '!piassa', '!megenagna', '!gibi'];
      switch (key) {
        case '1': push({ type: 'chat', user: this.simUser(true), comment: pick(cmds) }); break;
        case '2': for (let i = 0; i < 6; i++) push({ type: 'chat', user: this.simUser(true), comment: pick(cmds) }); break;
        case '3': push({ type: 'like', user: this.simUser(false), count: 50 }); break;
        case '4': push({ type: 'gift', user: this.simUser(true), gift: 'Rose', diamonds: 1, count: 1, tier: 'small' }); break;
        case '5': push({ type: 'gift', user: this.simUser(true), gift: pick(['Doughnut', 'Sunglasses']), diamonds: 30, count: 1, tier: 'medium' }); break;
        case '6': push({ type: 'gift', user: this.simUser(true), gift: pick(['Lion', 'Galaxy']), diamonds: 1000, count: 1, tier: 'large' }); break;
        case '7': push({ type: 'follow', user: this.simUser(true) }); break;
        case '8': for (let i = 0; i < 22; i++) push({ type: 'chat', user: this.simUser(true), comment: pick(cmds) }); break;
        case '9': push({ type: 'gift', user: this.simUser(true), gift: 'Hand Hearts', diamonds: 100, count: 1, tier: 'medium' }); break;
        case '0': this.spawnHazard(); break;
        case 'm': this.toast(sfx.toggleMute() ? '🔇 Muted' : '🔊 Sound on', '#ffffff', 30); break;
        case 'R': this.resetScores(); break;
      }
    }

    spawnHazard() {
      if (this.contractT > 0) return;
      const bump = Math.random() < 0.5;
      const h = this.add.image(BUS_X + (bump ? 0 : rand(-120, 120)), -60, bump ? 'sbump' : 'pothole').setDepth(2);
      h.setData('front', false).setData('rear', false);
      this.hazards.push(h);
    }

    // ================================================== Main loop =========
    update(_time, delta) {
      const dt = Math.min(delta, 100) / 1000, T = this.timers;
      this.t += dt;
      this.drainInbox();

      // hype & timed modes
      if (this.turboT > 0) { this.turboT -= dt; this.hype = 100; if (this.turboT <= 0) this.endTurbo(); }
      else this.hype = Math.max(0, this.hype - CONFIG.hypeDecay * dt);
      if (this.contractT > 0) { this.contractT -= dt; if (this.contractT <= 0) this.endContract(); }
      if (this.terfBlockT > 0) this.terfBlockT -= dt;

      // driving + route legs
      let target = CONFIG.baseSpeed * this.speedMult();
      if (this.stopT > 0) { this.stopT -= dt; target = 0; if (this.stopT <= 0) this.depart(); }
      this.speed += (target - this.speed) * Math.min(1, dt * (target < this.speed ? 3 : 1.4));
      const dy = this.speed * dt;
      this.road.tilePositionY -= dy;
      this.speedlines.tilePositionY -= dy * 2.2;
      if (this.stopT <= 0) { this.legProgress += dy; if (this.legProgress >= CONFIG.baseSpeed * CONFIG.legSeconds) this.arrive(); }

      // scenery
      for (const p of this.props) { p.y += dy; if (p.y > H + 160) this.placeProp(p, -160 - rand(0, 500)); }
      T.traffic -= dt;
      if (T.traffic <= 0 && this.traffic.length < 3) {
        T.traffic = rand(2.5, 6);
        const k = pick(['lada', 'lada', 'bajaj', 'truck']);
        this.traffic.push(this.add.image(rand(170, 200), -200, k).setAngle(180).setDepth(3));
      }
      this.traffic = this.traffic.filter(c => { c.y += dy + 340 * dt; if (c.y > H + 220) { c.destroy(); return false; } return true; });

      // hazards → bumps (front axle then rear axle)
      T.hazard -= dt;
      if (T.hazard <= 0) { T.hazard = rand(9, 16); if (this.stopT <= 0) this.spawnHazard(); }
      const fy = BUS_Y - BUS_H / 2 + 240, ry = BUS_Y + BUS_H / 2 - 240;
      this.hazards = this.hazards.filter(h => {
        h.y += dy;
        if (!h.getData('front') && h.y >= fy) { h.setData('front', true); this.roadBump(1); }
        if (!h.getData('rear') && h.y >= ry) { h.setData('rear', true); this.roadBump(0.6); }
        if (h.y > H + 100) { h.destroy(); return false; }
        return true;
      });

      // Trafik checkpoint
      if (this.trafik) {
        const tr = this.trafik;
        if (tr.phase === 'approach') {
          tr.t -= dt;
          const k = 1 - Math.max(0, tr.t) / CONFIG.trafikSeconds;
          const oy = -100 + Phaser.Math.Easing.Sine.Out(k) * 540;
          this.officer.setPosition(800, oy).setAngle(Math.sin(this.t * 10) * 6);
          this.cones[0].setPosition(800, oy - 90); this.cones[1].setPosition(800, oy + 90);
          const hide = Math.min(1, tr.likes / this.trafikTarget());
          for (const id of TERF_IDS) { const s = this.seatById[id]; if (s.occupant && !s.occupant.arriving) s.view.c.setScale(1 - 0.45 * hide).setAlpha(1 - 0.5 * hide); }
          if (tr.t <= 0) this.resolveTrafik(this.turboT > 0);
        } else {
          this.officer.y += dy; this.cones.forEach(c => { c.y += dy; });
        }
      } else if (this.officer.visible) {
        this.officer.y += dy + 200 * dt; this.cones.forEach(c => { c.y += dy + 200 * dt; });
        if (this.officer.y > H + 100) { this.officer.setVisible(false); this.cones.forEach(c => c.setVisible(false)); }
      }

      // boarding from the roadside queue
      T.board -= dt;
      if (T.board <= 0 && this.queue.length) {
        const seat = this.freeSeat(this.terfBlockT > 0 ? ORDER_COMMENT.filter(id => !TERF_IDS.includes(id)) : ORDER_COMMENT);
        if (seat) {
          const q = this.queue.shift();
          this.refreshQueue();
          this.boardPassenger(q.user, q.dest, seat, { from: this.queueSlotPos(0) });
          T.board = CONFIG.boardInterval;
        }
      }

      // Weyala callouts
      T.callout -= dt;
      if (T.callout <= 0) {
        T.callout = rand(4.5, 7);
        if (this.weyala) {
          const full = this.seatedCount() === this.seats.length;
          this.popup({ x: BUS_X + DOOR.x + 60, y: BUS_Y + DOOR.y - 40 }, full ? 'ሞልቷል! FULL!' : pick(CALLOUTS), '#b2ff59', 34);
          this.tweens.add({ targets: this.wy.c, angle: { from: -8, to: 8 }, duration: 120, yoyo: true, repeat: 2, onComplete: () => this.wy.c.setAngle(0) });
        } else {
          this.tweens.add({ targets: this.wy.ph, scale: { from: 1, to: 1.15 }, duration: 220, yoyo: true });
        }
      }

      // bus motion
      const sway = Math.sin(this.t * 1.7) * 2.5 * Math.min(1.5, this.speed / CONFIG.baseSpeed);
      this.bus.setPosition(BUS_X + sway, BUS_Y + this.bounce.y);
      this.busShadow.setPosition(BUS_X + 14 + sway, BUS_Y + 18);
      this.exhaust.frequency = this.turboT > 0 ? 50 : this.stopT > 0 ? 260 : 140;
      for (let i = 0; i < this.qSlots.length; i++) if (this.qSlots[i].c.visible) this.qSlots[i].wave.setAngle(Math.sin(this.t * 9 + i) * 28);

      // throttled housekeeping
      if ((T.eng -= dt) <= 0) { T.eng = 0.25; sfx.setEngine(Math.min(1, this.speed / (CONFIG.baseSpeed * 2.5))); }
      if ((T.hud -= dt) <= 0) { T.hud = 0.1; this.updateHUD(); }
      if ((T.lb -= dt) <= 0) { T.lb = 1; this.updateLeaderboard(); }
      if ((T.rate -= dt) <= 0) { T.rate = 1; this.evRate = this.evCount; this.evCount = 0; }
      if ((T.save -= dt) <= 0) { T.save = 10; this.save(); }
      if ((T.prune -= dt) <= 0) { T.prune = 30; this.pruneAvatars(); }
      if ((T.dbg -= dt) <= 0) { T.dbg = 0.5; this.updateDebug(); }
    }

    updateDebug() {
      const el = document.getElementById('debug');
      if (!el.classList.contains('on')) return;
      const st = this.serverStatus;
      const ws = this.wsState === 'open' ? `<span class="ok">open</span>` : `<span class="bad">${this.wsState}</span>`;
      document.getElementById('dbg-stats').innerHTML =
        `FPS ${this.game.loop.actualFps.toFixed(0)} · ${this.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas'}<br>` +
        `WS ${ws} · server: ${st ? `${st.mode}${st.username ? ' @' + st.username : ''} (${st.state})` : '—'}<br>` +
        `seats ${this.seatedCount()}/16 · terf ${this.terfCount()} · queue ${this.queue.length} · inbox ${this.inbox.length}<br>` +
        `hype ${this.hype.toFixed(0)} · turbo ${Math.max(0, this.turboT).toFixed(1)} · contract ${Math.max(0, this.contractT).toFixed(0)}s<br>` +
        `trafik ${this.trafik ? `${this.trafik.phase} ${Math.max(0, this.trafik.t).toFixed(1)}s likes ${this.trafik.likes}/${this.trafikTarget()}` : '—'} · pending ${this.trafikPending.length}<br>` +
        `weyala ${this.weyala ? this.weyala.name : '—'} · events/s ${this.evRate} · avatars ${this.avatarSeen.size}`;
      document.getElementById('dbg-log').textContent = this.eventLog.join('\n');
    }
  }

  // ------------------------------------------------------------- Boot ------
  const fps = Number(QS.get('fps')) || 60;
  const fontsReady = Promise.race([
    Promise.all([document.fonts.load('700 40px Fredoka'), document.fonts.load('800 40px "Noto Sans Ethiopic"', 'ታክሲ')]),
    new Promise(r => setTimeout(r, 2500)),
  ]).catch(() => {});
  fontsReady.then(() => {
    window.game = new Phaser.Game({
      type: QS.get('canvas') === '1' ? Phaser.CANVAS : Phaser.AUTO,
      parent: 'game', width: W, height: H, backgroundColor: '#0b1220',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      fps: { target: fps, limit: fps },
      render: { antialias: true, powerPreference: 'low-power' },
      disableContextMenu: true,
      banner: false,
      scene: [TaxiScene],
    });
  });
})();
