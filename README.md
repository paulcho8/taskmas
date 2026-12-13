# 🎄 Taskmas — Secret Mission Party Game

A Christmas party game: every guest gets a **secret mission** they must get other
guests to do without being caught. 1 point per guest fooled (max one point from each
guest). Lowest score at the end gets a punishment — **and picks one other guest to
share it**.

| Page | URL | Purpose |
| --- | --- | --- |
| **TV display** | `index.html` | Rotates between the check-in tree (names on ornaments + QR code) and the leaderboard (with ▲▼ rank movement). Spotify now-playing / YouTube playlist in the corner. |
| **Guest** | `guest.html` | What the QR code opens: check in, unwrap your gift to reveal your mission, claim points. |
| **Admin** | `admin.html` | Live edits: add/remove guests, reroll or rewrite tasks, revoke claims, bonus points, settings. Default PIN: `1225`. |

Everything is plain HTML/JS — no build step. Hosted free on GitHub Pages, with
Firebase Firestore (free tier) for realtime sync between phones and the TV.

---

## 1. Firebase setup (~5 min — required for the real party)

Until you do this, the site runs in **demo mode** (works, but data stays in one browser).

1. Go to <https://console.firebase.google.com> → **Add project** (name it anything,
   e.g. `taskmas`). Google Analytics: off.
2. In the project: **Build → Firestore Database → Create database** →
   **Start in test mode** → pick any US region. (Test mode allows reads/writes for
   30 days — perfect for a party. Anyone with the URL can write during that window,
   which is fine for this game.)
3. Project overview → the **`</>` (Web)** icon → register an app (no hosting needed).
4. Copy the `firebaseConfig = { ... }` values it shows into **`js/config.js`**,
   replacing the `PASTE_*` placeholders.
5. Commit + push. Done — all pages now sync live.

## 2. Spotify now-playing (~5 min, optional)

Shows the track currently playing on **your** Spotify account (keep DJing from your
phone as usual).

1. Go to <https://developer.spotify.com/dashboard> (log in with your normal Spotify
   account) → **Create app**.
   - Name/description: anything.
   - **Redirect URI** — add exactly this, **including the trailing slash**:
     - `https://paulcho8.github.io/taskmas/`

     (Spotify matches the URI character-for-character; without the trailing
     slash you'll get a `redirect_uri not matching configuration` error.
     The Website field can stay blank.)
   - API used: **Web API**. Save.
2. Copy the app's **Client ID** (Settings).
3. On the TV, open the site, click the faint ⚙️ in the bottom-left → option `1` →
   paste the Client ID → approve the Spotify login that pops up.
4. Play music from any device on your account — the corner widget updates every 5s.

### Playing audio *through* the TV

Once connected, the TV page also registers itself as a Spotify Connect device
named "**{party name} TV**" (via the Web Playback SDK). Two ways to use it:

- On the TV widget, click **▶ Play here** — playback transfers to the TV.
- Or on your phone's Spotify app, open the device picker and choose the TV.

Your phone stays the remote either way (queue, skip, volume). Requirements:
**Spotify Premium**, and a DRM-capable browser on the TV (Chrome/Edge/Safari —
a laptop over HDMI, a cast tab, or a Fire TV browser all work; some built-in
smart-TV browsers can't stream, in which case the widget shows "display only"
and you just play music from your phone as before).

Prefer YouTube instead? Admin panel → Settings → Music mode: **YouTube playlist** and
paste a playlist ID (the `list=PL…` part of a playlist URL). The TV then embeds the
playlist player directly.

## 3. Party night runbook

- **Before guests arrive:** add everyone in `admin.html` (Bulk add). Each guest is
  auto-dealt a random mission from the 44-task bank. Skim them; 🎲 reroll or edit any.
- **TV:** open the site root on your TV browser, full-screen it. It flips between
  check-in and leaderboard every 5 min (configurable). Click the title or press
  Space to flip early.
- **Guests:** scan the QR → type their **first name** (case-insensitive; add first
  names only in admin, duplicates flagged red — give two Alexes a last initial) →
  confirm → tap to reveal their mission, punishment warning shown. When they fool
  someone, they tap that person's name to claim the point (honor system — you can
  revoke bogus claims in admin).
- **Check-in lock:** once a name is checked in, nobody else can check in as it. A guest
  who closes the tab or re-scans the QR on the same phone goes straight back to their
  mission page. If someone genuinely loses their session (new phone, cleared browser),
  hit **Un-check-in** on their admin card and have them check in again — their points
  are kept.
- **Mid-party tweaks:** everything in admin applies live — task edits appear on the
  guest's phone within a second.
- **The finale, in three acts:** (1) **Review round** — the TV walks through each
  player's claimed points (missions still hidden) while the table disputes them;
  strike bogus points from admin, advance cases with ◀ ▶ (or Space on the TV).
  (2) **Guessing round** — everyone matches players to missions, +1 per correct
  guess. (3) **Reveal** — final tally with 👑 and 💀. Loser does the punishment
  and drags one chosen guest down with them.

## Notes & limits

- **Rehearsing with `?demo=1`:** demo mode sandboxes *that browser* — but the QR
  code shown on a demo TV still points at the real `guest.html`. Anyone who scans
  it during a rehearsal writes to the production database, so don't let guests
  scan a demo-mode screen.

- **Security is party-grade, not bank-grade**: the admin PIN is a courtesy lock and
  Firestore test-mode rules are open. Totally fine for one evening with friends;
  don't reuse this project for anything sensitive. If you want slightly tighter
  rules, see `firestore.rules`.
- The Spotify connection lives in the TV browser's localStorage (nothing is sent
  anywhere except to Spotify itself).
- GitHub Pages deploys on every push in ~30–60 s, but you'll rarely need that —
  game data (guests/tasks/scores/settings) updates instantly through Firestore
  without any deploy.
