/* ============================================================================
 *  Addis Taxi Rush · ታክሲ  —  TikTok LIVE interactive minibus game (Phaser 3)
 *  Logical canvas 1080x1920 (9:16). Everything is procedurally drawn: no image
 *  or audio assets are required. Events arrive from server.js over WebSocket,
 *  or from the keyboard simulator (keys 1-9, 0, D, M, r, Shift+R).
 *  URL options: ?debug=1  ?fps=30  ?canvas=1  ?mute=1  ?ws=ws://host:8080
 * ==========================================================================*/
'use strict';
(() => {
  const W = 1080, H = 1920;
  const QS = new URLSearchParams(location.search);

  // ------------------------------------------------------------ Balance ----
  const CONFIG = {
    // Pace is deliberately slow so every viewer can follow what is happening on stream.
    commentCooldownMs: 15000,  // per-user command cooldown (client side)
    queueMax: 40,              // roadside queue cap; extra riders are turned away
    boardInterval: 1.2,        // seconds between two boardings
    // Two scores only: ⭐ is earned by riding, 💎 is what you gift. Gifts never give ⭐.
    baseFare: 10,              // ⭐ per stop ridden (x seat mult x hype/turbo/contract)
    destBonus: 20,             // ⭐ bonus for riding to your chosen stop
    followBonus: 50,           // ⭐ points for a follow
    // The 2 front seats belong to the top 2 gifters of the session (window = #1, next to the driver = #2).
    // The Redat (door duty) is the chore nobody wants: the latest bumped rider, or someone drafted at a stop.
    redatWage: 3,              // ⭐ per stop worked at the door (much less than riding pays)
    redatShiftStops: 4,        // stops until the Redat is released and boards as a passenger
    redatShiftPay: 20,         // ⭐ when the shift is over
    redatDraftMin: 4,          // at least this many seated riders before someone gets drafted
    sessionGapHours: 3,        // a save older than this starts a fresh session (💎 & ⭐ back to 0)
    goalStart: 300, goalGrowth: 1.5, goalBonus: 25, // community 💎 goal → TURBO + ⭐ for everyone seated
    contractGiftExtend: 5,     // any gift during a Contract adds this many seconds
    // Gifts matched by NAME first (lower-case substring), before the small/medium/large tiers.
    // Names match a whole word at the start of a word, so 'rain' does not catch 'Train'.
    potholeGifts: ['perfume'], // 🕳️ Pothole storm: a cluster of potholes, the taxi swerves out of control and back
    rainGifts: ['umbrella', 'rain', 'cloud'], // 🌧️ Kiremt rain
    petGifts: ['corgi', 'puppy', 'dog', 'cat', 'kitten', 'paws'], // 🐾 a stray jumps in ('cat'/'kitten'/'paws' → cat, else dog)
    potholeStormHoles: 6,
    swerveSeconds: 2.6, swerveAmp: 85, // px the bus slides sideways at the start of a swerve
    rainSeconds: 30, rainExtend: 20, rainMax: 75,
    rainSpeed: 0.7,            // speed multiplier while it rains
    rainSplash: 3,             // ⭐ each Terf rider loses per puddle (a Rose during rain buys ☂️ umbrellas for all Terf seats)
    petSeconds: 40,            // the stray leaves by itself after this long
    petLikes: 60, petLikesPerHonk: 10, // likes to honk it out; every 10 likes = one honk + headlight flash
    trafikBribe: true,         // a small gift during a Terf check bribes the officer (ጉቦ)
    riderRoundSeconds: 600,    // every 10 min the #1 ⭐ rider still around wins a locked seat
    riderRoundBonus: 50,
    likePower: 0.5,            // hype per like (100 = TURBO)
    hypeDecay: 1.5,            // hype lost per second
    turboSeconds: 15,
    baseSpeed: 150,            // road scroll px/s
    legSeconds: 40,            // seconds per stop-to-stop leg at base speed
    stopSeconds: 6,
    trafikApproachSeconds: 7,  // officer walks up while the taxi brakes
    trafikSeconds: 21,         // total checkpoint time (approach + talk with the driver)
    trafikBaseLikes: 40, trafikLikesPerTerf: 25, trafikFinePerTerf: 10, // ⭐ lost by each caught Terf rider
    contractSeconds: 60, contractExtend: 30, contractMax: 150,
    hazardEvery: [25, 40],     // seconds between potholes / speed bumps
    trafficEvery: [6, 12],     // seconds between oncoming cars
    calloutEvery: [9, 14],     // seconds between Redat shouts
    bigEventGap: { small: 2, medium: 4, large: 5, follow: 1.5 }, // gifts & follows play one at a time
    popupMs: 2200,             // floating text lifetime
    bannerScale: 1.5,          // multiplier on every banner's on-screen time
    maxAvatarTextures: 90,
    maxEventsPerFrame: 10,
  };

  const FONT = '"Fredoka", "Noto Sans Ethiopic", Kefa, "Arial Rounded MT Bold", Arial, sans-serif';
  // The real Bole → Piyassa line, in order. `short` is the label on a rider's destination chip,
  // `alias` lists what viewers can type after "!" (spaces/dots ignored) or in Amharic.
  const STOPS = [
    { en: 'Bole', am: 'ቦሌ', short: 'ቦሌ', alias: ['bole', 'ቦሌ'] },
    { en: 'Alem Cinema', am: 'ዓለም ሲኒማ', short: 'ዓለም', alias: ['alemcinema', 'alem', 'cinema', 'ዓለም', 'አለም'] },
    { en: 'Japan', am: 'ጃፓን', short: 'ጃፓን', alias: ['japan', 'ጃፓን'] },
    { en: 'Rwanda', am: 'ሩዋንዳ', short: 'ሩዋንዳ', alias: ['rwanda', 'ruanda', 'ሩዋንዳ'] },
    { en: 'Wello Sefer', am: 'ወሎ ሰፈር', short: 'ወሎ ሰፈር', alias: ['wellosefer', 'wollosefer', 'wello', 'wollo', 'ወሎ'] },
    { en: 'Matemia', am: 'ሜተሚያ', short: 'ሜተሚያ', alias: ['matemia', 'matemia', 'ሜተሚያ', 'መተማ'] },
    { en: 'Mega', am: 'ሜጋ', short: 'ሜጋ', alias: ['mega', 'ሜጋ'] },
    { en: 'Shoa Dabo', am: 'ሸዋ ዳቦ', short: 'ሸዋ ዳቦ', alias: ['shoadabo', 'shoa', 'shewa', 'ሸዋ'] },
    { en: 'Dembel', am: 'ደምበል', short: 'ደምበል', alias: ['dembel', 'dembel', 'ደምበል'] },
    { en: 'Flamingo', am: 'ፍላሚንጎ', short: 'ፍላሚንጎ', alias: ['flamingo', 'ፍላሚንጎ'] },
    { en: 'Estifanos Chaf', am: 'እስጢፋኖስ ጫፍ', short: 'እስጢፋኖስ', alias: ['estifanoschaf', 'estifanos', 'stefanos', 'እስጢፋኖስ'] },
    { en: 'Stadium', am: 'ስታዲየም', short: 'ስታዲየም', alias: ['stadium', 'ስታዲየም', 'ስቴዲየም'] },
    { en: 'Ambassador', am: 'አምባሳደር', short: 'አምባሳደር', alias: ['ambassador', 'ambasador', 'አምባሳደር'] },
    { en: 'Posta Bet', am: 'ፖስታ ቤት', short: 'ፖስታ ቤት', alias: ['postabet', 'posta', 'ፖስታ'] },
    { en: 'Tedros Adebabay', am: 'ቴዎድሮስ አደባባይ', short: 'ቴዎድሮስ', alias: ['tedrosadebabay', 'tedros', 'tewodros', 'ቴዎድሮስ'] },
    { en: 'Eliana', am: 'ኤሊያና', short: 'ኤሊያና', alias: ['eliana', 'ኤሊያና'] },
    { en: 'Piyassa', am: 'ፒያሳ', short: 'ፒያሳ', alias: ['piyassa', 'piassa', 'piazza', 'piasa', 'ፒያሳ'] },
  ];
  // each stop gets its own color along the route (blue at Bole → red at Piyassa)
  STOPS.forEach((st, i) => {
    const h = 210 - (i / (STOPS.length - 1)) * 210, sat = 0.65, l = 0.6, a = sat * Math.min(l, 1 - l); // HSL → RGB
    const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    st.color = (f(0) << 16) | (f(8) << 8) | f(4);
  });
  const ROUTE_TEXT = 'ROUTE ▸  ' + STOPS.map(st => `${st.en} ${st.am}`).join('  ·  ') + '        ';
  const CALLOUTS = ['ቦሌ! Bole!', 'ደምበል! Dembel!', 'ስታዲየም! Stadium!', 'ቴዎድሮስ! Tedros!', 'ፒያሳ! Piyassa!', 'ፒያሳ ፒያሳ ፒያሳ!', 'ወረዳ! Wereda!',
    'ጠጋ በሉ! Squeeze in!', 'ወራጅ አለ? Anyone off?', 'ሂሳብ! Fare please!'];

  // Minibus geometry (bus-relative coordinates, front of the bus is up)
  const BUS_X = 530, BUS_Y = 1085, BUS_W = 500, BUS_H = 1220;
  const BUS_S = 0.88;
  const ONCOMING_X = 20;                    // centre of the oncoming lane: half of it runs off the left edge                       // bus drawn at 88% so the road ahead of it stays visible
  const OFFICER_X = 440, OFFICER_Y = 545;   // Trafik stands right in front of the nose, by the driver
  const QUEUE_Y0 = 1000, QUEUE_STEP = 128, QUEUE_SLOTS = 7; // roadside queue sits under the gift card
  const TALK = [                            // [speaker, line, driver's line when Terf IS on board]
    ['o', 'ሰላም ሹፌር! Hello, driver!'],
    ['d', 'ሰላም ጌታዬ! Hello, sir!'],
    ['o', 'መንጃ ፈቃድ? License, please!'],
    ['d', 'ይኸው! Here it is!'],
    ['o', 'ትርፍ ጭነሃል? Any Terf in there?'],
    ['d', 'ምንም ትርፍ የለም! No Terf, sir!', 'ማን? እኔ? Who, me? 😅'],
  ];
  const DOOR = { x: 240, y: -110 };          // Redat stands in the sliding door, behind the battery seat
  const SEAT_DEFS = [
    // F1 = by the window (#1 gifter), F2 = next to the driver (#2 gifter)
    { id: 'F1', type: 'front', x: 150, y: -420, ring: 0xffd54f, ph: '👑\n#1 💎', size: 100 },
    { id: 'F2', type: 'front', x: 0, y: -420, ring: 0xcfd8dc, ph: '🥈\n#2 💎', size: 100 },
    { id: 'BAT', type: 'battery', x: 125, y: -260 },     // right behind the front window seat
    { id: 'R1A', type: 'standard', x: -165, y: -70 }, { id: 'R1B', type: 'standard', x: -50, y: -70 }, { id: 'R1T', type: 'terf', x: 85, y: -60 },
    { id: 'R2A', type: 'standard', x: -165, y: 125 }, { id: 'R2B', type: 'standard', x: -50, y: 125 }, { id: 'R2T', type: 'terf', x: 85, y: 135 },
    { id: 'R3A', type: 'standard', x: -165, y: 320 }, { id: 'R3B', type: 'standard', x: -50, y: 320 }, { id: 'R3T', type: 'terf', x: 85, y: 330 },
    { id: 'BK1', type: 'standard', x: -150, y: 500, sx: -180 }, { id: 'BK2', type: 'standard', x: 0, y: 500, sx: -60 },
    { id: 'BK3', type: 'standard', x: 150, y: 500, sx: 60 }, { id: 'BKT', type: 'terf', x: 180, y: 500, hidden: true },
  ];
  const STANDARD_IDS = ['R1A', 'R1B', 'R2A', 'R2B', 'R3A', 'R3B', 'BK1', 'BK2', 'BK3'];
  const TERF_IDS = ['R1T', 'R2T', 'R3T', 'BKT'];
  const THRONE_IDS = ['F1', 'F2'];                                         // only ever taken by the top 2 gifters
  const ORDER_COMMENT = [...STANDARD_IDS, 'BAT', ...TERF_IDS];             // standard first, Terf last
  const ORDER_GIFT = ['BAT', ...STANDARD_IDS, ...TERF_IDS];                // other gifters get the best free seat
  const SEAT_STYLE = {
    front: { mult: 1, ring: 0xffd54f, ph: '' },                             // gifter thrones: no ⭐ fares
    battery: { mult: 1.3, ring: 0x00e5ff, ph: '🔋\nx1.3' },
    standard: { mult: 1.0, ring: 0xffffff, ph: '' },
    terf: { mult: 1.0, ring: 0xff7043, ph: 'ትርፍ' },
  };

  // What the floating gift card shows (keep the names in step with the gift lists in CONFIG / server.js tiers)
  const GIFT_GUIDE = [
    { id: 'small', icon: '🌹', name: 'Rose', does: 'Locked seat · bribes\nthe Trafik · ☂️ in rain' },
    { id: 'potholes', icon: '🧴', name: 'Perfume', does: 'Pothole storm:\nthe taxi swerves!' },
    { id: 'rain', icon: '☂️', name: 'Umbrella', does: 'Rain: slow &\nslippery puddles' },
    { id: 'pet', icon: '🐶', name: 'Corgi / Cat Paws', does: 'Stray in the road:\nlike to honk it away' },
    { id: 'medium', icon: '🍩', name: 'Doughnut & co.', does: 'Trafik checkpoint:\nhide the Terf!' },
    { id: 'large', icon: '🦁', name: 'Lion & big gifts', does: 'Full Contract:\ngold taxi, 3x ⭐' },
  ];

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
  const giftIs = (name, list) => list.some(w => new RegExp('(^|[^a-z])' + w, 'i').test(name));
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
    screech() { this.tone('sawtooth', 2100, 1100, 0.7, 0.05); this.tone('square', 1700, 900, 0.6, 0.03, 0.04); this.noise(0.7, 3200, 0.3, 0, 'bandpass', 1400); }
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
      ws.onerror = () => { };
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
      this.redat = null; this.redatStops = 0;
      this.throneSince = { F1: 0, F2: 0 };
      this.goal = { have: 0, at: CONFIG.goalStart };
      this.hype = 0; this.turboT = 0;
      this.contractT = 0; this.contractUser = null;
      this.trafik = null; this.trafikPending = []; this.terfBlockT = 0;
      this.rainT = 0; this.umbrellas = false; this.pet = null;
      this.speed = 0; this.legProgress = 0; this.stopIdx = 0; this.dir = 1; this.stopT = 0;
      this.inbox = []; this.eventLog = []; this.evCount = 0; this.evRate = 0;
      this.timers = { board: 0, callout: 8, hud: 0, lb: 0, save: 10, dbg: 0, prune: 30, eng: 0, hazard: 15, traffic: 3, rate: 1, big: 0, round: CONFIG.riderRoundSeconds };
      this.bigQueue = []; // gifts & follows waiting to be played one by one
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
      this.buildWeather();
      this.buildInput();

      connectWS(msg => this.onServer(msg), st => { this.wsState = st; });
      this.renderAllSeats(); this.renderRedat(); this.refreshQueue();
      this.syncThrones(false); // top 2 gifters of this session take the front seats again after an OBS refresh
      this.updateLeaderboard();
      this.banner('ADDIS TAXI RUSH', 'Comment !taxi to ride · ታክሲ ይያዙ', 0x1565c0, 2600);
      window.__taxi = this;
    }

    // ================================================== Texture factory ====
    gfx(key, w, h, draw) { const g = this.make.graphics({ x: 0, y: 0, add: false }); draw(g); g.generateTexture(key, w, h); g.destroy(); }

    genTextures() {
      // Road (tiles vertically every 512px). Yellow/black curbs as seen all over Addis.
      this.gfx('road', W, 512, g => {
        // oncoming lane (x < 268) is as wide as ours, so only its right half fits on screen
        g.fillStyle(0x3a3d42).fillRect(0, 0, 804, 512);
        for (let i = 0; i < 600; i++) g.fillStyle(Math.random() > 0.5 ? 0x45484e : 0x2f3236).fillRect(rand(0, 800), rand(0, 509), 3, 3);
        g.fillStyle(0xcbbfab).fillRect(814, 0, 266, 512);
        g.lineStyle(2, 0xb5a891);
        for (let y = 0; y <= 512; y += 64) g.lineBetween(814, y, W, y);
        for (let x = 878; x < W; x += 64) g.lineBetween(x, 0, x, 512);
        for (let y = 0; y < 512; y += 64) { const c = (y / 64) % 2 ? 0x161616 : 0xfdd835; g.fillStyle(c).fillRect(800, y, 14, 64); }
        g.fillStyle(0xeeeeee, 0.75).fillRect(788, 0, 5, 512);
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
      // Oncoming traffic, drawn to scale with the minibus (front of the vehicle at the top; spawned rotated 180°)
      const car = (key, body, roof) => this.gfx(key, 404, 900, g => {
        const w = 380, h = 870, x0 = 12, y0 = 10, R = x0 + w;
        g.fillStyle(0x000000, 0.25).fillRoundedRect(x0 + 10, y0 + 14, w, h, 80);
        g.fillStyle(0x111111);
        for (const wy of [140, h - 300]) g.fillRoundedRect(x0 - 10, y0 + wy, 30, 160, 10).fillRoundedRect(R - 20, y0 + wy, 30, 160, 10);
        g.fillStyle(body).fillRoundedRect(x0, y0, w, h, { tl: 100, tr: 100, bl: 70, br: 70 });
        g.lineStyle(4, 0x000000, 0.18).lineBetween(x0 + 70, y0 + 60, x0 + 70, y0 + 250).lineBetween(R - 70, y0 + 60, R - 70, y0 + 250); // hood creases
        g.fillStyle(0x263238).fillRoundedRect(x0 + 120, y0 + 6, w - 240, 26, 8);                                   // grille
        g.fillStyle(0xfff59d).fillRoundedRect(x0 + 30, y0 + 10, 80, 30, 12).fillRoundedRect(R - 110, y0 + 10, 80, 30, 12);
        g.fillStyle(0x37474f).fillRoundedRect(x0 + 34, y0 + 250, w - 68, 150, { tl: 40, tr: 40, bl: 12, br: 12 }); // windshield
        g.fillStyle(0xffffff, 0.22).fillTriangle(x0 + 70, y0 + 265, x0 + 170, y0 + 265, x0 + 60, y0 + 380);
        g.fillStyle(0x37474f).fillRect(x0 + 8, y0 + 330, 22, 420).fillRect(R - 30, y0 + 330, 22, 420);           // side windows
        g.fillStyle(roof).fillRoundedRect(x0 + 40, y0 + 400, w - 80, 300, 30);
        g.fillStyle(0x37474f).fillRoundedRect(x0 + 46, y0 + 700, w - 92, 100, { tl: 12, tr: 12, bl: 30, br: 30 }); // rear window
        g.fillStyle(0xd32f2f).fillRoundedRect(x0 + 24, y0 + h - 34, 74, 26, 10).fillRoundedRect(R - 98, y0 + h - 34, 74, 26, 10);
        g.fillStyle(body).fillRoundedRect(x0 - 12, y0 + 300, 22, 36, 8).fillRoundedRect(R - 10, y0 + 300, 22, 36, 8); // mirrors
      });
      car('lada', 0x1565c0, 0xf5f7fa);   // the classic blue & white Addis Lada taxi
      car('carW', 0xeceff1, 0xcfd8dc);
      car('carR', 0xc62828, 0xb71c1c);
      this.gfx('bajaj', 324, 600, g => {
        const w = 300, x0 = 12, R = x0 + w;
        g.fillStyle(0x000000, 0.25).fillRoundedRect(x0 + 10, 40, w, 550, 70);
        g.fillStyle(0x111111).fillRoundedRect(x0 + w / 2 - 18, 4, 36, 90, 12)                                     // front wheel
          .fillRoundedRect(x0 - 10, 420, 30, 130, 10).fillRoundedRect(R - 20, 420, 30, 130, 10);                 // rear wheels
        g.fillStyle(0x1e88e5).fillRoundedRect(x0 + 50, 30, w - 100, 190, 80);                                   // front cowl
        g.fillStyle(0xfff59d).fillCircle(x0 + w / 2, 52, 18);
        g.fillStyle(0x1e88e5).fillRoundedRect(x0, 150, w, 430, { tl: 90, tr: 90, bl: 50, br: 50 });
        g.fillStyle(0x4fc3f7, 0.8).fillRoundedRect(x0 + 34, 160, w - 68, 80, 30);                                // windscreen
        g.fillStyle(0x212121).fillRoundedRect(x0 + 10, 240, w - 20, 330, { tl: 30, tr: 30, bl: 46, br: 46 });    // canopy
        g.lineStyle(5, 0x424242); for (let y = 290; y < 560; y += 50) g.lineBetween(x0 + 20, y, R - 20, y);
      });
      this.gfx('truck', 504, 1330, g => {
        const w = 480, x0 = 12, R = x0 + w;
        g.fillStyle(0x000000, 0.25).fillRoundedRect(x0 + 12, 16, w, 1300, 30);
        g.fillStyle(0x111111);
        for (const wy of [120, 820, 1020]) g.fillRoundedRect(x0 - 12, wy, 34, 170, 10).fillRoundedRect(R - 22, wy, 34, 170, 10);
        g.fillStyle(0x2e7d32).fillRoundedRect(x0 + 10, 4, w - 20, 340, { tl: 60, tr: 60, bl: 16, br: 16 });       // cab
        g.fillStyle(0xfff59d).fillRoundedRect(x0 + 30, 8, 80, 28, 10).fillRoundedRect(R - 110, 8, 80, 28, 10);
        g.fillStyle(0x37474f).fillRoundedRect(x0 + 40, 60, w - 80, 110, 20);                                     // windshield
        g.fillStyle(0x1b5e20).fillRoundedRect(x0 + 40, 190, w - 80, 130, 20);                                    // cab roof
        g.fillStyle(0x2e7d32).fillRoundedRect(x0 - 14, 150, 26, 50, 8).fillRoundedRect(R - 12, 150, 26, 50, 8); // mirrors
        g.fillStyle(0xf9a825).fillRect(x0, 360, w, 950);                                                         // cargo bed
        g.lineStyle(6, 0xf57f17); for (let y = 400; y < 1300; y += 60) g.lineBetween(x0, y, R, y);
        g.lineStyle(10, 0xe65100).strokeRect(x0 + 5, 365, w - 10, 940);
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
      this.gfx('officer', 190, 284, g => {
        g.fillStyle(0x000000, 0.3).fillEllipse(95, 272, 160, 22);                       // shadow
        g.fillStyle(0x1a237e).fillRoundedRect(58, 196, 32, 70, 8).fillRoundedRect(100, 196, 32, 70, 8); // navy trousers
        g.fillStyle(0x111111).fillEllipse(70, 268, 44, 16).fillEllipse(122, 268, 44, 16); // shoes
        g.fillStyle(0x6d4c41).fillCircle(95, 92, 14);                                      // neck
        g.fillStyle(0x81d4fa).fillEllipse(95, 152, 168, 150);                              // light blue shirt over a BIG belly
        g.fillStyle(0xb3e5fc, 0.7).fillEllipse(72, 142, 70, 64);                           // belly shine
        g.fillStyle(0x4fc3f7).fillEllipse(95, 210, 120, 26);                               // belly overhang shadow
        g.fillStyle(0x3e2723).fillRoundedRect(42, 204, 106, 14, 6);                        // belt (losing the fight)
        g.fillStyle(0xffd54f).fillRect(86, 202, 18, 18);                                   // buckle
        g.lineStyle(3, 0x4fc3f7).lineBetween(95, 96, 95, 200);                             // shirt placket
        g.fillStyle(0xffffff);[110, 134, 158, 182].forEach(y => g.fillCircle(95 + (y - 146) * 0.03, y, 4.5)); // straining buttons
        g.fillStyle(0x4fc3f7).fillRect(48, 108, 28, 22);                                   // pocket
        g.fillStyle(0xffd54f).fillCircle(124, 116, 8);                                     // badge
        g.fillStyle(0x1a237e).fillRect(34, 92, 38, 10).fillRect(118, 92, 38, 10);          // epaulettes
        g.fillStyle(0x81d4fa).fillRoundedRect(4, 112, 30, 84, 14);                         // left arm (down)
        g.fillStyle(0x6d4c41).fillCircle(19, 200, 13);
        g.fillStyle(0x81d4fa).fillRoundedRect(156, 50, 30, 86, 14);                        // right arm raised: STOP
        g.fillStyle(0xffffff).fillCircle(171, 44, 16);                                     // white glove
        g.fillStyle(0x6d4c41).fillCircle(95, 64, 32);                                      // head
        g.fillStyle(0x111111).fillCircle(83, 60, 4).fillCircle(107, 60, 4);                // eyes
        g.fillStyle(0x111111).fillEllipse(95, 77, 34, 9);                                  // mustache
        g.fillStyle(0x3e2723).fillEllipse(95, 86, 14, 5);                                  // mouth
        g.fillStyle(0xffffff).fillEllipse(95, 28, 86, 32);                                 // traffic cap: white crown
        g.fillStyle(0x1a237e).fillRect(64, 30, 62, 13);                                    // navy band
        g.fillStyle(0x111111).fillEllipse(95, 46, 70, 13);                                 // black visor
        g.fillStyle(0xffd54f).fillCircle(95, 28, 7);                                       // cap badge
        g.lineStyle(2, 0xffffff).lineBetween(80, 98, 66, 124);                             // whistle cord
        g.fillStyle(0xbdbdbd).fillCircle(66, 126, 6);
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
      this.gfx('redatArm', 170, 64, g => {
        g.fillStyle(0x000000, 0.25).fillRoundedRect(4, 26, 120, 26, 12);        // shadow on the road
        g.fillStyle(0x7cb342).fillRoundedRect(0, 18, 62, 28, 12);               // green sleeve
        g.fillStyle(0x6d4c41).fillRoundedRect(52, 21, 70, 22, 11);              // forearm
        g.fillStyle(0x6d4c41).fillEllipse(132, 32, 40, 34);                     // open palm
        for (const [x, y] of [[146, 16], [154, 24], [156, 34], [152, 44]]) g.fillRoundedRect(x - 4, y - 5, 20, 10, 5); // fingers
        g.fillRoundedRect(122, 8, 10, 18, 5);                                   // thumb
      });
      // rain streaks (tiled) and headlight beam
      this.gfx('rain', 256, 256, g => {
        for (let i = 0; i < 70; i++) {
          const x = rand(0, 256), y = rand(0, 256), l = rand(26, 58);
          g.lineStyle(rand(1.5, 3), 0xb3e5fc, rand(0.35, 0.7)).lineBetween(x, y, x - l * 0.18, y + l);
        }
      });
      this.gfx('beam', 220, 320, g => {
        for (let i = 0; i < 10; i++) { const w = 20 + i * 10; g.fillStyle(0xfff59d, 0.07).fillTriangle(110, 320, 110 - w, 0, 110 + w, 0); }
        g.fillStyle(0xffffff, 0.7).fillCircle(110, 312, 10);
      });
      this.drawPetTexture('pet_dog', false);
      this.drawPetTexture('pet_cat', true);
      this.makeHostAvatar();
    }

    // Top-down stray, head towards the front of the bus. Dog: brown with floppy ears. Cat: orange tabby.
    drawPetTexture(key, cat) {
      const fur = cat ? 0xff9800 : 0x8d6e63, dark = cat ? 0xe65100 : 0x4e342e, light = cat ? 0xffe0b2 : 0xd7ccc8;
      this.gfx(key, 120, 150, g => {
        g.fillStyle(0x000000, 0.25).fillEllipse(64, 98, 70, 84);                           // shadow
        g.lineStyle(12, fur);                                                              // tail
        if (cat) { g.beginPath(); g.arc(84, 128, 22, Math.PI * 0.9, Math.PI * 2.1); g.strokePath(); }
        else g.lineBetween(60, 120, 60, 146);
        g.fillStyle(fur).fillEllipse(60, 92, 64, 78);                                      // body
        if (cat) { g.fillStyle(dark); for (const y of [72, 88, 104]) g.fillRect(36, y, 48, 6); }
        else g.fillStyle(dark).fillEllipse(70, 98, 26, 22);                                 // patch
        if (cat) g.fillStyle(fur).fillTriangle(26, 30, 34, 0, 52, 22).fillTriangle(94, 30, 86, 0, 68, 22); // pointy ears
        g.fillStyle(fur).fillCircle(60, 40, 32);                                           // head
        if (!cat) g.fillStyle(dark).fillEllipse(28, 46, 20, 44).fillEllipse(92, 46, 20, 44); // floppy ears
        g.fillStyle(light).fillEllipse(60, 54, 34, 24);                                    // muzzle
        g.fillStyle(0x111111).fillCircle(48, 34, 5).fillCircle(72, 34, 5);                // eyes
        g.fillStyle(0xffffff).fillCircle(50, 32, 2).fillCircle(74, 32, 2);
        g.fillStyle(cat ? 0xf48fb1 : 0x111111).fillTriangle(54, 46, 66, 46, 60, 53);       // nose
        if (cat) { g.lineStyle(2, 0xffffff, 0.8); for (const d of [-1, 1]) { g.lineBetween(60 + d * 10, 54, 60 + d * 32, 48); g.lineBetween(60 + d * 10, 57, 60 + d * 32, 60); } }
        else g.fillStyle(0xe57373).fillEllipse(60, 64, 12, 12);                            // tongue out
      });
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
        const dy = cy + DOOR.y;
        g.fillStyle(0x37474f).fillRect(ox + w - 26, dy - 115, 26, 230);
        g.fillStyle(0x90a4ae).fillRect(ox + w - 2, dy - 122, 6, 480);
        g.fillStyle(P.body).fillRect(ox + w + 4, dy + 118, 14, 232);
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
        // battery box + tricolor pillow, right behind the front passenger (window) seat
        const bx = cx + 125, by = cy - 260;
        g.fillStyle(0x000000, 0.3).fillRoundedRect(bx - 80 + 5, by - 46 + 6, 160, 92, 12);
        g.fillStyle(0x78909c).fillRoundedRect(bx - 80, by - 46, 160, 92, 12);
        g.lineStyle(3, 0x607d8b); for (let x = bx - 70; x < bx + 75; x += 16) g.lineBetween(x, by - 41, x, by + 41);
        g.fillStyle(0x2e7d32).fillRoundedRect(bx - 60, by - 35, 120, 24, { tl: 12, tr: 12, bl: 0, br: 0 });
        g.fillStyle(0xfdd835).fillRect(bx - 60, by - 11, 120, 22);
        g.fillStyle(0xd32f2f).fillRoundedRect(bx - 60, by + 11, 120, 24, { tl: 0, tr: 0, bl: 12, br: 12 });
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
        img.onerror = () => { }; // keep fallback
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
      this.queue.forEach(q => mark(q.user)); mark(this.redat);
      keys.filter(k => !active.has(k) && this.t - this.avatarSeen.get(k) > 30)
        .sort((a, b) => this.avatarSeen.get(a) - this.avatarSeen.get(b))
        .slice(0, keys.length - CONFIG.maxAvatarTextures)
        .forEach(k => { this.textures.remove(k); this.avatarSeen.delete(k); });
    }

    // ================================================== World ==============
    buildRoad() {
      this.road = this.add.tileSprite(W / 2, H / 2, W, H, 'road').setDepth(0);
      this.props = [];
      for (let i = 0; i < 6; i++) this.props.push(this.add.image(0, 0, 'tree').setDepth(1).setData('side', 'R'));
      for (let i = 0; i < 4; i++) this.props.push(this.add.image(0, 0, 'kiosk0').setDepth(1).setData('side', 'K'));
      for (let i = 0; i < 4; i++) this.props.push(this.add.image(0, 0, 'pothole').setDepth(1).setData('side', 'P')); // worn road in the oncoming lane
      this.props.forEach((p, i) => this.placeProp(p, (i % 7) * 300 - 100 + rand(0, 120)));
      this.traffic = []; this.hazards = [];
      this.speedlines = this.add.tileSprite(W / 2, H / 2, W, H, 'speedlines').setDepth(3.5).setAlpha(0);
      this.officer = this.add.image(OFFICER_X, -300, 'officer').setOrigin(0.5, 1).setScale(0.9).setDepth(8.5).setVisible(false);
      this.cones = [this.add.image(0, -200, 'cone').setDepth(8.4).setVisible(false), this.add.image(0, -200, 'cone').setDepth(8.4).setVisible(false)];
      this.officerScroll = false;
    }

    placeProp(p, y) {
      const side = p.getData('side');
      if (side === 'R') p.setTexture('tree').setPosition(rand(838, 870), y).setScale(rand(0.7, 0.95)).setAngle(rand(0, 360));
      else if (side === 'P') p.setPosition(rand(-40, 220), y).setScale(rand(0.9, 1.3)).setAngle(rand(-20, 20));
      else p.setTexture('kiosk' + Math.floor(rand(0, 3))).setPosition(rand(1010, 1050), y).setAngle(0).setScale(1);
    }

    buildBus() {
      this.busShadow = this.add.rectangle(BUS_X + 14, BUS_Y + 18, BUS_W * BUS_S, BUS_H * BUS_S, 0x000000, 0.28).setDepth(4);
      this.bus = this.add.container(BUS_X, BUS_Y).setDepth(5).setScale(BUS_S);
      this.busImg = this.add.image(0, 0, 'bus');
      this.busGold = this.add.image(0, 0, 'busGold').setAlpha(0);
      this.bus.add([this.busImg, this.busGold]);
      this.bus.add(this.add.text(0, -540, 'ቦሌ ⇄ ፒያሳ', style(30, '#0d47a1', { stroke: '#e3f2fd', strokeThickness: 4 })).setOrigin(0.5));
      this.bus.add(this.add.text(28, -260, 'BATTERY', style(16, '#80deea')).setOrigin(0.5).setAngle(-90));
      this.bus.add(this.add.text(DOOR.x + 2, DOOR.y - 135, 'DOOR', style(16, '#b0bec5')).setOrigin(0.5).setAngle(90));

      // driver
      const d = this.seatViewBase(-150, -420, 0x42a5f5);
      d.av.setTexture('drv_host').setDisplaySize(88, 88);
      d.name.setText('ሹፌር DRIVER').setColor('#90caf9');
      d.c.setVisible(true);

      // passenger seats
      for (const s of this.seats) {
        const st = SEAT_STYLE[s.type], ring = s.ring || st.ring, ph = s.ph || st.ph, size = s.size || 88;
        s.ph = this.add.container(s.x, s.y);
        s.ph.add(this.add.image(0, 0, 'ringDash').setTint(ring).setAlpha(0.55).setDisplaySize(size + 4, size + 4));
        if (ph) s.ph.add(this.add.text(0, 0, ph, style(s.type === 'terf' ? 26 : 22, hex(ring), { strokeThickness: 4 })).setOrigin(0.5));
        this.bus.add(s.ph);
        s.view = this.seatViewBase(s.x, s.y, ring, size);
      }

      // Redat at the sliding door: door duty, the seat nobody wants
      this.wy = this.seatViewBase(DOOR.x, DOOR.y, 0x9e9e9e, 92);
      this.wy.badge = this.add.text(0, -70, '🚪 ረዳት', style(24, '#cfd8dc')).setOrigin(0.5);
      this.wy.cut = this.add.text(0, 80, '', style(16, '#eceff1')).setOrigin(0.5, 0);
      this.wy.c.add([this.wy.badge, this.wy.cut]);
      this.wy.ph = this.add.container(DOOR.x, DOOR.y);
      this.wy.ph.add([
        this.add.image(0, 0, 'ringDash').setTint(0x9e9e9e).setDisplaySize(96, 96),
        this.add.text(0, 0, '🚪', style(38)).setOrigin(0.5),
        this.add.text(0, -70, 'ረዳት', style(24, '#cfd8dc')).setOrigin(0.5),
        this.add.text(0, 72, 'door duty:\nnext bumped', style(15, '#eceff1')).setOrigin(0.5),
      ]);
      this.bus.add(this.wy.ph);
      this.redatArm = this.add.image(0, 0, 'redatArm').setOrigin(0.04, 0.5).setDepth(9.6).setScale(0, 0.9).setVisible(false);
      this.armSignaled = false;

      // headlights (flash on every honk) and windshield wipers (sweep while it rains)
      this.beams = [-188, 188].map(x => this.add.image(x, -598, 'beam').setOrigin(0.5, 1).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0));
      this.wipers = [-110, 45].map(x => this.add.rectangle(x, -494, 92, 6, 0x212121).setOrigin(0, 0.5).setAngle(-176));
      this.bus.add([...this.beams, ...this.wipers]);
      for (const id of TERF_IDS) {
        const v = this.seatById[id].view;
        v.umb = this.add.text(-v.size / 2 + 2, -v.size / 2 + 4, '☂️', style(44)).setOrigin(0.5).setVisible(false);
        v.c.add(v.umb);
      }
    }

    seatViewBase(x, y, ringColor, size = 88) {
      const c = this.add.container(x, y).setVisible(false);
      const ring = this.add.image(0, 0, 'ring').setTint(ringColor).setDisplaySize(size + 14, size + 14);
      const av = this.add.image(0, 0, 'drv_host').setDisplaySize(size, size);
      const name = this.add.text(0, size / 2 + 14, '', style(20)).setOrigin(0.5);
      const dest = this.add.text(0, -size / 2 - 13, '', style(16)).setOrigin(0.5);
      const lock = this.add.text(size / 2 - 6, -size / 2 + 6, '🔒', style(24)).setOrigin(0.5).setVisible(false);
      c.add([ring, av, name, dest, lock]);
      this.bus.add(c);
      return { c, ring, av, name, dest, lock, size };
    }

    // ================================================== Gift guide =========
    // A floating card in the top-right corner. Labels follow GIFT_GUIDE; the row of a gift pulses when it's sent.
    buildGiftGuide() {
      const x = 822, y = 276, w = 246, rowH = 80, h = 62 + GIFT_GUIDE.length * rowH + 14;
      const c = this.add.container(x, y).setDepth(10);
      const bg = this.add.graphics();
      bg.fillStyle(0x000000, 0.35).fillRoundedRect(6, 8, w, h, 22);
      bg.fillStyle(0x0b1220, 0.86).fillRoundedRect(0, 0, w, h, 22);
      bg.lineStyle(3, 0xff80ab, 0.9).strokeRoundedRect(0, 0, w, h, 22);
      c.add([bg, this.add.text(w / 2, 32, '🎁 GIFTS', style(28, '#ff80ab')).setOrigin(0.5)]);
      this.guideRows = {};
      GIFT_GUIDE.forEach((g, i) => {
        const ry = 62 + i * rowH + rowH / 2;
        const hl = this.add.rectangle(w / 2, ry, w - 16, rowH - 6, 0xff80ab, 0.35).setAlpha(0);
        const icon = this.add.text(34, ry, g.icon, style(40)).setOrigin(0.5);
        const name = this.add.text(66, ry - 17, g.name, style(19, '#ffd54f', { align: 'left' })).setOrigin(0, 0.5);
        const what = this.add.text(66, ry + 13, g.does, style(17, '#e3f2fd', { align: 'left', lineSpacing: -2 })).setOrigin(0, 0.5);
        for (const t of [name, what]) t.setScale(Math.min(1, (w - 74) / Math.max(1, t.width)));
        c.add([hl, icon, name, what]);
        this.guideRows[g.id] = { hl, icon };
      });
      this.guide = c;
      this.tweens.add({ targets: c, y: y - 6, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.InOut' }); // gentle float
    }
    flashGuide(id) {
      const r = this.guideRows && this.guideRows[id];
      if (!r) return;
      this.tweens.killTweensOf([r.hl, r.icon]);
      r.hl.setAlpha(1); r.icon.setScale(1);
      this.tweens.add({ targets: r.hl, alpha: 0, duration: 2500, ease: 'Quad.In' });
      this.tweens.add({ targets: r.icon, scale: 1.35, duration: 180, yoyo: true, repeat: 2 });
    }

    // ================================================== Queue UI ===========
    buildQueueUI() {
      const g = this.add.graphics().setDepth(9);
      g.fillStyle(0x0b1220, 0.62).fillRoundedRect(822, 852, 246, 1004, 22);
      g.lineStyle(3, 0xfdd835, 0.8).strokeRoundedRect(822, 852, 246, 1004, 22);
      this.add.text(945, 884, '🚏 ፌርማታ', style(30, '#fdd835')).setOrigin(0.5).setDepth(10);
      this.queueTitle = this.add.text(945, 920, 'ROADSIDE · 0', style(20, '#fff59d')).setOrigin(0.5).setDepth(10);
      this.qSlots = [];
      for (let i = 0; i < QUEUE_SLOTS; i++) {
        const y = QUEUE_Y0 + i * QUEUE_STEP, c = this.add.container(945, y).setDepth(10).setVisible(false);
        const ring = this.add.image(0, 0, 'ring').setDisplaySize(94, 94);
        const av = this.add.image(0, 0, 'drv_host').setDisplaySize(80, 80);
        const name = this.add.text(0, 54, '', style(19)).setOrigin(0.5);
        const wave = this.add.text(48, -30, '👋', style(30)).setOrigin(0.5, 0.9);
        const star = this.add.text(-46, -32, '⭐', style(24)).setOrigin(0.5).setVisible(false);
        c.add([ring, av, name, wave, star]);
        this.qSlots.push({ c, ring, av, name, wave, star, y });
      }
      this.queueMore = this.add.text(945, 1822, '', style(22, '#fff59d')).setOrigin(0.5).setDepth(10);
      this.queueHint = this.add.text(945, 1300, 'Comment\n!taxi\nto wave\ndown the\ntaxi 👋', style(28, '#ffffff', { lineSpacing: 6 })).setOrigin(0.5).setDepth(10);
    }

    queueSlotPos(i) { return { x: 945, y: QUEUE_Y0 + Math.min(i, QUEUE_SLOTS - 1) * QUEUE_STEP }; }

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
      g.fillStyle(0x0b1220, 0.8).fillRoundedRect(12, 10, 1056, 108, 22).fillRoundedRect(12, 124, 1056, 88, 20);
      // route sign (blue & white, like the real windshield boards)
      g.fillStyle(0xffffff).fillRoundedRect(320, 18, 440, 92, 14);
      g.fillStyle(0x1565c0).fillRoundedRect(320, 64, 440, 46, { tl: 0, tr: 0, bl: 14, br: 14 });
      this.add.text(36, 16, 'ታክሲ', style(40, '#fdd835')).setDepth(D);
      this.add.text(36, 64, 'ADDIS TAXI RUSH', style(20, '#ffffff')).setDepth(D);
      this.add.text(540, 41, 'BOLE ↔ PIYASSA', style(34, '#0d47a1', { stroke: '#ffffff', strokeThickness: 2 })).setOrigin(0.5).setDepth(D);
      this.nextText = this.add.text(540, 84, '', style(22, '#ffffff', { strokeThickness: 3, stroke: '#0d47a1' })).setOrigin(0.5).setDepth(D);
      this.add.rectangle(340, 104, 400, 4, 0x0d47a1).setOrigin(0, 0.5).setDepth(D);
      this.routeDots = STOPS.map((st, i) => this.add.circle(340 + i * (400 / (STOPS.length - 1)), 104, 3.5, 0xbbdefb).setDepth(D));
      this.routeMarker = this.add.circle(340, 104, 7, 0xfdd835).setStrokeStyle(2, 0x0d47a1).setDepth(D);
      // community gift goal: everyone's 💎 together → TURBO + ⭐ for everyone on board
      this.goalText = this.add.text(1050, 16, '', style(32, '#80d8ff')).setOrigin(1, 0).setDepth(D);
      this.add.text(1050, 56, '🎯 GIFT GOAL → ⚡ TURBO party', style(16, '#e1f5fe')).setOrigin(1, 0).setDepth(D);
      this.add.rectangle(790, 94, 260, 12, 0x263238).setOrigin(0, 0.5).setDepth(D);
      this.goalFill = this.add.rectangle(790, 94, 260, 12, 0x40c4ff).setOrigin(0, 0.5).setDepth(D).setScale(0, 1);
      this.connDot = this.add.circle(30, 102, 5, 0x9e9e9e).setDepth(D);
      this.connText = this.add.text(42, 102, '', style(14, '#cfd8dc', { strokeThickness: 2 })).setOrigin(0, 0.5).setDepth(D);

      // hype / turbo meter
      this.hypeLabel = this.add.text(30, 132, '❤️ HYPE', style(24, '#ff80ab')).setDepth(D);
      this.hypeMult = this.add.text(690, 132, 'x1.00', style(24, '#ffffff')).setOrigin(1, 0).setDepth(D);
      this.add.rectangle(30, 188, 660, 26, 0x263238).setOrigin(0, 0.5).setDepth(D);
      this.hypeFill = this.add.rectangle(30, 188, 660, 26, 0xff4081).setOrigin(0, 0.5).setDepth(D).setScale(0, 1);
      this.terfBox = this.add.rectangle(880, 168, 340, 76, 0x263238).setDepth(D).setStrokeStyle(3, 0xff7043);
      this.terfText = this.add.text(880, 150, 'ትርፍ TERF 0/4', style(26, '#ffab91')).setOrigin(0.5).setDepth(D);
      this.seatText = this.add.text(880, 188, '💺 0/16 seats', style(20, '#ffffff')).setOrigin(0.5).setDepth(D);

      // event ribbon (Trafik countdown / Contract timer)
      this.ribbonBg = this.add.rectangle(540, 240, 1056, 48, 0xd50000, 0.92).setDepth(D).setVisible(false);
      this.ribbonText = this.add.text(540, 240, '', style(26)).setOrigin(0.5).setDepth(D).setVisible(false);
      this.escBg = this.add.rectangle(540, 270, 600, 12, 0x263238).setDepth(D).setVisible(false);
      this.escFill = this.add.rectangle(240, 270, 600, 12, 0x00e676).setOrigin(0, 0.5).setDepth(D).setVisible(false);

      // leaderboard
      const lb = this.add.graphics().setDepth(D - 1);
      lb.fillStyle(0x0b1220, 0.72).fillRoundedRect(12, 276, 262, 450, 22);
      lb.lineStyle(3, 0xffd54f, 0.7).strokeRoundedRect(12, 276, 262, 450, 22);
      // Two separate ladders: 💎 gifted (top 2 ride in the front seats) and ⭐ earned by riding.
      const lbRow = y => ({
        name: this.add.text(26, y, '', style(19, '#ffffff', { align: 'left' })).setOrigin(0, 0.5).setDepth(D),
        score: this.add.text(262, y + 18, '', style(16, '#ffe082', { align: 'right' })).setOrigin(1, 0.5).setDepth(D),
      });
      this.add.text(143, 302, '💎 TOP GIFTERS', style(22, '#80d8ff')).setOrigin(0.5).setDepth(D);
      this.lbGift = [0, 1, 2].map(i => lbRow(334 + i * 44));
      this.lbSteal = this.add.text(143, 472, '', style(15, '#ffd54f', { lineSpacing: 2 })).setOrigin(0.5).setDepth(D);
      lb.lineStyle(2, 0xffd54f, 0.35).lineBetween(30, 504, 256, 504);
      this.add.text(143, 526, '⭐ TOP RIDERS', style(22, '#ffd54f')).setOrigin(0.5).setDepth(D);
      this.lbRide = [0, 1, 2].map(i => lbRow(558 + i * 44));
      this.lbRound = this.add.text(143, 702, '', style(15, '#b9f6ca')).setOrigin(0.5).setDepth(D);

      // floating gift guide, top right: gift icon + what it does
      this.buildGiftGuide();
      const tb = this.add.graphics().setDepth(D - 1);
      tb.fillStyle(0x0b1220, 0.82).fillRoundedRect(12, 1866, 1056, 44, 16);
      // how to ride: comments, likes, follows (bottom left, next to the roadside queue)
      tb.fillStyle(0x0b1220, 0.82).fillRoundedRect(12, 1758, 798, 98, 18);
      tb.lineStyle(3, 0x42a5f5, 0.8).strokeRoundedRect(12, 1758, 798, 98, 18);
      const fit = (t, maxW) => t.setScale(Math.min(1, maxW / Math.max(1, t.width)));
      fit(this.add.text(411, 1785, '💬 Comment !taxi or a stop (!bole !mega !piyassa…) → ride & earn ⭐', style(23, '#ffffff')).setOrigin(0.5).setDepth(D), 770);
      fit(this.add.text(411, 1828, '❤️ Likes → Hype & ⚡ Turbo (faster, 2x ⭐)   ·   ➕ Follow → skip the queue +50 ⭐', style(21, '#e3f2fd')).setOrigin(0.5).setDepth(D), 770);
      this.ticker = this.add.text(W, 1888, ROUTE_TEXT, style(19, '#ffe082', { align: 'left' })).setOrigin(0, 0.5).setDepth(D);

      // central announcement banner
      this.bannerC = this.add.container(540, 1000).setDepth(12).setVisible(false);
      this.bannerBg = this.add.graphics();
      this.bannerTitle = this.add.text(0, -26, '', style(62)).setOrigin(0.5);
      this.bannerSub = this.add.text(0, 44, '', style(30, '#ffffff')).setOrigin(0.5);
      this.bannerC.add([this.bannerBg, this.bannerTitle, this.bannerSub]);
      this.bannerQueue = []; this.bannerBusy = false;

      // floating text pool + speech bubbles (Trafik officer & driver)
      this.popPool = [];
      for (let i = 0; i < 40; i++) this.popPool.push(this.add.text(0, 0, '', style(30)).setOrigin(0.5).setDepth(11).setVisible(false));
      this.bubO = this.makeBubble(); this.bubD = this.makeBubble();
    }

    makeBubble() {
      const c = this.add.container(0, 0).setDepth(11.5).setVisible(false);
      const g = this.add.graphics();
      const t = this.add.text(0, 0, '', style(22, '#0b1220', { strokeThickness: 0, wordWrap: { width: 290 } })).setOrigin(0.5);
      c.add([g, t]);
      return { c, g, t, token: 0 };
    }

    say(b, x, y, text, secs = 2.2) {
      b.t.setText(text);
      const w = b.t.width + 36, h = b.t.height + 24;
      b.g.clear().fillStyle(0xffffff, 0.97).fillRoundedRect(-w / 2, -h / 2, w, h, 16)
        .fillTriangle(-w / 2 + 12, h / 2 - 16, -w / 2 - 22, h / 2 + 14, -w / 2 + 38, h / 2 - 2)
        .lineStyle(3, 0x0b1220, 0.9).strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
      b.c.setPosition(x, y).setVisible(true).setScale(0.5).setAlpha(1);
      this.tweens.add({ targets: b.c, scale: 1, duration: 220, ease: 'Back.Out' });
      const tok = ++b.token;
      this.time.delayedCall(secs * 1000, () => { if (b.token === tok) b.c.setVisible(false); });
    }

    buildFx() {
      this.fxCoins = this.add.particles(0, 0, 'coin', { speed: { min: 140, max: 340 }, angle: { min: 220, max: 320 }, gravityY: 650, lifespan: 900, scale: { start: 0.9, end: 0.4 }, emitting: false }).setDepth(11);
      this.fxConfetti = this.add.particles(0, 0, 'confetti', { speed: { min: 300, max: 750 }, angle: { min: 200, max: 340 }, gravityY: 700, lifespan: 2000, rotate: { start: 0, end: 720 }, tint: [0x2e7d32, 0xfdd835, 0xd32f2f, 0x42a5f5, 0xffffff], emitting: false }).setDepth(11);
      this.fxHearts = this.add.particles(0, 0, 'heart', { speedY: { min: -420, max: -220 }, speedX: { min: -80, max: 80 }, lifespan: 1500, scale: { start: 1, end: 0.4 }, alpha: { start: 1, end: 0 }, tint: [0xff4081, 0xff80ab, 0xf50057], emitting: false }).setDepth(11);
      this.fxSmoke = this.add.particles(0, 0, 'smoke', { speed: { min: 30, max: 120 }, lifespan: 900, scale: { start: 1.2, end: 3 }, alpha: { start: 0.6, end: 0 }, tint: 0x9e9e9e, emitting: false }).setDepth(6);
      this.exhaust = this.add.particles(BUS_X - 150, BUS_Y + BUS_H / 2 * BUS_S + 6, 'smoke', { speedY: { min: 50, max: 120 }, speedX: { min: -25, max: 25 }, lifespan: 1000, scale: { start: 0.6, end: 2.2 }, alpha: { start: 0.35, end: 0 }, tint: 0x9e9e9e, frequency: 140 }).setDepth(4);
      this.sparkle = this.add.particles(BUS_X, BUS_Y, 'dot', { lifespan: 900, scale: { start: 0.9, end: 0 }, alpha: { start: 1, end: 0 }, tint: [0xffd700, 0xfff59d, 0xffffff], frequency: 60, emitting: false, blendMode: 'ADD', emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(-BUS_W / 2 * BUS_S, -BUS_H / 2 * BUS_S, BUS_W * BUS_S, BUS_H * BUS_S) } }).setDepth(7);
    }

    buildWeather() {
      this.rainShade = this.add.rectangle(W / 2, H / 2, W, H, 0x0d1b2a).setDepth(7.9).setAlpha(0);
      this.rainFx = this.add.tileSprite(W / 2, H / 2, W, H, 'rain').setDepth(8).setAlpha(0);
      this.fxSplash = this.add.particles(0, 0, 'dot', { speed: { min: 120, max: 380 }, angle: { min: 200, max: 340 }, gravityY: 900, lifespan: 700, scale: { start: 0.9, end: 0.2 }, alpha: { start: 0.9, end: 0 }, tint: [0x81d4fa, 0xb3e5fc, 0xe1f5fe], emitting: false }).setDepth(6);
    }

    buildInput() {
      this.input.keyboard.on('keydown', e => {
        sfx.resume();
        if (e.key === 'd' || e.key === 'D' || e.key === '`') return this.toggleDebug();
        if (e.key === 'R' && e.shiftKey) return this.sim('R');
        if (e.key === 'm' || e.key === 'M') return this.sim('m');
        if (e.key === 'r') return this.sim('r');
        if (e.key === 'p' || e.key === 'P') return this.sim('p');
        if (e.key === 'w' || e.key === 'W') return this.sim('w');
        if (e.key === 'c' || e.key === 'C') return this.sim('c');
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
        if (ev.type === 'gift' || ev.type === 'follow') { if (this.bigQueue.length < 60) this.bigQueue.push(ev); continue; }
        this.safeHandle(ev);
      }
      // gifts & follows are played one at a time with a gap, so each one is readable on stream
      if (this.timers.big <= 0 && this.bigQueue.length) {
        const ev = this.bigQueue.shift();
        this.timers.big = ev.type === 'follow' ? CONFIG.bigEventGap.follow : (CONFIG.bigEventGap[ev.tier] || 2);
        this.safeHandle(ev);
      }
    }
    safeHandle(ev) { try { this.handleEvent(ev); } catch (err) { console.error('event failed', ev, err); } }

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
      const raw = String(c).trim().toLowerCase();
      const bang = raw.startsWith('!') ? raw.slice(1).replace(/[\s_.\-']/g, '') : null;
      if (bang !== null && /^(taxi|ታክሲ)/.test(bang)) return -1;
      for (let i = 0; i < STOPS.length; i++) {
        for (const a of STOPS[i].alias) {
          if (bang !== null && bang.startsWith(a)) return i;
          if (/[\u1200-\u137f]/.test(a) && raw.includes(a)) return i; // Amharic works without "!"
        }
      }
      if (raw.includes('ታክሲ')) return -1;
      return null;
    }

    // The next n stops the taxi will reach (it runs Bole → Piyassa → Bole …)
    routeAhead(n) {
      const out = []; let i = this.stopIdx, d = this.dir;
      for (let k = 0; k < n; k++) {
        let j = i + d;
        if (j < 0 || j >= STOPS.length) { d = -d; j = i + d; }
        out.push(j); i = j;
        if (i === STOPS.length - 1) d = -1; else if (i === 0) d = 1;
      }
      return out;
    }
    legsTo(dest) { const a = this.routeAhead(STOPS.length * 2); const k = a.indexOf(dest); return k < 0 ? a.length : k + 1; }
    randomDest() { return pick(this.routeAhead(6).slice(1)); } // !taxi = a ride of 2-6 stops

    onCommand(user, comment) {
      let dest = this.parseDest(comment);
      if (dest === null) return;
      const now = performance.now();
      if (now - user.lastCmd < CONFIG.commentCooldownMs) return;
      user.lastCmd = now;
      if (dest === -1) dest = this.randomDest();
      if (this.redat === user) { this.popup(this.doorWorld(), STOPS[dest].am + '! ' + STOPS[dest].en + '!', '#b2ff59', 40); return; }
      const seat = this.seatOfUser(user.id);
      if (seat && seat.occupant.throne) { this.popup(this.seatWorld(seat), `${STOPS[dest].am}! 👑`, '#ffd54f', 30); return; } // thrones ride all session
      if (seat) {
        if (dest !== seat.occupant.dest) { const p = seat.occupant; p.dest = dest; p.maxLegs = p.legs + this.legsTo(dest) + 1; this.renderSeat(seat); this.popup(this.seatWorld(seat), '→ ' + STOPS[dest].en, hex(STOPS[dest].color), 28); }
        return;
      }
      const qi = this.queue.findIndex(q => q.user === user);
      if (qi >= 0) { this.queue[qi].dest = dest; return; }
      this.enqueue({ user, dest });
    }

    enqueue(q, front = false) {
      if (this.queue.some(e => e.user === q.user) || this.redat === q.user) return;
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
      if (this.pet && this.pet.phase === 'blocking') this.pet.likes += count;
      if (this.turboT <= 0) { this.hype = Math.min(100, this.hype + count * CONFIG.likePower); if (this.hype >= 100) this.startTurbo(); }
      if (this.t - (this.lastHeart || 0) > 0.5) { this.lastHeart = this.t; this.fxHearts.explode(Math.min(10, 2 + Math.floor(count / 5)), rand(870, 1020), 1540); }
    }

    onFollow(user) {
      user.score += CONFIG.followBonus;
      this.toast(`➕ ${trunc(user.name, 14)} followed! +${CONFIG.followBonus} ⭐`, '#80d8ff', 32);
      const seat = this.seatOfUser(user.id);
      if (seat || this.redat === user) return;
      this.removeFromQueue(user);
      this.enqueue({ user, dest: this.randomDest() }, true);
    }

    onGift(user, ev) {
      const count = Math.max(1, ev.count | 0), diamonds = Math.max(1, ev.diamonds | 0), total = diamonds * count;
      // Gifts count only toward 💎 (gifter ladder, front seats, community goal), never toward ⭐ rider points.
      user.gifted += total; user.giftAt = this.t;
      sfx.coin();
      const name = String(ev.gift || 'Gift');

      // any gift buys the Redat off door duty
      if (this.redat === user) {
        this.redat = null; this.renderRedat();
        this.toast(`🎁 ${trunc(user.name, 12)} bought their way off the door!`, '#b2ff59', 30);
      }
      this.syncThrones(true);
      const seatGifter = () => { const s = this.seatOfUser(user.id); if (!(s && s.occupant.throne)) this.giftSeat(user); };

      this.flashGuide(ev.tier === 'large' ? 'large' : giftIs(name, CONFIG.potholeGifts) ? 'potholes' : giftIs(name, CONFIG.rainGifts) ? 'rain'
        : giftIs(name, CONFIG.petGifts) ? 'pet' : ev.tier === 'medium' ? 'medium' : 'small');
      if (ev.tier === 'large') {
        this.startContract(user, name);
        seatGifter();
      } else {
        if (this.contractT > 0) { // the whole chat can keep a Contract going
          this.contractT = Math.min(CONFIG.contractMax, this.contractT + CONFIG.contractGiftExtend);
          this.toast(`👑 +${CONFIG.contractGiftExtend}s Contract · thanks ${trunc(user.name, 12)}!`, '#ffd54f', 28);
        }
        if (giftIs(name, CONFIG.potholeGifts)) {
          this.potholeStorm(user, name);
          seatGifter();
        } else if (giftIs(name, CONFIG.rainGifts)) {
          this.startRain(user);
          seatGifter();
        } else if (giftIs(name, CONFIG.petGifts)) {
          this.startPet(user, /cat|kitten|paws/i.test(name) ? 'cat' : /dog|corgi|pupp/i.test(name) ? 'dog' : pick(['cat', 'dog']));
          seatGifter();
        } else if (ev.tier === 'medium') {
          this.banner(`🚨 ${name.toUpperCase()}!`, `${trunc(user.name, 16)} called the Trafik!`, 0xd50000, 1800);
          seatGifter();
          this.startTrafik(user);
        } else {
          this.toast(`🌹 ${trunc(user.name, 14)} · ${name}${count > 1 ? ' x' + count : ''}`, '#ff80ab', 34);
          if (CONFIG.trafikBribe && this.trafikActive() && this.terfCount() > 0) this.resolveTrafik(false, false, user, name);
          if (this.rainT > 0 && !this.umbrellas) this.giveUmbrellas(user);
          seatGifter();
        }
      }
      this.addToGoal(total);
    }

    // Everyone's 💎 fill one shared goal. Reaching it throws a TURBO party for the whole bus.
    addToGoal(n) {
      const g = this.goal;
      g.have += n;
      if (g.have < g.at) return;
      g.have -= g.at;
      g.at = Math.round(g.at * CONFIG.goalGrowth / 50) * 50;
      g.have = Math.min(g.have, Math.floor(g.at / 2)); // one huge gift completes one goal, not several
      this.banner('🎉 GIFT GOAL! ግብ ተሳካ!', `Everyone on board +${CONFIG.goalBonus} ⭐ · TURBO!`, 0x0091ea, 2400);
      this.fxConfetti.explode(120, 540, 900);
      sfx.fanfare();
      this.seats.forEach(s => { const p = s.occupant; if (p && !p.throne) { p.user.score += CONFIG.goalBonus; this.popup(this.seatWorld(s), `+${CONFIG.goalBonus}⭐`, '#80d8ff', 24); } });
      if (this.turboT <= 0) this.startTurbo(); else this.turboT = CONFIG.turboSeconds;
    }

    // ================================================== Seats =============
    seatOfUser(id) { return this.seats.find(s => s.occupant && s.occupant.user.id === id) || null; }
    freeSeat(order) { for (const id of order) { const s = this.seatById[id]; if (!s.occupant) return s; } return null; }
    seatWorld(s) { return { x: BUS_X + s.cx * BUS_S, y: BUS_Y + s.y * BUS_S + this.bounce.y }; }
    driverWorld() { return { x: BUS_X - 150 * BUS_S, y: BUS_Y - 420 * BUS_S + this.bounce.y }; }
    doorWorld() { return { x: BUS_X + DOOR.x * BUS_S, y: BUS_Y + DOOR.y * BUS_S }; }
    terfCount() { return TERF_IDS.reduce((n, id) => n + (this.seatById[id].occupant ? 1 : 0), 0); }
    seatedCount() { return this.seats.reduce((n, s) => n + (s.occupant ? 1 : 0), 0); }
    fareMult() { return (this.contractT > 0 ? 3 : 1) * (this.turboT > 0 ? 2 : 1 + this.hype / 200) }
    speedMult() { return (this.turboT > 0 ? 1.8 : 1 + this.hype / 200) * (this.contractT > 0 ? 1.25 : 1) * (this.rainT > 0 ? CONFIG.rainSpeed : 1) }

    renderSeat(s) {
      const p = s.occupant, show = p && !p.arriving, v = s.view;
      v.c.setVisible(!!show);
      s.ph.setVisible(!p && !s.hidden);
      if (!show) return;
      v.av.setTexture(this.avatarKey(p.user)).setDisplaySize(v.size, v.size);
      v.name.setText(trunc(p.user.name, 10));
      if (p.throne) v.dest.setText(`${s.id === 'F1' ? '👑' : '🥈'} ${fmt(p.user.gifted)} 💎`).setColor(s.id === 'F1' ? '#ffd54f' : '#eceff1');
      else v.dest.setText('▸' + STOPS[p.dest].short).setColor(hex(STOPS[p.dest].color));
      v.lock.setVisible(!!p.locked && !p.throne);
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
      const img = this.add.image(from.x, from.y, this.avatarKey(user)).setDisplaySize(76, 76).setDepth(8);
      const finish = () => { if (opts.fade) this.tweens.add({ targets: img, alpha: 0, duration: 400, onComplete: () => img.destroy() }); else img.destroy(); opts.done && opts.done(); };
      const leg2 = () => this.tweens.add({ targets: img, x: to.x, y: to.y, duration: opts.d2 || 550, ease: 'Sine.InOut', onComplete: finish });
      if (opts.via) this.tweens.add({ targets: img, x: opts.via.x, y: opts.via.y, duration: opts.d1 || 500, ease: 'Sine.Out', onComplete: leg2 });
      else leg2();
    }

    boardPassenger(user, dest, seat, opts = {}) {
      const throne = !!opts.throne;
      const p = { user, dest, seat, locked: !!opts.locked || throne, throne, legs: 0, maxLegs: throne ? Infinity : this.legsTo(dest) + 1, arriving: true };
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
          if (p.throne) { this.fxConfetti.explode(30, this.seatWorld(seat).x, this.seatWorld(seat).y); return; }
          if (p.locked) this.popup(this.seatWorld(seat), '🔒 LOCKED', '#ffd54f', 24, 0.35);
          this.collectFare(p);
          if (this.seatedCount() === this.seats.length && this.redat && this.t - (this.lastFullCall || 0) > 20) { this.lastFullCall = this.t; this.popup(this.doorWorld(), 'ሞልቷል! FULL!', '#b2ff59', 40); }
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
      this.flyAvatar(p.user, this.seatWorld(from), this.seatWorld(to), { d2: 650, done: () => { if (to.occupant === p) { p.arriving = false; this.renderSeat(to); } } });
    }

    alight(p, atDest) {
      const seat = p.seat;
      if (seat.occupant !== p) return;
      const from = this.seatWorld(seat);
      this.vacate(seat);
      if (atDest) {
        const bonus = Math.round(CONFIG.destBonus * SEAT_STYLE[seat.type].mult * this.fareMult());
        p.user.score += bonus;
        this.popup(from, `ወራጅ! +${bonus}⭐`, '#b9f6ca', 28);
      }
      const door = this.doorWorld();
      this.flyAvatar(p.user, from, { x: door.x + 120, y: door.y + rand(200, 500) }, { via: door, fade: true });
    }

    bumpPassenger(p, toBack = false, label = 'BUMPED! 😱') {
      const seat = p.seat, from = this.seatWorld(seat);
      this.vacate(seat);
      this.popup(from, label, '#ff5252', 30);
      this.flyAvatar(p.user, from, this.queueSlotPos(toBack ? QUEUE_SLOTS - 1 : 0), { via: this.doorWorld(), done: () => this.enqueue({ user: p.user, dest: p.dest }, !toBack) });
    }

    pickVictim() {
      const c = this.seats.filter(s => s.occupant && !s.occupant.locked && !s.occupant.arriving).map(s => s.occupant);
      const plain = c.filter(p => p.user.gifted === 0);
      const terf = plain.filter(p => p.seat.type === 'terf');
      return terf.length ? pick(terf) : plain.length ? pick(plain) : c.length ? pick(c) : null;
    }

    // Gift (or Rider of the Round): board now, bumping someone if full, and lock the seat.
    // The bumped rider is sent to the door: door duty is the price of not having a locked seat.
    giftSeat(user, from = null) {
      const cur = this.seatOfUser(user.id);
      if (cur) {
        const p = cur.occupant;
        if (p.throne) return;
        p.locked = true;
        let better = null;
        if (cur.type === 'standard') better = this.freeSeat(['BAT']);
        if (cur.type === 'terf') better = this.freeSeat(['BAT', ...STANDARD_IDS]);
        if (better && !p.arriving) this.moveSeat(p, cur, better);
        else this.renderSeat(cur);
        this.popup(this.seatWorld(better || cur), '🔒 SEAT LOCKED', '#ffd54f', 28);
        return;
      }
      if (this.redat === user) { this.redat = null; this.renderRedat(); }
      this.removeFromQueue(user);
      let seat = this.freeSeat(ORDER_GIFT);
      if (!seat) {
        const v = this.pickVictim();
        if (v) { seat = v.seat; this.bumpToDoor(v, `${trunc(user.name, 10)} took the seat`); }
      }
      if (seat) this.boardPassenger(user, this.randomDest(), seat, { from: from || { x: W + 60, y: this.doorWorld().y }, locked: true });
      else this.enqueue({ user, dest: this.randomDest() }, true);
    }

    // ================================================== Front seats (💎 thrones) ====
    throneUser(id) { const p = this.seatById[id].occupant; return p && p.throne ? p.user : null; }

    // Ranked by session 💎. On a tie the current holder keeps the seat: taking it needs strictly more.
    rankGifters() {
      const f1 = this.throneUser('F1'), f2 = this.throneUser('F2');
      const inc = u => (u === f1 ? 2 : u === f2 ? 1 : 0);
      return [...this.users.values()].filter(u => u.gifted > 0)
        .sort((a, b) => (b.gifted - a.gifted) || (inc(b) - inc(a)) || ((a.giftAt || 0) - (b.giftAt || 0)));
    }

    // Take a user out of wherever they are (seat, queue, door) and return where they were on screen.
    liftUser(u) {
      const s = this.seatOfUser(u.id);
      if (s) { const pos = this.seatWorld(s); this.vacate(s); return pos; }
      const qi = this.queue.findIndex(q => q.user === u);
      if (qi >= 0) { const pos = this.queueSlotPos(qi); this.removeFromQueue(u); return pos; }
      if (this.redat === u) { this.redat = null; this.renderRedat(); return this.doorWorld(); }
      return { x: W + 60, y: this.doorWorld().y };
    }

    // Put the top 2 gifters in the front seats (window = #1, next to the driver = #2).
    syncThrones(announce = true) {
      const [a = null, b = null] = this.rankGifters();
      const want = { F1: a, F2: b }, cur = { F1: this.throneUser('F1'), F2: this.throneUser('F2') };
      if (want.F1 === cur.F1 && want.F2 === cur.F2) { THRONE_IDS.forEach(id => this.seatById[id].occupant && this.renderSeat(this.seatById[id])); return; }
      const from = new Map();
      for (const id of THRONE_IDS) { const s = this.seatById[id]; if (s.occupant) { from.set(s.occupant.user, this.seatWorld(s)); this.vacate(s); } }
      // lift the new top 2 out first, so a demoted gifter can't bump them out of their old seat
      for (const u of [want.F1, want.F2]) if (u && !from.has(u)) from.set(u, this.liftUser(u));
      // whoever dropped out of the top 2 gets a normal locked seat
      for (const u of [cur.F1, cur.F2]) {
        if (!u || u === want.F1 || u === want.F2) continue;
        const pos = from.get(u);
        if (announce) this.popup(pos, 'DETHRONED 😱', '#ff8a80', 30);
        this.giftSeat(u, pos);
      }
      for (const id of THRONE_IDS) {
        const u = want[id];
        if (!u) continue;
        this.boardPassenger(u, null, this.seatById[id], { from: from.get(u), throne: true });
        if (u !== cur[id]) this.throneSince[id] = this.t;
      }
      if (!announce) return;
      if (want.F1 && want.F1 !== cur.F1) {
        const sub = cur.F1 && cur.F1 !== want.F1 ? `${trunc(want.F1.name, 12)} stole it from ${trunc(cur.F1.name, 10)}!` : `${trunc(want.F1.name, 14)} · ${fmt(want.F1.gifted)} 💎`;
        this.banner('👑 #1 · WINDOW SEAT', sub, 0xff8f00, 2400);
        sfx.fanfare(); this.cameras.main.shake(250, 0.005);
      } else if (want.F2 && want.F2 !== cur.F2) {
        this.toast(`🥈 ${trunc(want.F2.name, 12)} takes the seat by the driver · ${fmt(want.F2.gifted)} 💎`, '#eceff1', 30);
        sfx.horn();
      }
    }

    // ================================================== Redat ============
    // Door duty is the chore nobody wants: hanging out of the door, shouting stops, for a tiny wage.
    // Who gets it: the latest rider bumped out of their seat, the first Terf rider the Trafik catches,
    // or (when the door is empty) a random unlocked rider drafted at a stop. Gifters are never drafted,
    // and any gift buys you off the door. After a few stops the shift ends and the Redat boards first.
    canDraft(u) { return !!u && u.gifted <= 0 && !u.shield; }

    setRedat(user, why) {
      if (this.redat === user) return;
      const s = this.seatOfUser(user.id);
      if (s) this.vacate(s);
      this.removeFromQueue(user);
      const old = this.redat;
      this.redat = user; this.redatStops = 0;
      this.renderRedat();
      this.banner('🚪 ረዳት DOOR DUTY 😩', `${trunc(user.name, 16)} · ${why}`, 0x455a64, 1800);
      sfx.fail();
      if (old) this.releaseRedat(old, 'replaced');
    }

    // old Redat goes back to being a passenger at the front of the queue
    releaseRedat(u, why) {
      if (this.redat === u) { this.redat = null; this.renderRedat(); }
      const pay = why === 'shift' ? CONFIG.redatShiftPay : 0;
      u.score += pay;
      this.popup(this.doorWorld(), `${trunc(u.name, 10)} is free!${pay ? ` +${pay}⭐` : ''}`, '#ccff90', 26, 0.4);
      this.enqueue({ user: u, dest: this.randomDest() }, true);
    }

    draftRedat() {
      const c = this.seats.filter(s => s.occupant && !s.occupant.locked && !s.occupant.arriving && this.canDraft(s.occupant.user)).map(s => s.occupant);
      if (this.seatedCount() < CONFIG.redatDraftMin || !c.length) return;
      const terf = c.filter(p => p.seat.type === 'terf');
      const p = pick(terf.length ? terf : c);
      this.setRedat(p.user, 'drafted to work the door! (gift = escape)');
    }

    // a seat steal: the victim is thrown out to the door, or back to the queue if they can't be drafted
    bumpToDoor(p, why) {
      if (!this.canDraft(p.user)) { this.bumpPassenger(p); return; }
      const seat = p.seat, from = this.seatWorld(seat);
      this.vacate(seat);
      this.popup(from, 'BUMPED! 😱', '#ff5252', 30);
      this.flyAvatar(p.user, from, this.doorWorld(), {});
      this.setRedat(p.user, `${why} · now on door duty`);
    }

    renderRedat() {
      const u = this.redat;
      this.wy.c.setVisible(!!u); this.wy.ph.setVisible(!u);
      if (!u) return;
      this.wy.av.setTexture(this.avatarKey(u)).setDisplaySize(this.wy.size, this.wy.size);
      this.wy.name.setText(trunc(u.name, 8)).setY(this.wy.size / 2 + 14);
      this.wy.dest.setText('');
      this.renderRedatShift();
    }
    renderRedatShift() {
      if (!this.redat) return;
      const left = Math.max(1, CONFIG.redatShiftStops - this.redatStops);
      this.wy.cut.setText(`door duty 😩\n${left} stop${left > 1 ? 's' : ''} left`).setY(this.wy.size / 2 + 30);
    }

    // Every stop ridden earns ⭐ (seat mult x hype/turbo/contract). The front seats are status, not ⭐.
    collectFare(p) {
      if (p.throne) return;
      const fare = Math.max(1, Math.round(CONFIG.baseFare * SEAT_STYLE[p.seat.type].mult * this.fareMult()));
      p.user.score += fare;
      const pos = this.seatWorld(p.seat);
      this.popup(pos, `+${fare}⭐`, this.contractT > 0 ? '#ffd700' : '#ffe082', 26);
      this.fxCoins.explode(3, pos.x, pos.y);
      sfx.coin();
    }

    // Every 10 minutes the best ⭐ rider who is still around wins a locked seat (immune to bumps & door duty).
    riderOfRound() {
      const here = new Set([...this.seats.filter(s => s.occupant && !s.occupant.throne).map(s => s.occupant.user), ...this.queue.map(q => q.user), this.redat].filter(Boolean));
      const best = [...here].filter(u => u.score > 0).sort((a, b) => b.score - a.score)[0];
      if (!best) return false;
      best.score += CONFIG.riderRoundBonus; best.shield = true;
      this.banner('🛡️ RIDER OF THE ROUND', `${trunc(best.name, 14)} · ${fmt(best.score)} ⭐ · locked seat +${CONFIG.riderRoundBonus}⭐`, 0x2e7d32, 2400);
      sfx.fanfare();
      const from = this.redat === best ? this.doorWorld() : null;
      this.giftSeat(best, from);
      return true;
    }

    // ================================================== Route =============
    nextIdx() { let n = this.stopIdx + this.dir; if (n < 0 || n >= STOPS.length) n = this.stopIdx - this.dir; return n; }

    arrive() {
      this.stopIdx = this.nextIdx();
      if (this.stopIdx === STOPS.length - 1) this.dir = -1; else if (this.stopIdx === 0) this.dir = 1;
      const s = STOPS[this.stopIdx];
      this.stopT = CONFIG.stopSeconds; this.legProgress = 0; this.armSignaled = false;
      this.banner(`🚏 ${s.en.toUpperCase()} · ${s.am}`, this.redat ? `ረዳት ${trunc(this.redat.name, 12)}: ወራጅ አለ? Anyone off?` : 'ወራጅ አለ? Anyone getting off?', s.color, 2000);
      sfx.horn();
      const leaving = [];
      for (const seat of this.seats) {
        const p = seat.occupant;
        if (!p || p.arriving || p.throne) continue;
        p.legs++;
        if (p.dest === this.stopIdx || p.legs >= p.maxLegs) leaving.push(p);
      }
      leaving.forEach((p, i) => this.time.delayedCall(400 + i * 600, () => this.alight(p, p.dest === this.stopIdx)));
      this.time.delayedCall(1500 + leaving.length * 600, () => this.seats.forEach(seat => { const p = seat.occupant; if (p && !p.arriving && !leaving.includes(p)) this.collectFare(p); }));
      if (this.redat) this.time.delayedCall(1000, () => this.popup(this.doorWorld(), `${s.am}! ${s.en}!`, '#b2ff59', 40));
      // door duty: pay the wage, end the shift, or draft someone for an empty door
      this.time.delayedCall(2200 + leaving.length * 600, () => {
        const r = this.redat;
        if (r) {
          r.score += CONFIG.redatWage; this.redatStops++;
          this.popup({ x: this.doorWorld().x, y: this.doorWorld().y + 60 }, `+${CONFIG.redatWage}⭐ wage`, '#cfd8dc', 22);
          if (this.redatStops >= CONFIG.redatShiftStops) { this.toast(`🚪 ${trunc(r.name, 12)}'s shift is over!`, '#ccff90', 30); this.releaseRedat(r, 'shift'); }
          else this.renderRedatShift();
        }
        if (!this.redat) this.draftRedat();
      });
    }

    depart() { this.honk(1); this.popup({ x: BUS_X, y: BUS_Y - BUS_H / 2 * BUS_S - 20 }, 'እንሂድ! Let\'s go!', '#ffffff', 30); }

    // Redat leans out and pats the air: "slow down, we're pulling over" to the cars behind.
    redatSignal() {
      const arm = this.redatArm;
      this.tweens.killTweensOf(arm);
      arm.setVisible(true).setScale(0, 0.9).setAngle(20);
      this.tweens.add({ targets: this.wy.c, x: DOOR.x + 14, duration: 200, yoyo: true, hold: 1700 }); // leans out of the door
      this.tweens.add({
        targets: arm, scaleX: 0.9, duration: 220, ease: 'Back.Out',
        onComplete: () => this.tweens.add({
          targets: arm, angle: { from: 20, to: 60 }, duration: 230, yoyo: true, repeat: 3, ease: 'Sine.InOut',
          onComplete: () => this.tweens.add({ targets: arm, scaleX: 0, duration: 200, onComplete: () => arm.setVisible(false) }),
        }),
      });
      const d = this.doorWorld();
      this.popup({ x: d.x + 110, y: d.y + 120 }, '✋ ቀስ በል! Slow down!', '#ccff90', 26);
    }

    // ================================================== Hype / events =====
    startTurbo() {
      this.turboT = CONFIG.turboSeconds; this.hype = 100;
      this.banner('⚡ TURBO!', 'Hype MAX · faster & 2x ⭐', 0xff6d00, 1800);
      sfx.whoosh();
      this.tweens.add({ targets: this.speedlines, alpha: 0.55, duration: 400 });
      this.cameras.main.shake(250, 0.004);
      if (this.trafikActive()) this.resolveTrafik(true);
    }
    endTurbo() { this.hype = 45; this.tweens.add({ targets: this.speedlines, alpha: 0, duration: 600 }); }

    startTrafik(user) {
      if (this.contractT > 0) {
        this.toast('👮 Contract taxi — Trafik waves us through!', '#ffd54f', 30);
        return;
      }
      if (this.trafik) { if (this.trafikPending.length < 3) this.trafikPending.push(user); return; }
      this.trafik = { user, t: CONFIG.trafikSeconds, likes: 0, phase: 'approach', line: 0, nextLine: 0, saidStop: false };
      this.tweens.killTweensOf(this.officer);
      this.officerScroll = false;
      this.officer.setVisible(true).setPosition(OFFICER_X, 200).setAngle(0).setDepth(8.5);
      this.cones.forEach(c => { this.tweens.killTweensOf(c); c.setVisible(true).setAngle(0).setDepth(8.4); });
      sfx.whistle();
    }

    trafikActive() { return !!(this.trafik && this.trafik.phase !== 'done'); }

    // How the officer leaves: 'fall' (we escaped) or 'aside' (fine / clean / contract)
    officerExit(mode, line) {
      const o = this.officer;
      this.bubD.c.setVisible(false);
      this.say(this.bubO, o.x + 200, OFFICER_Y - 240, line, 2.6);
      o.setDepth(9.6); // draw above the side panels so the fall is fully visible
      const scrollAway = () => { this.officerScroll = true; };
      if (mode === 'fall') {
        this.time.delayedCall(600, () => {
          this.tweens.add({
            targets: o, angle: -88, x: o.x - 110, duration: 700, ease: 'Bounce.Out',
            onComplete: () => {
              this.fxSmoke.explode(10, o.x - 110, o.y - 20);
              this.popup({ x: o.x - 130, y: o.y - 70 }, '💫 ውይ!', '#ffffff', 36);
              this.cameras.main.shake(220, 0.005);
              sfx.bump();
              this.time.delayedCall(900, scrollAway);
            },
          });
          this.cones.forEach((c, i) => this.tweens.add({ targets: c, x: c.x + (i ? 40 : -40), angle: i ? 130 : -130, duration: 500 }));
        });
      } else {
        this.time.delayedCall(1800, () => this.tweens.add({ targets: o, x: 205, duration: 1200, ease: 'Sine.InOut', onComplete: scrollAway }));
      }
    }

    trafikTarget() { return CONFIG.trafikBaseLikes + CONFIG.trafikLikesPerTerf * this.terfCount(); }

    resolveTrafik(escapedByTurbo = false, waved = false, briber = null, giftName = '') {
      const tr = this.trafik;
      if (!tr || tr.phase === 'done') return;
      tr.phase = 'done';
      const terf = this.seats.filter(s => s.type === 'terf' && s.occupant && !s.occupant.arriving).map(s => s.occupant);
      terf.forEach(p => { p.seat.view.c.setScale(1).setAlpha(1); });
      if (waved) {
        this.toast('👮 Contract! Trafik salutes the boss', '#ffd54f', 30);
        this.officerExit('aside', 'ኮንትራት? Go ahead, boss! 🫡');
      } else if (briber) {
        this.banner('ጉቦ! BRIBED 🌹', `${trunc(briber.name, 14)} slipped the officer a ${trunc(giftName, 12)}`, 0x6a1b9a, 2000);
        terf.forEach(p => { p.user.score += 15; this.popup(this.seatWorld(p.seat), '+15⭐ 😅', '#b9f6ca', 26); });
        sfx.coin(); sfx.horn();
        this.officerExit('aside', 'እሺ... I saw nothing 🙈');
      } else if (escapedByTurbo || (terf.length && tr.likes >= this.trafikTarget())) {
        this.banner('ቀጥል! ESCAPED!', escapedByTurbo ? 'TURBO! The taxi zoomed past the Trafik ⚡' : 'Likes hid the Terf riders 🙈', 0x00c853, 2000);
        terf.forEach(p => { p.user.score += 15; this.popup(this.seatWorld(p.seat), '+15⭐ 😅', '#b9f6ca', 26); });
        sfx.fanfare(); sfx.horn();
        this.officerExit('fall', 'ቁም!! Wait— WHOA!');
      } else if (terf.length) {
        const fine = CONFIG.trafikFinePerTerf;
        this.banner('🚨 CAUGHT! ቅጣት', `${terf.length} Terf rider${terf.length > 1 ? 's' : ''} kicked off · -${fine} ⭐ each`, 0xd50000, 2400);
        this.cameras.main.shake(450, 0.012);
        sfx.whistle(); sfx.fail();
        this.officerExit('aside', 'ቅጣት! 🧾 Pay the fine!');
        const toDoor = terf.find(p => this.canDraft(p.user)); // the officer makes one of them the Redat
        terf.forEach((p, i) => this.time.delayedCall(i * 200, () => {
          p.user.score = Math.max(0, p.user.score - fine);
          if (p.seat.occupant !== p) return;
          if (p === toDoor) this.bumpToDoor(p, 'caught by the Trafik');
          else this.bumpPassenger(p, true, 'ቅጣት! Kicked off 👮');
        }));
        this.terfBlockT = 10; // Trafik is watching: no Terf boarding for a while
      } else {
        this.banner('✅ CLEAN INSPECTION', 'No Terf on board — everyone +5 ⭐', 0x2e7d32, 1800);
        this.seats.forEach(s => { if (s.occupant && !s.occupant.throne) s.occupant.user.score += 5; });
        sfx.coin();
        this.officerExit('aside', 'መልካም ጉዞ! Safe trip! 👍');
      }
      this.time.delayedCall(3500, () => {
        this.trafik = null;
        if (this.trafikPending.length) this.time.delayedCall(4000, () => { const u = this.trafikPending.shift(); if (u) this.startTrafik(u); });
      });
    }

    startContract(user, giftName) {
      const fresh = this.contractT <= 0;
      this.contractT = Math.min(CONFIG.contractMax, this.contractT + (fresh ? CONFIG.contractSeconds : CONFIG.contractExtend));
      this.contractUser = user;
      this.banner('👑 ኮንትራት FULL CONTRACT', `${trunc(user.name, 16)} hired the whole taxi · 3x ⭐`, 0xffab00, 2800);
      this.fxConfetti.explode(120, 540, 900);
      this.cameras.main.shake(350, 0.008);
      sfx.fanfare(); sfx.horn();
      this.tweens.add({ targets: this.busGold, alpha: 1, duration: 600 });
      this.sparkle.start();
      this.hazards.forEach(h => { this.fxSmoke.explode(6, h.x, h.y); h.destroy(); });
      this.hazards = [];
      if (this.trafikActive()) this.resolveTrafik(false, true);
      this.trafikPending = [];
      this.renderRedat();
      this.log(`👑 contract by ${user.name} (${giftName}) ${Math.round(this.contractT)}s`);
    }
    endContract() {
      this.contractT = 0; this.contractUser = null;
      this.tweens.add({ targets: this.busGold, alpha: 0, duration: 800 });
      this.sparkle.stop();
      this.banner('Contract finished', 'Back to the regular route · ወደ መስመር', 0x1565c0, 1600);
      this.renderRedat();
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
      this.popup({ x: 540, y: 300 + this.toastLane * 52 }, text, color, size);
    }

    popup(pos, text, color = '#ffffff', size = 30, delay = 0) {
      const tx = this.popPool.find(t => !t.visible);
      if (!tx) return;
      tx.setText(text).setColor(color).setFontSize(size).setStroke('#0b1220', Math.max(3, Math.round(size / 7)))
        .setPosition(pos.x, pos.y).setAlpha(0).setScale(0.6).setVisible(true);
      this.tweens.add({
        targets: tx, y: pos.y - 70, alpha: { from: 1, to: 0 }, scale: 1, delay: delay * 1000, duration: CONFIG.popupMs, ease: 'Sine.In',
        onStart: () => tx.setAlpha(1), onComplete: () => tx.setVisible(false),
      });
    }

    banner(title, sub, color = 0x1565c0, dur = 2000) {
      this.bannerQueue.push({ title, sub, color, dur });
      if (this.bannerQueue.length > 6) this.bannerQueue.splice(0, this.bannerQueue.length - 6);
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
      this.tweens.add({ targets: this.bannerC, alpha: 0, delay: b.dur * CONFIG.bannerScale, duration: 300, onComplete: () => { this.bannerC.setVisible(false); this.nextBanner(); } });
    }

    updateHUD() {
      const next = STOPS[this.nextIdx()];
      const cur = STOPS[this.stopIdx];
      this.nextText.setText(this.stopT > 0 ? `STOP ▸ ${cur.en} ${cur.am}` : `NEXT ▸ ${next.en} ${next.am}`);
      this.nextText.setScale(Math.min(1, 420 / Math.max(1, this.nextText.width)));
      const frac = this.stopT > 0 ? 0 : Math.min(1, this.legProgress / (CONFIG.baseSpeed * CONFIG.legSeconds));
      const pos = this.stopIdx + (this.nextIdx() - this.stopIdx) * frac;
      this.routeMarker.setX(340 + pos * (400 / (STOPS.length - 1)));
      this.routeDots.forEach((d, i) => d.setFillStyle(i === this.stopIdx ? 0xffffff : i === this.nextIdx() ? 0xfdd835 : 0xbbdefb).setRadius(i === this.nextIdx() ? 5 : 3.5));
      this.goalText.setText(`💎 ${fmt(this.goal.have)} / ${fmt(this.goal.at)}`);
      this.goalFill.setScale(Math.min(1, this.goal.have / this.goal.at), 1);
      const turbo = this.turboT > 0;
      this.hypeFill.setScale(this.hype / 100, 1).setFillStyle(turbo ? (Math.sin(this.t * 20) > 0 ? 0xffea00 : 0xff6d00) : 0xff4081);
      this.hypeLabel.setText(turbo ? `⚡ TURBO! ${Math.ceil(this.turboT)}s` : '❤️ HYPE');
      this.hypeMult.setText(`x${this.fareMult().toFixed(2)} ⭐`);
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
      if (this.trafikActive()) {
        const tgt = this.trafikTarget();
        rib = terf ? `🚨 TRAFIK ${Math.ceil(this.trafik.t)}s · HIDE THE TERF! ❤️ ${Math.min(this.trafik.likes, tgt)}/${tgt} likes` : `🚨 TRAFIK CHECKPOINT ${Math.ceil(this.trafik.t)}s · no Terf on board 👍`;
        this.escFill.setScale(terf ? Math.min(1, this.trafik.likes / tgt) : 1, 1);
      } else if (this.pet && this.pet.phase === 'blocking') {
        const p = this.pet;
        rib = `🐾 ${p.kind === 'cat' ? 'CAT ድመት' : 'DOG ውሻ'} IN THE ROAD ${Math.ceil(p.t)}s · HONK IT AWAY! ❤️ ${Math.min(p.likes, p.target)}/${p.target} likes`; ribCol = 0x6d4c41;
        this.escFill.setScale(Math.min(1, p.likes / p.target), 1);
      } else if (this.rainT > 0) {
        rib = `🌧️ ክረምት RAIN ${Math.ceil(this.rainT)}s · slow & slippery · ${this.umbrellas ? '☂️ Terf riders are dry' : '🌹 Rose = ☂️ for Terf'}`; ribCol = 0x0277bd;
      } else if (this.contractT > 0 && this.contractUser) {
        rib = `👑 ኮንትራት CONTRACT · ${trunc(this.contractUser.name, 14)} · 3x ⭐ · ${Math.ceil(this.contractT)}s`; ribCol = 0xff8f00;
      }
      const showEsc = !!(this.trafikActive() || (this.pet && this.pet.phase === 'blocking'));
      this.ribbonBg.setVisible(!!rib).setFillStyle(ribCol, 0.92);
      this.ribbonText.setVisible(!!rib).setText(rib || '');
      this.escBg.setVisible(showEsc); this.escFill.setVisible(showEsc);
    }

    updateLeaderboard() {
      const users = [...this.users.values()], medals = ['🥇', '🥈', '🥉'];
      const gifters = this.rankGifters();
      const riders = users.filter(u => u.score > 0).sort((a, b) => b.score - a.score);
      const f1 = this.throneUser('F1');
      this.lbGift.forEach((row, i) => {
        const u = gifters[i], seat = i === 0 ? '👑 ' : i === 1 ? '🥈 ' : '';
        row.name.setText(u ? `${medals[i]} ${trunc(u.name, 11)}` : '').setColor(u && i < 2 ? '#ffd54f' : '#ffffff');
        row.score.setText(u ? `${seat}${fmt(u.gifted)} 💎` : '');
      });
      this.lbRide.forEach((row, i) => {
        const u = riders[i];
        row.name.setText(u ? `${medals[i]} ${trunc(u.name, 11)}` : '');
        row.score.setText(u ? `${fmt(u.score)} ⭐` : '');
      });
      // one price anyone can aim for: what it takes to steal the window seat
      let steal = '🎁 Any gift = 👑 window seat!';
      if (f1) {
        const held = Math.max(0, this.t - this.throneSince.F1), mm = Math.floor(held / 60), ss = String(Math.floor(held % 60)).padStart(2, '0');
        steal = `🎁 ${fmt(f1.gifted + 1)} 💎 steals the 👑\n${trunc(f1.name, 10)} held it ${mm}:${ss}`;
      }
      this.lbSteal.setText(steal);
      this.lbSteal.setScale(Math.min(1, 240 / Math.max(1, this.lbSteal.width)));
      const r = Math.max(0, this.timers.round), rm = Math.floor(r / 60), rs = String(Math.floor(r % 60)).padStart(2, '0');
      this.lbRound.setText(`🛡️ Rider of the round in ${rm}:${rs}`);
      this.lbRound.setScale(Math.min(1, 240 / Math.max(1, this.lbRound.width)));
      THRONE_IDS.forEach(id => { const s = this.seatById[id]; if (s.occupant) this.renderSeat(s); });
    }

    // ================================================== Persistence =======
    // `score` is ⭐ (riding), `gifted` is 💎 (this session). A save older than sessionGapHours
    // is a previous stream, so it is ignored: every stream starts with free front seats.
    loadSave() {
      try {
        const s = JSON.parse(localStorage.getItem('addisTaxiRush.v3') || 'null');
        if (!s || !(Date.now() - (Number(s.savedAt) || 0) < CONFIG.sessionGapHours * 3600e3)) return;
        if (s.goal && s.goal.at > 0) this.goal = { have: Number(s.goal.have) || 0, at: Number(s.goal.at) };
        (s.users || []).forEach(u => {
          if (!u || u.id == null) return;
          const id = String(u.id);
          this.users.set(id, { id, name: u.name || id, avatar: u.avatar || '', score: Number(u.score) || 0, gifted: Number(u.gifted) || 0, lastCmd: -Infinity, likeAcc: 0 });
        });
      } catch { /* corrupted save: start fresh */ }
    }
    save() {
      try {
        const all = [...this.users.values()];
        const keep = new Set(all.filter(u => u.score > 0).sort((a, b) => b.score - a.score).slice(0, 100));
        all.filter(u => u.gifted > 0).sort((a, b) => b.gifted - a.gifted).slice(0, 50).forEach(u => keep.add(u)); // never lose a top gifter
        const users = [...keep].map(({ id, name, avatar, score, gifted }) => ({ id, name, avatar, score, gifted }));
        localStorage.setItem('addisTaxiRush.v3', JSON.stringify({ savedAt: Date.now(), goal: this.goal, users }));
      } catch { /* storage full or disabled */ }
    }
    resetScores() {
      this.users.forEach(u => { u.score = 0; u.gifted = 0; u.shield = false; });
      this.goal = { have: 0, at: CONFIG.goalStart };
      this.timers.round = CONFIG.riderRoundSeconds;
      // new session: the front seats and the door are free again, their riders go to the front of the queue
      for (const id of THRONE_IDS) {
        const s = this.seatById[id], p = s.occupant;
        if (!p) continue;
        this.vacate(s);
        this.enqueue({ user: p.user, dest: this.randomDest() }, true);
      }
      if (this.redat) this.releaseRedat(this.redat, 'reset');
      this.save(); this.updateLeaderboard();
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
      const cmds = ['!taxi', '!taxi', '!bole', '!mega', '!stadium', '!flamingo', '!posta bet', '!piyassa', 'ፒያሳ'];
      switch (key) {
        case '1': push({ type: 'chat', user: this.simUser(true), comment: pick(cmds) }); break;
        case '2': for (let i = 0; i < 6; i++) push({ type: 'chat', user: this.simUser(true), comment: pick(cmds) }); break;
        case '3': push({ type: 'like', user: this.simUser(false), count: 50 }); break;
        case '4': push({ type: 'gift', user: this.simUser(true), gift: 'Rose', diamonds: 1, count: 1, tier: 'small' }); break;
        case '5': push({ type: 'gift', user: this.simUser(true), gift: pick(['Doughnut', 'Sunglasses']), diamonds: 30, count: 1, tier: 'medium' }); break;
        case '6': push({ type: 'gift', user: this.simUser(true), gift: pick(['Lion', 'Galaxy']), diamonds: 1000, count: 1, tier: 'large' }); break;
        case '7': push({ type: 'follow', user: this.simUser(true) }); break;
        case '8': for (let i = 0; i < 22; i++) push({ type: 'chat', user: this.simUser(true), comment: pick(cmds) }); break;
        case '9': push({ type: 'gift', user: this.simUser(false), gift: 'Rose', diamonds: 1, count: 15, tier: 'small' }); break; // repeat gifters fight for the front seats
        case 'r': this.riderOfRound(); break;
        case '0': this.spawnHazard(); break;
        case 'w': push({ type: 'gift', user: this.simUser(true), gift: 'Umbrella', diamonds: 50, count: 1, tier: 'medium' }); break;
        case 'c': push({ type: 'gift', user: this.simUser(true), gift: pick(['Corgi', 'Cat Paws']), diamonds: 299, count: 1, tier: 'medium' }); break;
        case 'p': push({ type: 'gift', user: this.simUser(true), gift: 'Perfume', diamonds: 20, count: 1, tier: 'medium' }); break;
        case 'm': this.toast(sfx.toggleMute() ? '🔇 Muted' : '🔊 Sound on', '#ffffff', 30); break;
        case 'R': this.resetScores(); break;
      }
    }

    spawnHazard(puddle = false) {
      if (this.contractT > 0) return;
      const bump = !puddle && this.rainT <= 0 && Math.random() < 0.5;
      const h = this.add.image(BUS_X + (bump ? 0 : rand(-100, 100)), -60, bump ? 'sbump' : 'pothole').setDepth(2).setScale(bump ? BUS_S * 1.05 : 1.25);
      h.setData('front', false).setData('rear', false);
      if (this.rainT > 0 && !bump) this.makePuddle(h);
      this.hazards.push(h);
    }

    // 🕳️ Pothole storm (gift): a field of potholes right ahead. The first one throws the taxi into a swerve.
    potholeStorm(user, giftName) {
      this.banner('🕳️ POTHOLE STORM! ጉድጓድ!', `${trunc(user.name, 16)} wrecked the road · hold on!`, 0x6d4c41, 1800);
      this.cameras.main.shake(200, 0.004);
      for (let i = 0; i < CONFIG.potholeStormHoles; i++) {
        const h = this.add.image(BUS_X + rand(-150, 150), -60 - i * rand(70, 110), 'pothole')
          .setDepth(2).setScale(rand(0.9, 1.4)).setAngle(rand(-25, 25));
        h.setData('front', false).setData('rear', false).setData('storm', true).setData('warned', i > 0);
        if (this.rainT > 0) this.makePuddle(h);
        this.hazards.push(h);
      }
      this.stormArmed = true;
      this.log(`🕳️ pothole storm by ${user.name} (${giftName})`);
    }

    // The driver loses it for a moment: the bus fishtails into the oncoming lane and back.
    startSwerve(scale = 1, quiet = false) {
      const dir = Math.random() < 0.7 ? -1 : 1; // mostly towards the oncoming lane: scarier
      this.swerve = { t: 0, dir, scale };
      if (quiet) { sfx.whoosh(); return; }
      this.honk(3); sfx.whoosh();
      this.cameras.main.shake(500, 0.01);
      this.toast('ውይ! The driver lost it! 😱', '#ff8a65', 34);
      const riders = this.seats.filter(s => s.occupant && !s.occupant.arriving);
      Phaser.Utils.Array.Shuffle(riders).slice(0, 4).forEach((s, i) =>
        this.popup(this.seatWorld(s), pick(['ዋይ!', 'Whoa!', 'ቀስ በል!', 'Slow down!', 'እናቴ!', '😱']), '#ffffff', 26, 0.15 + i * 0.25));
      for (const wy of [-430, 430]) for (const wx of [-235, 235]) this.fxSmoke.explode(5, BUS_X + wx * BUS_S, BUS_Y + wy * BUS_S);
    }

    // decaying fishtail: returns sideways offset (px) and yaw (deg)
    swerveOffset(dt) {
      const sw = this.swerve;
      if (!sw) return { x: 0, a: 0 };
      sw.t += dt;
      const k = sw.t / CONFIG.swerveSeconds;
      if (k >= 1) { this.swerve = null; return { x: 0, a: 0 }; }
      const env = Math.sin(Math.min(1, k * 6) * Math.PI / 2) * (1 - k) * (1 - k); // fast attack, slow settle
      const w = Math.sin(sw.t * 7.5);
      return { x: sw.dir * CONFIG.swerveAmp * sw.scale * env * w, a: sw.dir * 9 * sw.scale * env * Math.cos(sw.t * 7.5) };
    }

    // horn + headlights flashing on and off
    honk(flashes = 2) {
      sfx.horn();
      this.beams.forEach(b => { this.tweens.killTweensOf(b); b.setAlpha(0); this.tweens.add({ targets: b, alpha: 1, duration: 110, yoyo: true, hold: 60, repeat: flashes - 1 }); });
    }

    // ================================================== Kiremt rain =======
    // Slower, slippery road; potholes become puddles that soak the Terf riders by the door. A Rose buys umbrellas.
    startRain(user) {
      const fresh = this.rainT <= 0;
      this.rainT = Math.min(CONFIG.rainMax, this.rainT + (fresh ? CONFIG.rainSeconds : CONFIG.rainExtend));
      if (!fresh) { this.toast(`🌧️ More rain! +${CONFIG.rainExtend}s · ${trunc(user.name, 12)}`, '#81d4fa', 30); return; }
      this.banner('🌧️ ክረምት! KIREMT RAIN', `${trunc(user.name, 16)} brought the rain · Rose = ☂️ for the Terf riders`, 0x0277bd, 2200);
      this.cameras.main.flash(250, 255, 255, 255);
      sfx.noise(1.6, 140, 0.5, 0.15); // thunder
      this.umbrellas = false;
      this.tweens.killTweensOf([this.rainFx, this.rainShade]);
      this.tweens.add({ targets: this.rainFx, alpha: 0.75, duration: 900 });
      this.tweens.add({ targets: this.rainShade, alpha: 0.22, duration: 900 });
      this.wipers.forEach((w, i) => { this.tweens.killTweensOf(w); this.tweens.add({ targets: w, angle: -40, duration: 520, yoyo: true, repeat: -1, delay: i * 60, ease: 'Sine.InOut' }); });
      this.hazards.forEach(h => { if (h.texture.key === 'pothole') this.makePuddle(h); });
      this.props.forEach(p => { if (p.getData('side') === 'P') p.setTint(0x4fc3f7); });
      for (let i = 0; i < 3; i++) this.time.delayedCall(2500 + i * 3500, () => { if (this.rainT > 0 && this.stopT <= 0 && !this.trafikActive()) this.spawnHazard(true); });
      this.log(`🌧️ rain by ${user.name}`);
    }
    endRain() {
      this.rainT = 0; this.umbrellas = false;
      this.tweens.add({ targets: [this.rainFx, this.rainShade], alpha: 0, duration: 1200 });
      this.wipers.forEach(w => { this.tweens.killTweensOf(w); this.tweens.add({ targets: w, angle: -176, duration: 400 }); });
      this.props.forEach(p => { if (p.getData('side') === 'P') p.clearTint(); });
      this.setUmbrellas(false);
      this.toast('☀️ The rain stopped · ፀሐይ ወጣች', '#fff59d', 32);
    }
    makePuddle(h) { h.setTint(0x4fc3f7).setAlpha(0.85).setData('puddle', true); }
    setUmbrellas(on) { for (const id of TERF_IDS) this.seatById[id].view.umb.setVisible(on); }
    giveUmbrellas(user) {
      this.umbrellas = true; this.setUmbrellas(true);
      this.toast(`☂️ ${trunc(user.name, 12)} handed out umbrellas to the Terf seats!`, '#81d4fa', 30);
      for (const id of TERF_IDS) { const s = this.seatById[id]; if (s.occupant) this.popup(this.seatWorld(s), '☂️ dry!', '#b3e5fc', 26); }
    }
    puddleSplash() {
      for (const x of [-235, 235]) this.fxSplash.explode(14, BUS_X + x * BUS_S, BUS_Y - 300 * BUS_S);
      sfx.noise(0.5, 900, 0.3, 0, 'bandpass', 300);
      if (!this.swerve) this.startSwerve(0.35, true); // slippery
      if (this.umbrellas) return;
      for (const id of TERF_IDS) {
        const s = this.seatById[id], p = s.occupant;
        if (!p || p.arriving) continue;
        p.user.score = Math.max(0, p.user.score - CONFIG.rainSplash);
        this.popup(this.seatWorld(s), `💦 -${CONFIG.rainSplash}⭐`, '#81d4fa', 26);
      }
    }

    // ================================================== Stray cat / dog ==
    // A stray darts into the road right in front of the taxi: the driver slams on the brakes and the
    // taxi can't move until chat honks it away. Every petLikesPerHonk likes = a honk + headlight flash.
    petSpot() { return { x: BUS_X + 70, y: BUS_Y - BUS_H / 2 * BUS_S - 75 }; } // just ahead of the nose, beside the Trafik spot
    startPet(user, kind) {
      if (this.pet) {
        this.pet.t += 15; this.pet.target += 20;
        this.toast(`🐾 ${trunc(user.name, 12)}: it won't move! +20 likes to shoo`, '#ffcc80', 30);
        return;
      }
      const spot = this.petSpot(), fromLeft = Math.random() < 0.5;
      const img = this.add.image(fromLeft ? -80 : W + 80, spot.y - 60, kind === 'cat' ? 'pet_cat' : 'pet_dog')
        .setScale(0.9).setDepth(7.5).setAngle(fromLeft ? 90 : -90); // head first while running across
      this.pet = { kind, img, user, t: CONFIG.petSeconds, likes: 0, target: CONFIG.petLikes, honks: 0, nextHonk: 0, phase: 'enter', fromLeft };
      const am = kind === 'cat' ? 'ድመት' : 'ውሻ', en = kind === 'cat' ? 'CAT' : 'DOG';
      this.banner(`🐾 ${am}! A STRAY ${en} ON THE ROAD!`, `${trunc(user.name, 14)} sent it · ❤️ ${CONFIG.petLikes} likes to honk it away`, 0x8d6e63, 2200);
      this.tweens.add({ targets: img, x: spot.x, y: spot.y, duration: 650, ease: 'Quad.Out', onComplete: () => this.petBlocks(img) });
    }
    // it stops dead in front of the bus: emergency stop
    petBlocks(img) {
      const p = this.pet; if (!p || p.img !== img) return;
      p.phase = 'blocking';
      img.setAngle(180); // sits facing the taxi
      this.speed = Math.min(this.speed, 15);
      sfx.screech(); sfx.horn();
      this.cameras.main.shake(380, 0.012);
      for (const x of [-235, 235]) this.fxSmoke.explode(8, BUS_X + x * BUS_S, BUS_Y - 430 * BUS_S);
      this.seats.forEach(s => { if (s.occupant && !s.occupant.arriving) this.tweens.add({ targets: s.view.c, y: s.y - 16, duration: 120, yoyo: true, ease: 'Quad.Out' }); }); // everyone lurches forward
      this.popup({ x: img.x, y: img.y - 80 }, p.kind === 'cat' ? 'ምያው! 🐱' : 'ዋው ዋው! 🐶', '#ffe0b2', 32);
      const d = this.driverWorld();
      if (!this.trafikActive()) this.say(this.bubD, d.x + 160, d.y - 70, p.kind === 'cat' ? 'ወይኔ! ድመት! Move, cat!' : 'ወይኔ! ውሻ! Move, dog!', 2.4);
    }
    petHonk() {
      const p = this.pet;
      p.honks++;
      this.honk(2);
      this.popup({ x: BUS_X - 120, y: BUS_Y - BUS_H / 2 * BUS_S - 40 }, 'ቢፕ ቢፕ! BEEP! 📯', '#fff59d', 32);
      if (p.likes >= p.target) return this.petLeave(true);
      // startled: jumps, then sits back down stubbornly
      this.tweens.add({ targets: p.img, scale: { from: 0.9, to: 1.2 }, duration: 140, yoyo: true, ease: 'Quad.Out' });
      this.tweens.add({ targets: p.img, angle: { from: 160, to: 200 }, duration: 90, yoyo: true, repeat: 1, onComplete: () => p.img.setAngle(180) });
      const cat = p.kind === 'cat';
      this.popup({ x: p.img.x + rand(-40, 40), y: p.img.y - 80 }, pick(cat ? ['😾 Hiss!', 'ምያው!', '😼 no.', '🐾 …'] : ['ዋው!', '🐶 Woof!', '🐕 ?!', '😛']), '#ffe0b2', 28);
    }
    petLeave(shooed) {
      const p = this.pet; if (!p || p.phase === 'leaving') return;
      p.phase = 'leaving';
      if (shooed) {
        this.banner('🐾 ሂድ! SHOOED AWAY!', 'The honking worked · everyone on board +5 ⭐', 0x2e7d32, 1800);
        this.seats.forEach(s => { if (s.occupant && !s.occupant.throne) s.occupant.user.score += 5; });
        sfx.fanfare();
      } else {
        this.toast(p.kind === 'cat' ? '😼 The cat got bored and wandered off' : '🐕 The dog got bored and wandered off', '#ffe0b2', 30);
      }
      const right = Math.random() < 0.5;
      this.tweens.killTweensOf(p.img);
      p.img.setAngle(right ? 90 : -90).setScale(0.9);
      this.tweens.add({
        targets: p.img, x: right ? W + 100 : -100, y: p.img.y - 40, duration: shooed ? 700 : 1600, ease: 'Quad.In',
        onComplete: () => { p.img.destroy(); if (this.pet === p) this.pet = null; this.time.delayedCall(300, () => { if (!this.pet && this.stopT <= 0 && !this.trafikActive()) this.depart(); }); },
      });
    }

    // ================================================== Main loop =========
    update(_time, delta) {
      const dt = Math.min(delta, 100) / 1000, T = this.timers;
      this.t += dt;
      T.big -= dt;
      this.drainInbox();

      // hype & timed modes
      if (this.turboT > 0) { this.turboT -= dt; this.hype = 100; if (this.turboT <= 0) this.endTurbo(); }
      else this.hype = Math.max(0, this.hype - CONFIG.hypeDecay * dt);
      if (this.contractT > 0) { this.contractT -= dt; if (this.contractT <= 0) this.endContract(); }
      if (this.terfBlockT > 0) this.terfBlockT -= dt;
      if (this.rainT > 0) {
        this.rainT -= dt;
        this.rainFx.tilePositionY -= 1500 * dt; this.rainFx.tilePositionX += 260 * dt;
        if ((this.rainHiss = (this.rainHiss || 0) - dt) <= 0) { this.rainHiss = 0.55; sfx.noise(0.7, 4000, 0.05, 0, 'highpass'); }
        if (this.rainT <= 0) this.endRain();
      }
      const pet = this.pet;
      if (pet && pet.phase === 'blocking') {
        pet.t -= dt;
        const due = Math.min(Math.ceil(pet.target / CONFIG.petLikesPerHonk), Math.floor(pet.likes / CONFIG.petLikesPerHonk));
        if (pet.honks < due && this.t >= pet.nextHonk) { pet.nextHonk = this.t + 0.4; this.petHonk(); }
        else if (pet.t <= 0) this.petLeave(false);
      }

      // driving + route legs
      let target = CONFIG.baseSpeed * this.speedMult();
      if (this.stopT > 0) { this.stopT -= dt; target = 0; if (this.stopT <= 0) this.depart(); }
      if (this.pet && this.pet.phase !== 'leaving') target = 0; // a stray is sitting in the road
      else if (this.trafikActive()) target = this.trafik.phase === 'talk' ? 0 : target * Math.max(0, 1 - (CONFIG.trafikSeconds - this.trafik.t) / CONFIG.trafikApproachSeconds);
      else if (this.hazards.some(h => !h.getData('front') && h.y > 120 && h.y < 560)) target *= 0.55; // driver brakes for the pothole ahead
      this.speed += (target - this.speed) * Math.min(1, dt * (target < this.speed ? 3 : 1.4));
      const dy = this.speed * dt;
      this.road.tilePositionY -= dy;
      this.speedlines.tilePositionY -= dy * 2.2;
      if (this.stopT <= 0 && !this.trafikActive()) {
        this.legProgress += dy;
        const left = CONFIG.baseSpeed * CONFIG.legSeconds - this.legProgress;
        if (!this.armSignaled && this.redat && left < this.speed * 1.5) { this.armSignaled = true; this.redatSignal(); }
        if (left <= 0) this.arrive();
      }

      // scenery
      for (const p of this.props) { p.y += dy; if (p.y > H + 160) this.placeProp(p, -160 - rand(0, 500)); }
      T.traffic -= dt;
      const last = this.traffic[this.traffic.length - 1];
      const clear = !last || last.y - last.displayHeight / 2 > 260; // the previous vehicle is fully on screen
      if (T.traffic <= 0 && clear && !this.officer.visible) {
        T.traffic = rand(...CONFIG.trafficEvery);
        const k = pick(['lada', 'lada', 'lada', 'carW', 'carR', 'bajaj', 'truck', 'bus']);
        const c = this.add.image(0, 0, k).setAngle(180).setDepth(3);
        if (k === 'bus') c.setScale(BUS_S); // another minibus taxi, same size as ours
        c.setPosition(ONCOMING_X - (k === 'truck' ? 8 : 0) + rand(-12, 12), -c.displayHeight / 2 - 20);
        this.traffic.push(c);
      }
      this.traffic = this.traffic.filter(c => { c.y += dy + 220 * dt; if (c.y - c.displayHeight / 2 > H + 40) { c.destroy(); return false; } return true; });

      // hazards → bumps (front axle then rear axle)
      T.hazard -= dt;
      if (T.hazard <= 0) { T.hazard = rand(...CONFIG.hazardEvery); if (this.stopT <= 0 && !this.trafikActive()) this.spawnHazard(); }
      const fy = BUS_Y - (BUS_H / 2 - 240) * BUS_S, ry = BUS_Y + (BUS_H / 2 - 240) * BUS_S;
      this.hazards = this.hazards.filter(h => {
        h.y += dy;
        if (!h.getData('warned') && h.y > 240) { h.setData('warned', true); this.toast(h.texture.key === 'sbump' ? '⚠ ጉብታ! Speed bump ahead!' : h.getData('storm') ? '⚠⚠ ጉድጓድ! POTHOLES EVERYWHERE!' : h.getData('puddle') ? '⚠ ኩሬ! Puddle ahead!' : '⚠ ጉድጓድ! Pothole ahead!', '#ffd54f', 30); }
        if (!h.getData('front') && h.y >= fy) {
          h.setData('front', true); this.roadBump(1);
          if (h.getData('storm') && this.stormArmed) { this.stormArmed = false; this.startSwerve(); }
          if (h.getData('puddle')) this.puddleSplash();
        }
        if (!h.getData('rear') && h.y >= ry) { h.setData('rear', true); this.roadBump(0.6); }
        if (h.y > H + 100) { h.destroy(); return false; }
        return true;
      });

      // Trafik checkpoint: officer walks up, the taxi brakes, he talks to the driver
      const tr = this.trafik;
      if (tr && tr.phase !== 'done') {
        tr.t -= dt;
        const el = CONFIG.trafikSeconds - tr.t, o = this.officer;
        if (tr.phase === 'approach') {
          const k = Math.min(1, el / CONFIG.trafikApproachSeconds);
          o.setPosition(OFFICER_X, 200 + Phaser.Math.Easing.Sine.Out(k) * (OFFICER_Y - 200) - Math.abs(Math.sin(this.t * 7)) * 8).setAngle(Math.sin(this.t * 7) * 4);
          if (!tr.saidStop && el > 2) { tr.saidStop = true; this.say(this.bubO, o.x + 200, OFFICER_Y - 240, 'ቁም! STOP! 🚨', 2.4); sfx.whistle(); }
          if (k >= 1) { tr.phase = 'talk'; tr.nextLine = 1; o.setAngle(0); }
        } else {
          o.setPosition(OFFICER_X, OFFICER_Y).setAngle(Math.sin(this.t * 2.5) * 2); // belly wobble while talking
          tr.nextLine -= dt;
          if (tr.nextLine <= 0 && tr.line < TALK.length) {
            const [who, text, liar] = TALK[tr.line++];
            const line = who === 'd' && liar && this.terfCount() > 0 ? liar : text;
            if (who === 'o') this.say(this.bubO, o.x + 200, OFFICER_Y - 240, line, 2.2);
            else { const d = this.driverWorld(); this.say(this.bubD, d.x + 160, d.y - 70, line, 2.2); }
            tr.nextLine = 2.3;
          }
        }
        this.cones[0].setPosition(285, o.y - 30); this.cones[1].setPosition(775, o.y - 30);
        const hide = Math.min(1, tr.likes / this.trafikTarget());
        for (const id of TERF_IDS) { const s = this.seatById[id]; if (s.occupant && !s.occupant.arriving) s.view.c.setScale(1 - 0.45 * hide).setAlpha(1 - 0.5 * hide); }
        if (tr.t <= 0) this.resolveTrafik(this.turboT > 0);
      }
      if (this.officerScroll) {
        this.officer.y += dy; this.cones.forEach(c => { c.y += dy; });
        if (this.officer.y > 760 && this.officer.depth !== 3) { this.officer.setDepth(3); this.cones.forEach(c => c.setDepth(3)); }
        if (this.officer.y > H + 320) { this.officerScroll = false; this.officer.setVisible(false).setAngle(0); this.cones.forEach(c => c.setVisible(false).setAngle(0)); }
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

      // Redat callouts
      T.callout -= dt;
      if (T.callout <= 0) {
        T.callout = rand(...CONFIG.calloutEvery);
        if (this.redat) {
          const full = this.seatedCount() === this.seats.length;
          this.popup({ x: this.doorWorld().x + 50, y: this.doorWorld().y - 40 }, full ? 'ሞልቷል! FULL!' : Math.random() < 0.5 ? `${STOPS[this.nextIdx()].am}! ${STOPS[this.nextIdx()].en}!` : pick(CALLOUTS), '#b2ff59', 34);
          this.tweens.add({ targets: this.wy.c, angle: { from: -8, to: 8 }, duration: 120, yoyo: true, repeat: 2, onComplete: () => this.wy.c.setAngle(0) });
        } else {
          this.tweens.add({ targets: this.wy.ph, scale: { from: 1, to: 1.15 }, duration: 220, yoyo: true });
        }
      }

      // Redat's arm sticks out of the sliding door
      if (this.redatArm.visible) { const d = this.doorWorld(); this.redatArm.setPosition(d.x + 22 + (this.bus.x - BUS_X), d.y + 16 + this.bounce.y); }
      // bus motion
      const sv = this.swerveOffset(dt);
      const sway = Math.sin(this.t * 1.7) * 2.5 * Math.min(1.5, this.speed / CONFIG.baseSpeed) + sv.x;
      this.bus.setPosition(BUS_X + sway, BUS_Y + this.bounce.y).setAngle(sv.a);
      this.busShadow.setPosition(BUS_X + 14 + sway, BUS_Y + 18).setAngle(sv.a);
      this.exhaust.frequency = this.turboT > 0 ? 50 : this.stopT > 0 ? 260 : 140;
      this.ticker.x -= 55 * dt; if (this.ticker.x < -this.ticker.width) this.ticker.x = W;
      for (let i = 0; i < this.qSlots.length; i++) if (this.qSlots[i].c.visible) this.qSlots[i].wave.setAngle(Math.sin(this.t * 9 + i) * 28);

      // throttled housekeeping
      if ((T.eng -= dt) <= 0) { T.eng = 0.25; sfx.setEngine(Math.min(1, this.speed / (CONFIG.baseSpeed * 2.5))); }
      if ((T.hud -= dt) <= 0) { T.hud = 0.1; this.updateHUD(); }
      if ((T.lb -= dt) <= 0) { T.lb = 1; this.updateLeaderboard(); }
      if ((T.rate -= dt) <= 0) { T.rate = 1; this.evRate = this.evCount; this.evCount = 0; }
      if ((T.save -= dt) <= 0) { T.save = 10; this.save(); }
      if ((T.round -= dt) <= 0) T.round = this.riderOfRound() ? CONFIG.riderRoundSeconds : 60; // nobody around: try again in a minute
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
        `redat ${this.redat ? this.redat.name : '—'} · events/s ${this.evRate} · avatars ${this.avatarSeen.size}`;
      document.getElementById('dbg-log').textContent = this.eventLog.join('\n');
    }
  }

  // ------------------------------------------------------------- Boot ------
  const fps = Number(QS.get('fps')) || 60;
  const fontsReady = Promise.race([
    Promise.all([document.fonts.load('700 40px Fredoka'), document.fonts.load('800 40px "Noto Sans Ethiopic"', 'ታክሲ')]),
    new Promise(r => setTimeout(r, 2500)),
  ]).catch(() => { });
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
