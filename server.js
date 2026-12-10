// ============================================================================
//  Addis Taxi Rush — TikTok LIVE bridge + static server
//  • http://localhost:3000  → serves /public (the Phaser game) + avatar proxy
//  • ws://localhost:8080    → pushes normalized events to the game client
//
//  Usage:
//    node server.js @your_tiktok_username     (Live TikTok mode)
//    node server.js --mock                    (Mock simulation mode)
//    node server.js                           (uses $TIKTOK_USERNAME, else mock)
//  Optional env: SIGN_API_KEY (Euler Stream key), HTTP_PORT, WS_PORT, MOCK_RATE
// ============================================================================
import express from 'express';
import { WebSocketServer } from 'ws';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HTTP_PORT = Number(process.env.HTTP_PORT || 3000);
const WS_PORT = Number(process.env.WS_PORT || 8080);
const HOST = '127.0.0.1'; // local only: avatar proxy must never be reachable from the LAN

// ---------------------------------------------------------------- CLI ------
const args = process.argv.slice(2);
const usernameArg = args.find(a => !a.startsWith('--'));
const forceMock = args.includes('--mock');
const username = (usernameArg || process.env.TIKTOK_USERNAME || '').replace(/^@/, '').trim();
const MODE = forceMock || !username ? 'mock' : 'live';
const MOCK_RATE = Number((args.find(a => a.startsWith('--rate=')) || '').split('=')[1] || process.env.MOCK_RATE || 1);

// ------------------------------------------------------------ Tuning -------
const CHAT_COOLDOWN_MS = 3000;          // server-side per-user command cooldown (client adds its own)
const LIKE_FLUSH_MS = 300;              // likes are aggregated before being pushed
// Any "!word" (e.g. !taxi, !bole, !stadium, !piyassa) or an Amharic stop name; the game parses which stop.
const COMMAND_RE = /^\s*!\s*\S|ታክሲ|ቦሌ|ዓለም|አለም|ጃፓን|ሩዋንዳ|ወሎ|ሜተሚያ|መተማ|ሜጋ|ሸዋ|ደምበል|ፍላሚንጎ|እስጢፋኖስ|ስታዲየም|ስቴዲየም|አምባሳደር|ፖስታ|ቴዎድሮስ|ኤሊያና|ፒያሳ/i;

// ------------------------------------------------------ Static server ------
const app = express();
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public'), { maxAge: 0 }));
// (Phaser lives in public/vendor/phaser.min.js, so the stream never depends on the CDN.)

// Avatar proxy: TikTok CDN images lack CORS headers, which would taint the
// canvas. Proxying through localhost makes them same-origin. Small LRU cache.
const avatarCache = new Map(); // url -> { type, buf }
const AVATAR_CACHE_MAX = 300;
app.get('/avatar', async (req, res) => {
  const u = String(req.query.u || '');
  let target;
  try { target = new URL(u); } catch { return res.status(400).end(); }
  if (target.protocol !== 'https:' && target.protocol !== 'http:') return res.status(400).end();
  if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(target.hostname)) return res.status(400).end();

  const hit = avatarCache.get(u);
  if (hit) {
    avatarCache.delete(u); avatarCache.set(u, hit); // refresh LRU position
    res.set('Content-Type', hit.type).set('Cache-Control', 'max-age=3600');
    return res.end(hit.buf);
  }
  try {
    const r = await fetch(target, { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Mozilla/5.0' } });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) return res.status(502).end();
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 2_000_000) return res.status(413).end();
    avatarCache.set(u, { type, buf });
    if (avatarCache.size > AVATAR_CACHE_MAX) avatarCache.delete(avatarCache.keys().next().value);
    res.set('Content-Type', type).set('Cache-Control', 'max-age=3600');
    res.end(buf);
  } catch {
    res.status(504).end();
  }
});

// Offline sample avatars (SVG faces) for mock mode & browser hotkeys.
app.get('/mock-avatar/:name.svg', (req, res) => {
  const name = String(req.params.name || 'x').slice(0, 40);
  let h = 0; for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0;
  const bgs = ['#1e88e5', '#43a047', '#f4511e', '#8e24aa', '#00897b', '#fdd835', '#e53935', '#3949ab', '#6d4c41', '#00acc1'];
  const skins = ['#8d5524', '#a0662f', '#6b4423', '#c68642', '#7a4a2a', '#5a3825'];
  const hairs = ['#111', '#222', '#3b2314', '#1a1a1a'];
  const bg = bgs[h % bgs.length], skin = skins[(h >> 4) % skins.length], hair = hairs[(h >> 8) % hairs.length];
  const style = (h >> 12) % 3; // 0 short hair, 1 afro, 2 headwrap (shash)
  const hairSvg = style === 0
    ? `<path d="M34 54 Q36 26 64 24 Q92 26 94 54 Q86 38 64 38 Q42 38 34 54Z" fill="${hair}"/>`
    : style === 1
      ? `<circle cx="64" cy="40" r="32" fill="${hair}"/>`
      : `<path d="M30 52 Q32 20 64 18 Q96 20 98 52 Q90 34 64 34 Q38 34 30 52Z" fill="#fff"/><path d="M30 52 Q64 30 98 52" stroke="#2e7d32" stroke-width="5" fill="none"/><path d="M32 46 Q64 26 96 46" stroke="#fdd835" stroke-width="4" fill="none"/><path d="M34 40 Q64 22 94 40" stroke="#e53935" stroke-width="4" fill="none"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
<rect width="128" height="128" fill="${bg}"/>
<ellipse cx="64" cy="128" rx="46" ry="30" fill="${(h >> 16) % 2 ? '#fafafa' : '#263238'}"/>
${style === 1 ? hairSvg : ''}
<circle cx="64" cy="62" r="28" fill="${skin}"/>
${style !== 1 ? hairSvg : ''}
<circle cx="54" cy="62" r="3.5" fill="#111"/><circle cx="74" cy="62" r="3.5" fill="#111"/>
<path d="M52 74 Q64 84 76 74" stroke="#111" stroke-width="3" fill="none" stroke-linecap="round"/>
</svg>`;
  res.set('Content-Type', 'image/svg+xml').set('Cache-Control', 'max-age=86400').send(svg);
});

app.get('/status', (_req, res) => res.json({ mode: MODE, username, tiktok: tiktokState, clients: wss.clients.size }));

app.listen(HTTP_PORT, HOST, () => console.log(`[http] Game:  http://localhost:${HTTP_PORT}`));

// ------------------------------------------------------ WebSocket hub -------
const wss = new WebSocketServer({ host: HOST, port: WS_PORT });
let tiktokState = MODE === 'mock' ? 'mock' : 'connecting';

function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const c of wss.clients) if (c.readyState === 1 && c.bufferedAmount < 1_000_000) c.send(data);
}
function sendStatus() { broadcast({ type: 'status', mode: MODE, username, state: tiktokState }); }

wss.on('connection', ws => {
  ws.send(JSON.stringify({ type: 'status', mode: MODE, username, state: tiktokState }));
  ws.on('error', () => {});
});
console.log(`[ws]   Events: ws://localhost:${WS_PORT}`);

// ---------------------------------------------- Event normalization --------
const lastChat = new Map(); // uid -> timestamp
const likeBuffer = new Map(); // uid -> { user, count }

function normUser(d) {
  const u = d.user || d; // v2/v3 nest under .user, v1 is flat
  const id = String(u.uniqueId || u.displayId || u.username || u.userId || u.id || u.nickname || 'guest');
  const name = String(u.nickname || u.uniqueId || u.displayId || id).slice(0, 24);
  const avatar =
    u.profilePictureUrl ||
    u.profilePicture?.url?.[0] || u.profilePicture?.urls?.[0] || u.profilePicture?.urlList?.[0] ||
    u.avatarThumb?.urlList?.[0] || u.avatarMedium?.urlList?.[0] || u.avatarLarge?.urlList?.[0] ||
    d.profilePictureUrl || '';
  return { id, name, avatar };
}

function giftTier(name, diamonds) {
  const n = (name || '').toLowerCase();
  if (/galaxy|lion|universe|rocket|planet|whale/.test(n)) return 'large';
  if (/doughnut|donut|sunglasses|perfume|hand hearts|cap|corgi|confetti/.test(n)) return 'medium';
  if (/rose|tiktok|finger heart|gg|ice cream|heart me/.test(n) && diamonds < 20) return 'small';
  if (diamonds >= 500) return 'large';
  if (diamonds >= 20) return 'medium';
  return 'small';
}

function onChat(d) {
  const comment = String(d.comment || '').slice(0, 80);
  if (!COMMAND_RE.test(comment)) return; // only forward game commands → keeps the browser light
  const user = normUser(d);
  const now = Date.now();
  if (now - (lastChat.get(user.id) || 0) < CHAT_COOLDOWN_MS) return;
  lastChat.set(user.id, now);
  if (lastChat.size > 5000) lastChat.clear();
  broadcast({ type: 'chat', user, comment });
}

function onLike(d) {
  const user = normUser(d);
  const count = Math.max(1, Number(d.likeCount || d.count || 1));
  const cur = likeBuffer.get(user.id);
  if (cur) cur.count += count; else likeBuffer.set(user.id, { user, count });
}
setInterval(() => {
  if (!likeBuffer.size) return;
  let total = 0, top = null;
  for (const v of likeBuffer.values()) { total += v.count; if (!top || v.count > top.count) top = v; }
  likeBuffer.clear();
  broadcast({ type: 'like', user: top.user, count: total });
}, LIKE_FLUSH_MS);

function onGift(d) {
  const giftType = d.giftDetails?.giftType ?? d.gift?.type ?? d.extendedGiftInfo?.type ?? d.giftType;
  if (giftType === 1 && !d.repeatEnd) return; // streak still running: wait for the final event
  const user = normUser(d);
  const name = d.giftDetails?.giftName || d.gift?.name || d.extendedGiftInfo?.name || d.giftName || `Gift #${d.giftId}`;
  const diamonds = Number(d.giftDetails?.diamondCount ?? d.gift?.diamondCount ?? d.extendedGiftInfo?.diamond_count ?? d.diamondCount ?? 1) || 1;
  const count = Math.max(1, Number(d.repeatCount || 1));
  broadcast({ type: 'gift', user, gift: name, diamonds, count, tier: giftTier(name, diamonds) });
}

function onFollow(d) { broadcast({ type: 'follow', user: normUser(d) }); }

// --------------------------------------------------------- Live mode -------
async function startLive() {
  const { TikTokLiveConnection, WebcastEvent, ControlEvent } = await import('tiktok-live-connector');
  const opts = { enableExtendedGiftInfo: true };
  if (process.env.SIGN_API_KEY) opts.signApiKey = process.env.SIGN_API_KEY;
  const conn = new TikTokLiveConnection(username, opts);
  let retry = 10_000;

  const connect = async () => {
    tiktokState = 'connecting'; sendStatus();
    try {
      const state = await conn.connect();
      retry = 10_000;
      tiktokState = 'connected'; sendStatus();
      console.log(`[tiktok] Connected to @${username} (room ${state.roomId})`);
    } catch (err) {
      tiktokState = 'error'; sendStatus();
      console.warn(`[tiktok] Connect failed: ${err?.message || err}. Retrying in ${retry / 1000}s`);
      setTimeout(connect, retry);
      retry = Math.min(retry * 2, 120_000);
    }
  };

  conn.on(WebcastEvent.CHAT, onChat);
  conn.on(WebcastEvent.LIKE, onLike);
  conn.on(WebcastEvent.GIFT, onGift);
  conn.on(WebcastEvent.FOLLOW, onFollow);
  conn.on(WebcastEvent.STREAM_END, () => { tiktokState = 'ended'; sendStatus(); console.log('[tiktok] Stream ended'); });
  conn.on(ControlEvent.ERROR, e => console.warn('[tiktok] error:', e?.info || e?.message || e));
  conn.on(ControlEvent.DISCONNECTED, ({ code, reason } = {}) => {
    if (tiktokState === 'connecting') return; // failed connect() already schedules its own retry
    tiktokState = 'disconnected'; sendStatus();
    console.warn(`[tiktok] Disconnected (${code ?? ''} ${reason ?? ''}). Reconnecting in ${retry / 1000}s`);
    setTimeout(connect, retry);
  });
  connect();
}

// --------------------------------------------------------- Mock mode -------
const MOCK_NAMES = ['abebe_b', 'selam.t', 'kidus_k', 'hanna_addis', 'dawit_d', 'meron.m', 'yonas_y', 'tigist_t',
  'biniam_b', 'liya.l', 'nahom_n', 'saba.s', 'eyob_e', 'ruth.r', 'henok_h', 'mahi_m', 'fikru_f', 'betty.b',
  'samri_s', 'tsion_t', 'robel_r', 'helen_h', 'yared_y', 'mimi_m', 'abel_a', 'kalkidan_k'];
const MOCK_CMDS = ['!taxi', '!taxi', '!bole', '!japan', '!mega', '!stadium', '!flamingo', '!posta bet', '!piyassa', 'ታክሲ', 'ፒያሳ'];
const pick = a => a[Math.floor(Math.random() * a.length)];
function mockUser() {
  const name = pick(MOCK_NAMES);
  // ~8% get a broken avatar URL so the fallback avatar path gets exercised too
  const avatar = Math.random() < 0.08 ? `/mock-avatar-broken/${name}.png` : `/mock-avatar/${name}.svg`;
  return { user: { uniqueId: name, nickname: name, profilePictureUrl: avatar } };
}
function startMock() {
  console.log(`[mock] Simulating TikTok events (rate x${MOCK_RATE}). Calm pace by default; use --rate=2 for a busier chat.`);
  const every = (ms, fn) => setInterval(fn, ms / MOCK_RATE);
  every(6000, () => Math.random() < 0.8 && onChat({ ...mockUser(), comment: pick(MOCK_CMDS) }));
  every(2500, () => Math.random() < 0.6 && onLike({ ...mockUser(), likeCount: 1 + Math.floor(Math.random() * 10) }));
  every(45000, () => onGift({ ...mockUser(), giftDetails: { giftName: 'Rose', diamondCount: 1, giftType: 1 }, repeatEnd: 1, repeatCount: 1 + Math.floor(Math.random() * 3) }));
  every(150000, () => onGift({ ...mockUser(), giftDetails: { giftName: pick(['Doughnut', 'Sunglasses']), diamondCount: 30, giftType: 2 }, repeatCount: 1 }));
  every(100000, () => { const [giftName, diamondCount] = pick([['Perfume', 20], ['Umbrella', 50], ['Corgi', 299], ['Cat Paws', 99]]); onGift({ ...mockUser(), giftDetails: { giftName, diamondCount, giftType: 2 }, repeatCount: 1 }); });
  every(400000, () => onGift({ ...mockUser(), giftDetails: { giftName: pick(['Galaxy', 'Lion']), diamondCount: 1000, giftType: 2 }, repeatCount: 1 }));
  every(70000, () => onFollow(mockUser()));
}

console.log(`[mode] ${MODE === 'live' ? `LIVE TikTok → @${username}` : 'MOCK simulation'}`);
if (MODE === 'live') startLive().catch(e => { console.error('[tiktok] failed to start:', e); tiktokState = 'error'; });
else startMock();
