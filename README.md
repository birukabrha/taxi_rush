# 🚐 Addis Taxi Rush · ታክሲ

A 9:16 (1080×1920) TikTok LIVE interactive game. Viewers ride an Addis Ababa blue-and-white minibus taxi.
Built with Phaser 3 for the browser and a Node bridge (`express` + `ws` + `tiktok-live-connector` v2.5).
Every graphic and sound is generated in code, so there are no asset files to manage.

```
server.js          TikTok bridge (live or mock) · static server :3000 · WebSocket :8080 · avatar proxy
public/index.html  Page shell + debug overlay
public/game.js     The whole game (Phaser scene, Web Audio synth, simulator)
public/vendor/      phaser.min.js (Phaser 3.90.0, served locally)
public/host.png    (optional) your avatar for the driver seat
```

## Game design

### Seats (16 passengers + driver + Redat)
| Slot | Count | ⭐ mult | Notes |
|---|---|---|---|
| Driver (ሹፌር) | 1 | n/a | Top-left. Shows `public/host.png` if it exists |
| **👑 Window seat** (front, by the window) | 1 | no ⭐ | **#1 gifter** of the session. Rides all session, shows their 💎 total |
| **🥈 Driver-side seat** (front, next to the driver) | 1 | no ⭐ | **#2 gifter** of the session |
| Battery box (pillow seat, right behind the 👑 window seat, next to the door) | 1 | **1.3x** | Bounces ("BOING!") on every pothole or speed bump. Other gifters get it first |
| Middle rows | 6 + 3 Terf | 1x | 2 standard seats + 1 fold-down **ትርፍ Terf** jump seat per row |
| Back bench | 3 + 1 Terf | 1x | When the Terf rider squeezes in, the bench re-spaces from 3 to 4 |
| **🚪 ረዳት Redat** (door duty) | 1 | +3 ⭐ per stop | The seat nobody wants: hangs out of the sliding door and shouts the stops. About 1.5 s before each stop he leans out and pats the air with his arm ("✋ ቀስ በል! Slow down!") to warn the cars behind |

Comment riders fill standard seats → battery box → Terf. Terf is the overload, so it fills last. The front seats are only ever for the top 2 gifters.

### Scoring: two numbers, never mixed
- **⭐ = riding.** Every stop ridden earns `10 ⭐ × seat mult × (hype or turbo) × contract`. Riding to the stop you picked adds a **destination bonus** (`ወራጅ!`). A follow gives 50 ⭐, every 10 likes give 1 ⭐. Gifts never give ⭐, so non-gifters can always win the ⭐ ladder.
- **💎 = gifting** (diamonds, this session). The top 2 ride in the front seats. On a tie the current holder keeps the seat, so taking it needs strictly more 💎. The leaderboard always shows the price: "🎁 N 💎 steals the 👑" and how long the #1 has held it. When someone is overtaken they're **DETHRONED** to a normal locked seat.
- **🎯 Community gift goal** (top-right). Everyone's 💎 fill one bar (300, then x1.5 each time). Reaching it gives everyone on board +25 ⭐ and a TURBO.
- **🛡️ Rider of the round.** Every 10 minutes the best ⭐ rider who is still around (seated, queued or on the door) gets +50 ⭐ and a locked seat that is immune to bumps and door duty.
- Legs take about 40 s at base speed, with a 6 s pause at each stop.

### 🚪 Door duty (Redat)
- **Who gets it:** whoever was just **bumped** out of their seat by a gift, the first Terf rider the **Trafik catches**, or, when the door is empty, a random unlocked rider **drafted** at a stop (once at least 4 riders are seated).
- Gifters and the Rider of the round are never drafted. **Any gift buys you off the door.**
- The shift lasts 4 stops at 3 ⭐ per stop, plus 20 ⭐ at the end. Then the Redat boards first from the queue. A newly bumped rider replaces the current Redat straight away.

### Route (Bole ↔ Piyassa)
The taxi runs the real line end to end, then turns around:

Bole ቦሌ → Alem Cinema ዓለም ሲኒማ → Japan ጃፓን → Rwanda ሩዋንዳ → Wello Sefer ወሎ ሰፈር → Metemia ሜተሚያ → Mega ሜጋ → Shoa Dabo ሸዋ ዳቦ → Demble ደምበል → Flamingo ፍላሚንጎ → Estifanos Chaf እስጢፋኖስ ጫፍ → Stadium ስታዲየም → Ambassador አምባሳደር → Posta Bet ፖስታ ቤት → Tedros Adebabay ቴዎድሮስ አደባባይ → Eliana ኤሊያና → Piyassa ፒያሳ

- The route sign has a dot for every stop and a yellow marker that shows where the taxi is. The full stop list scrolls along the bottom of the how-to-play panel.
- Each rider's chip shows their stop in Amharic, color-coded from blue (Bole) to red (Piyassa).
- `!taxi` gives a ride of 2–6 stops ahead. Naming a stop rides all the way there, so `!piyassa` from Bole is the full 16-stop trip and pays a fare at every stop.
- The Redat shouts the next stop about half the time.
- The stop list (names, Amharic spellings, typed aliases) is the `STOPS` array at the top of `public/game.js`.
- The leaderboard shows 💎 Top Gifters and ⭐ Top Riders. Scores are saved to localStorage, so an OBS refresh doesn't wipe them. A save older than 3 hours counts as a previous stream and is ignored, so every stream starts with free front seats.

### Interactions
| Viewer action | Effect |
|---|---|
| `!taxi`, or `!` + any stop: `!bole` `!alem cinema` `!japan` `!mega` `!stadium` `!posta bet` `!tedros` `!piyassa`… Spaces and capitals don't matter; short forms like `!alem`, `!shoa` and `!posta` work. The Amharic name also works on its own, without `!` (ፒያሳ, ስታዲየም…) | The viewer waits in the roadside queue (waving 👋), then boards. Commenting again while seated changes the destination |
| **Likes** | Fill the **Hype** meter: up to 1.5x speed and 1.5x ⭐. When it's full (about 200 likes) you get **⚡ TURBO** for 15 s (1.8x speed, 2x ⭐, speed lines) |
| **Follow** | Skips to the front of the queue (⭐) and +50 ⭐ |
| **Any gift** | Adds 💎 (front seats + community goal). If the gifter is now top 2 they take a front seat; otherwise they board immediately into a **🔒 locked** seat (battery box first). If the bus is full, a random unlocked non-gifter (Terf riders first) is **BUMPED** onto door duty. A gift during a Contract adds +5 s to it. A gift from the Redat frees them from the door |
| **Small gift** (Rose…) | As above. During a Trafik check with Terf on board it's a **ጉቦ bribe**: the officer "saw nothing" and the Terf riders escape (`CONFIG.trafikBribe`) |
| **Perfume** (`CONFIG.potholeGifts`) | **🕳️ Pothole storm**. A cluster of 6 potholes appears just ahead. The first one throws the taxi into a swerve: it fishtails into the oncoming lane and back, the tires smoke, and riders yell (ዋይ! Slow down!). Every hole still bumps the bus, so the battery rider bounces a lot. Gift names in `potholeGifts` are matched before the tiers below |
| **Umbrella** (`CONFIG.rainGifts`) | **🌧️ ክረምት Kiremt rain** (30 s, +20 s per extra rain gift, max 75 s). Thunder flash, rain streaks, the wipers sweep and the taxi drives at 0.7x speed. Potholes turn into blue puddles; each one splashes the Terf riders (−3 ⭐ each) and the bus skids a little. The first **Rose** during the rain hands out **☂️ umbrellas** to every Terf seat, which keeps them dry for the rest of the shower |
| **Corgi / Cat Paws** (`CONFIG.petGifts`) | **🐾 A stray dog or cat darts into the road**. It runs in from the roadside and sits right in front of the taxi. The driver slams on the brakes (screech, smoke, everyone lurches forward) and the taxi can't move. Chat **honks it away with likes**: every 10 likes is a honk with **flashing headlights** and the animal jumps but sits back down. At 60 likes it runs off (everyone on board +5 ⭐) and the taxi drives on. After 40 s it wanders off by itself. Another pet gift while it's in the road adds 15 s and 20 likes. Gift names with cat/kitten/paws bring a cat; the others bring a dog |
| **Medium gift** (Doughnut, Sunglasses…) | **🚨 Trafik checkpoint** (21 s). A big-bellied traffic officer in a light blue uniform and traffic cap walks up in front of the taxi. The taxi brakes to a stop and he chats with the driver in speech bubbles ("መንጃ ፈቃድ? License, please!"). With Terf riders on board you get **"HIDE THE TERF!"**: chat must send `40 + 25×Terf` likes before time runs out (or someone bribes with a Rose). Turbo always escapes. **Escaping** makes the taxi zoom off and **the officer falls over** (💫 ውይ!). **Caught** means each Terf rider loses 10 ⭐ and is kicked off (one of them onto door duty), and Terf boarding is blocked for 10 s. With no Terf on board it's a clean inspection and everyone gets +5 ⭐. In both cases the officer steps aside to the oncoming lane |
| **Large gift** (Galaxy, Lion…) | **👑 ኮንትራት Full Contract**. For 60 s (+30 s per extra large gift, +5 s per other gift, max 150 s) the minibus turns gold, ⭐ are 3x, speed is 1.25x, potholes are cleared and the Trafik waves you through |

### Pace (slow on purpose)
The game is tuned so viewers can follow every event, in live mode and in mock mode alike:
- Riders board one at a time, every 1.2 s.
- Gifts and follows are played **one at a time**, with a 2–5 s gap depending on gift size, so a burst of gifts becomes a readable sequence.
- Banners stay up 1.5x longer, and floating text lasts 2.2 s.
- Potholes and speed bumps come every 25–40 s. They appear on the open road ahead of the taxi with a "⚠ ጉድጓድ! Pothole ahead!" warning, and the driver brakes so you can watch them coming. Worn potholes also line the oncoming lane.
- The mock server sends a comment about every 6 s, likes every 2.5 s, a Rose every 45 s, a medium gift every 2.5 min, a Perfume, Umbrella, Corgi or Cat Paws every 100 s, and a large gift every ~7 min. Use `--rate=2` for a busier test.

All of these are in `CONFIG` at the top of `public/game.js`.

Gift tiers are decided in `server.js` (`giftTier`): known gift names first, then diamonds per gift (<20 small, 20–499 medium, ≥500 large).

### Anti-spam / performance
- The server only forwards chat lines that are game commands. It applies a 3 s per-user cooldown and batches likes every 300 ms.
- The client adds a 15 s per-user command cooldown, a 40-person queue cap, at most 10 events per frame, and burst collapsing (it drops old chats and keeps every gift and follow).
- Avatars are drawn once into 128 px circular canvas textures. There are no per-frame masks, unused textures are pruned, and TikTok CDN images go through `/avatar` so the WebGL canvas is never tainted. If an image fails to load, the avatar falls back to colored initials.
- There are no shaders or post-FX. Particles are capped and the HUD refreshes at 10 Hz. Use `?fps=30` to lower the load further on the 2015 MacBook Pro.

## Setup

Requires **Node 20+** (tiktok-live-connector v2 is ESM-only).

```bash
cd taxi_rush
npm install                 # express, ws, tiktok-live-connector (already in package.json)
                            # Phaser 3.90 ships as one file in public/vendor/phaser.min.js (no CDN needed; jsDelivr is only a fallback)
# fresh project from scratch would be:
#   npm init -y && npm pkg set type=module && npm install express ws tiktok-live-connector@^2.5.0
```

### Run
```bash
npm run mock                         # Mock simulation mode (fake chat/likes/gifts with sample avatars)
node server.js --mock --rate=3       # busier mock stream
npm run live -- @your_tiktok_name    # Live TikTok mode (you must be LIVE)
SIGN_API_KEY=xxxx node server.js @your_tiktok_name   # optional Euler Stream key (higher rate limits)
```
Open **http://localhost:3000**. The top-left dot shows the bridge state: yellow = mock, green = live, red = error.
In live mode the bridge retries automatically (10 s → 2 min backoff) if you're not live yet or the connection drops.

### Keyboard simulator (works with or without the server)
| Key | Simulates | Key | Simulates |
|---|---|---|---|
| `1` | one `!taxi`-style comment | `6` | Lion (Full Contract) |
| `2` | 6-comment burst | `7` | follow |
| `3` | 50-like burst | `8` | fill the bus + queue (22 riders → Terf overload) |
| `4` | Rose (Terf squeeze / steal) | `9` | 15 Roses from a repeat gifter (front-seat fights) |
| `5` | Doughnut (Trafik checkpoint) | `0` | speed bump |
| `P` | Perfume (Pothole storm + swerve) | `W` | Umbrella (Kiremt rain) |
| `C` | Corgi / Cat Paws (stray in the road; press `3` to honk it away) | | |
| `D` or `` ` `` | toggle debug overlay (FPS, renderer, WS, queue, log, click buttons) | `M` | mute |
| `Shift+R` | reset scores (new session) | `R` | Rider of the round now |

Try this to test the Trafik minigame: press `8`, then `5`. Do nothing and you get **CAUGHT**. Press `3` four times during the officer's chat instead and you **ESCAPE**, or press `4` to bribe him with a Rose. Riders board slowly now, so wait about 30 s after `8` for the Terf seats to fill.

URL options: `?debug=1`, `?fps=30`, `?canvas=1` (force the Canvas renderer), `?mute=1`, `?ws=ws://host:8080`.

## OBS (macOS)
1. Start the server (`npm run live -- @you` or `npm run mock`).
2. OBS → **Sources → + → Browser**.
   - URL: `http://localhost:3000` (add `?fps=30` if the MacBook runs hot)
   - Width **1080**, Height **1920**
   - ✅ *Control audio via OBS* (so the horn, engine and coin sounds go into your mix)
   - ✅ *Shutdown source when not visible* is optional. Leave *Refresh browser when scene becomes active* off, so scores and riders stay put
3. Set your canvas to 1080×1920 (Settings → Video), or put the source in a vertical scene for TikTok LIVE Studio or RTMP.
4. To use the hotkeys inside OBS, right-click the source → **Interact**, then press `1`–`9` or `D`.

On older Intel Macs, set OBS's own canvas FPS to 30 and use `?fps=30` to match. This roughly halves GPU and CPU load. If Iris graphics glitch under OCLP, try `?canvas=1`.
