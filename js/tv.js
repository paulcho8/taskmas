import { getStore, points, guessPoints, totalPoints, reviewPlayers as reviewOrderOf, currentReviewGuest } from "./store.js";
import { startSnow } from "./snow.js";
import { isDemo } from "./config.js";
import * as spotify from "./spotify.js";

let store, guests = [], settings = {};
let view = "checkin"; // 'checkin' | 'board'
let switchAt = Date.now() + 300_000;
let lastRanks = JSON.parse(localStorage.getItem("taskmas:lastRanks") || "{}");
let boardMoves = {};

startSnow(85);
if (isDemo) {
  document.body.classList.add("has-demo");
  document.body.insertAdjacentHTML(
    "afterbegin",
    `<div class="demo-banner">Demo mode — data stays in this browser. Add your Firebase config (js/config.js) to sync phones. See README.</div>`
  );
}

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ── QR code ────────────────────────────────────────────── */
/* Wi-Fi card on the check-in view. Config comes from this browser's own
   localStorage (set it by opening wifi.html once in the TV browser) — the
   password never leaves this device. */
let wifiPayloadShown = "";
let wifiOK = false;

// one place decides which corner overlays are visible
function updateOverlays() {
  const playing = phase() === "playing";
  $("qr-mini").hidden = !(playing && view === "board");
  $("wifi-card").hidden = !(playing && view === "checkin" && wifiOK);
}

function renderWifiCard() {
  let cfg = null;
  try { cfg = JSON.parse(localStorage.getItem("taskmas:wifiCard")); } catch (_) {}
  if (!cfg || !cfg.ssid || !cfg.ssid.trim()) {
    wifiOK = false;
    wifiPayloadShown = "";
    updateOverlays();
    return;
  }
  const escW = (s) => String(s).replace(/([\\;,:"'])/g, "\\$1");
  const payload = cfg.sec === "nopass"
    ? `WIFI:T:nopass;S:${escW(cfg.ssid)};;`
    : `WIFI:T:${cfg.sec || "WPA"};S:${escW(cfg.ssid)};P:${escW(cfg.pass || "")};;`;
  if (payload !== wifiPayloadShown) {
    $("qr-wifi").innerHTML = "";
    new QRCode($("qr-wifi"), { text: payload, width: 112, height: 112, correctLevel: QRCode.CorrectLevel.M });
    wifiPayloadShown = payload;
  }
  $("wifi-ssid").textContent =
    cfg.ssid + (cfg.showpw === "yes" && cfg.sec !== "nopass" && cfg.pass ? ` · ${cfg.pass}` : "");
  wifiOK = true;
  updateOverlays();
}
// initial render happens in the boot section (phase() isn't defined yet here)
addEventListener("storage", (e) => { if (e.key === "taskmas:wifiCard") renderWifiCard(); });

const guestUrl = new URL("guest.html", location.href.split("?")[0]).href;
new QRCode($("qr"), { text: guestUrl, width: 210, height: 210, correctLevel: QRCode.CorrectLevel.M });
new QRCode($("qr2"), { text: guestUrl, width: 108, height: 108, correctLevel: QRCode.CorrectLevel.M });
$("qr-url").textContent = guestUrl.replace(/^https?:\/\//, "");

/* ── rendering ──────────────────────────────────────────── */
function renderAll() {
  $("party-name").textContent = settings.partyName || "Christmas Party";
  $("punish-mini").innerHTML = `<b>The stakes —</b> ${esc(settings.punishment || "")}`;
  renderTree();
  renderBoard();
  renderMusicMode();
}

/* ─────────── the mantel scene ─────────── */
// deterministic pseudo-random, stable between renders
const rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

import { mantelSvg } from "./scene.js";

function renderTree() {
  const sorted = [...guests].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  $("tree").innerHTML = mantelSvg(sorted);
}

/* ─────────── leaderboard ─────────── */
const phase = () => settings.phase || "playing";
const score = (g) => totalPoints(g, guests, phase());

function ranked() {
  return [...guests].sort(
    (a, b) => score(b) - score(a) || a.name.localeCompare(b.name)
  );
}

function computeMoves() {
  const moves = {};
  ranked().forEach((g, idx) => {
    const prev = lastRanks[g.id];
    moves[g.id] =
      prev === undefined ? "new" : prev === idx + 1 ? "same" : prev > idx + 1 ? `up:${prev - idx - 1}` : `down:${idx + 1 - prev}`;
  });
  return moves;
}

function snapshotRanks() {
  const snap = {};
  ranked().forEach((g, idx) => (snap[g.id] = idx + 1));
  lastRanks = snap;
  localStorage.setItem("taskmas:lastRanks", JSON.stringify(snap));
}

/* review round: one player in the spotlight, mission revealed (guesses are
   already locked), claims on trial */
function reviewPlayers() {
  return reviewOrderOf(guests, settings);
}

function renderReviewTV() {
  const { player: g, index: idx, players } = currentReviewGuest(guests, settings);
  const M = players.length;
  const board = $("board");
  board.classList.remove("cols2");
  $("board-eyebrow").textContent = M ? `Review round — case ${idx + 1} of ${M}` : "Review round";
  if (!g) {
    $("board-title").textContent = "No players";
    board.innerHTML = `<div class="board-empty">No checked-in players…</div>`;
    $("board-foot").textContent = "";
    return;
  }
  $("board-title").textContent = g.name;
  const victims = Object.keys(g.claims || {})
    .map((id) => guests.find((x) => x.id === id))
    .filter(Boolean);
  const chips = victims.length
    ? victims.map((v) => `<span class="rv-chip">✓ ${esc(v.name)}</span>`).join("")
    : `<span class="rv-none">No points claimed. Suspiciously quiet…</span>`;
  const pts = points(g);
  board.innerHTML = `<div class="review-card">
    <div class="rv-pts">${pts} pt${pts === 1 ? "" : "s"} claimed</div>
    <div class="rv-label">The secret mission — revealed:</div>
    <div class="rv-mission">“${esc(g.task)}”</div>
    <div class="rv-label">Says it worked on:</div>
    <div class="rv-chips">${chips}</div>
    ${g.bonus ? `<div class="rv-bonus">includes a ${g.bonus > 0 ? "+" : ""}${g.bonus} host adjustment</div>` : ""}
  </div>`;
  $("board-foot").innerHTML = `Deny it! If the table doesn't buy a claim, the host strikes the point live. <b>Space or a click on the title moves to the next case.</b>`;
}

function renderBoard() {
  const ph = phase();
  if (ph === "review") return renderReviewTV();
  $("board-eyebrow").textContent =
    ph === "guessing" ? "Guessing round" : ph === "final" ? "Final results" : "Standings";
  $("board-title").textContent =
    ph === "guessing" ? "Lock in your guesses!" : ph === "final" ? "The Final Tally" : "The Leaderboard";

  const list = ranked();
  const board = $("board");
  // short TV viewports get columns sooner: fewer rows fit under the header
  board.classList.toggle("cols2", list.length > (matchMedia("(max-height: 1040px)").matches ? 6 : 9));
  if (!list.length) {
    board.innerHTML = `<div class="board-empty">No guests yet…</div>`;
    $("board-foot").textContent = "";
    return;
  }
  board.innerHTML = list
    .map((g, idx) => {
      const mv = boardMoves[g.id] || "same";
      let moveHtml = `<span class="move same">—</span>`;
      if (mv === "new") moveHtml = `<span class="move new">NEW</span>`;
      else if (mv.startsWith("up")) moveHtml = `<span class="move up">▲ ${mv.split(":")[1]}</span>`;
      else if (mv.startsWith("down")) moveHtml = `<span class="move down">▼ ${mv.split(":")[1]}</span>`;
      const cls = idx === 0 && score(g) > 0 ? "first" : idx === list.length - 1 && list.length > 1 ? "last" : "";
      const medal = cls === "first" ? "👑 " : cls === "last" ? "💀 " : "";
      const pts = score(g);
      const detail =
        ph === "final"
          ? `${points(g)} + ${guessPoints(g, guests)}🎯`
          : `PT${pts === 1 ? "" : "S"}`;
      return `<div class="board-row ${cls}">
        <span class="rank">No. ${idx + 1}</span>${moveHtml}
        <span class="bname">${medal}${esc(g.name)}${g.checkedIn ? "" : `<small>awaiting arrival</small>`}</span>
        <span class="pts">${pts}<small>${detail}</small></span>
      </div>`;
    })
    .join("");
  $("board-foot").innerHTML =
    ph === "guessing"
      ? `🎯 Open your mission page and match every guest to the mission you think they had — <b>+1 point per correct guess</b>. Picks save automatically; guesses lock when the review round starts…`
      : `<b>The stakes —</b> ${esc(settings.punishment || "")}`;
}

/* ─────────── view rotation ─────────── */
// per-view dwell time: check-in stays rotationSec, the board flips back
// after boardSec so late arrivals never wait long for the big QR
const viewDuration = () =>
  ((view === "board" ? settings.boardSec || 60 : settings.rotationSec || 300)) * 1000;

function setView(v) {
  view = v;
  if (view === "board") {
    boardMoves = computeMoves();
    renderBoard();
    snapshotRanks();
  }
  $("view-checkin").classList.toggle("active", view === "checkin");
  $("view-board").classList.toggle("active", view === "board");
  updateOverlays();
  $("next-view-label").textContent = view === "checkin" ? "Leaderboard in" : "Check-in in";
  switchAt = Date.now() + viewDuration();
}

setInterval(() => {
  // endgame pins the leaderboard: no rotation, no countdown
  if (phase() !== "playing") {
    if (view !== "board") setView("board");
    switchAt = Date.now() + viewDuration(); // so Resume missions restarts the cycle
    updateOverlays();
    $("next-view-label").textContent =
      { review: "Review round", guessing: "Guessing round", final: "Final results" }[phase()] || "—";
    $("countdown").textContent = "—";
    $("ring-prog").style.strokeDashoffset = 0;
    return;
  }
  // host can pin a view from the admin panel — the phone is the remote
  const pin = settings.tvView || "auto";
  if (pin !== "auto") {
    if (view !== pin) setView(pin);
    switchAt = Date.now() + viewDuration(); // so Auto-rotate resumes with a fresh cycle
    $("next-view-label").textContent = "Host controlled";
    $("countdown").textContent = "—";
    $("ring-prog").style.strokeDashoffset = 0;
    updateOverlays();
    return;
  }
  // keep label + QR visibility honest even when the phase or durations
  // changed without a view flip (e.g. Resume missions from the endgame)
  $("next-view-label").textContent = view === "checkin" ? "Leaderboard in" : "Check-in in";
  updateOverlays();
  const total = viewDuration();
  let left = switchAt - Date.now();
  if (left > total) {
    // duration was shortened mid-cycle: restart the cycle with the new length
    switchAt = Date.now() + total;
    left = total;
  }
  if (left <= 0) {
    setView(view === "checkin" ? "board" : "checkin");
    return;
  }
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  $("countdown").textContent = `${m}:${String(s).padStart(2, "0")}`;
  $("ring-prog").style.strokeDashoffset = Math.max(0, 100.5 * (1 - left / total)).toFixed(1);
}, 250);

// Space / title-click: flip views while playing, advance cases during review
function advanceOrFlip() {
  if (phase() === "review" && store) {
    const { index, players } = currentReviewGuest(guests, settings);
    if (!players.length) return;
    const n = (index + 1) % players.length;
    store.updateSettings({ reviewIndex: n, reviewGuestId: players[n].id });
    return;
  }
  setView(view === "checkin" ? "board" : "checkin");
}
addEventListener("keydown", (e) => {
  if (e.code === "Space") { e.preventDefault(); advanceOrFlip(); }
});
$("title-block").addEventListener("click", advanceOrFlip);

/* ─────────── music ─────────── */
let pollTimer = null;

/* Web Playback SDK: makes this page a Spotify Connect device so audio can
   come out of the TV. Needs Premium + a DRM-capable browser; if either is
   missing the widget quietly stays display-only. */
let sdkLoading = false, sdkPlayer = null, sdkDeviceId = null, sdkStatus = "";
let playingHere = false;

function initWebPlayback() {
  if (sdkLoading || !spotify.isConnected()) return;
  sdkLoading = true;
  window.onSpotifyWebPlaybackSDKReady = () => {
    sdkPlayer = new Spotify.Player({
      name: `${settings.partyName || "Friendsmas"} TV`,
      getOAuthToken: async (cb) => {
        const t = await spotify.token();
        if (t) cb(t);
      },
      volume: 0.8,
    });
    sdkPlayer.addListener("ready", ({ device_id }) => { sdkDeviceId = device_id; sdkStatus = "ready"; });
    sdkPlayer.addListener("not_ready", () => { sdkDeviceId = null; });
    sdkPlayer.addListener("account_error", () => { sdkStatus = "premium-required"; });
    sdkPlayer.addListener("initialization_error", () => { sdkStatus = "unsupported"; });
    sdkPlayer.addListener("authentication_error", () => { sdkStatus = "auth"; });
    sdkPlayer.addListener("player_state_changed", (st) => { playingHere = !!st; });
    sdkPlayer.connect();
  };
  const s = document.createElement("script");
  s.src = "https://sdk.scdn.co/spotify-player.js";
  document.head.appendChild(s);
}

function playHereControl() {
  if (sdkStatus === "ready" && sdkDeviceId)
    return playingHere
      ? `<span class="tvtag on">📺 Playing on this TV</span>`
      : `<button class="link" id="sp-here" title="Make this TV the Spotify speaker">▶ Play here</button>`;
  if (sdkStatus === "premium-required")
    return `<span class="tvtag" title="Spotify Premium is required to play audio through the browser">Display only</span>`;
  return "";
}

function wirePlayHere() {
  document.getElementById("sp-here")?.addEventListener("click", async () => {
    try { await sdkPlayer?.activateElement?.(); } catch (_) {}
    await spotify.transferTo(sdkDeviceId);
  });
}

function renderMusicMode() {
  const mode = settings.musicMode || "spotify";
  $("music").hidden = mode !== "spotify";
  const yt = $("music-yt");
  if (mode === "youtube" && settings.youtubePlaylist) {
    const src = `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(settings.youtubePlaylist)}&autoplay=1`;
    if (yt.dataset.list !== settings.youtubePlaylist) {
      yt.dataset.list = settings.youtubePlaylist;
      yt.innerHTML = `<iframe width="360" height="203" src="${src}" frameborder="0" allow="autoplay; encrypted-media" allowfullscreen title="Party playlist"></iframe>`;
    }
    yt.hidden = false;
  } else {
    yt.hidden = true;
    yt.innerHTML = "";
    delete yt.dataset.list;
  }
  if (mode === "spotify") startPolling();
  else stopPolling();
}

function startPolling() {
  if (pollTimer) return;
  const tick = async () => {
    const el = $("music");
    if (!spotify.getClientId()) {
      el.innerHTML = `<button class="link" id="sp-setup">♫ Set up Spotify</button>`;
      $("sp-setup")?.addEventListener("click", setupSpotify);
      return;
    }
    if (!spotify.isConnected()) {
      el.innerHTML = `<button class="link" id="sp-login">♫ Connect Spotify</button>
        <button class="link" id="sp-gear" title="Change Spotify Client ID">⚙ Change ID</button>`;
      $("sp-login")?.addEventListener("click", () => spotify.login());
      $("sp-gear")?.addEventListener("click", setupSpotify);
      return;
    }
    initWebPlayback();
    const np = await spotify.nowPlaying().catch(() => null);
    if (np === undefined) {
      el.innerHTML = `<button class="link" id="sp-login">♫ Reconnect Spotify</button>
        <button class="link" id="sp-gear" title="Change Spotify Client ID">⚙ Change ID</button>`;
      $("sp-login")?.addEventListener("click", () => spotify.login());
      $("sp-gear")?.addEventListener("click", setupSpotify);
      return;
    }
    if (!np) {
      el.innerHTML = `<div class="meta"><div class="title">♫ Nothing playing</div>
        <div class="artist">Play something on Spotify…</div></div>${playHereControl()}`;
      wirePlayHere();
      return;
    }
    const pct = np.duration ? Math.min(100, (np.progress / np.duration) * 100) : 0;
    el.innerHTML = `
      ${np.art ? `<img class="art" src="${np.art}" alt="" />` : ""}
      <div class="meta">
        <div class="title">${np.playing ? `<span class="eq"><i></i><i></i><i></i></span>` : "⏸ "}${esc(np.title)}</div>
        <div class="artist">${esc(np.artist)}</div>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>${playHereControl()}`;
    wirePlayHere();
  };
  tick();
  pollTimer = setInterval(tick, 5000);
}
function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = null;
}

function setupSpotify() {
  const id = prompt(
    "Paste your Spotify app Client ID\n\n(Spotify Developer Dashboard → your app → Settings → Client ID.\nMake sure this page's URL is added as a Redirect URI — see README.)",
    spotify.getClientId()
  );
  if (id?.trim()) {
    spotify.setClientId(id);
    spotify.login();
  }
}

$("gear").addEventListener("click", () => {
  const choice = prompt(
    "Music settings:\n 1 = set Spotify Client ID + connect\n 2 = disconnect Spotify\n(Change music mode / YouTube playlist in the admin panel.)"
  );
  if (choice === "1") setupSpotify();
  if (choice === "2") { spotify.disconnect(); startPolling(); }
});

/* ─────────── boot ─────────── */
await spotify.handleRedirect(); // completes OAuth if returning from Spotify
store = await getStore();
store.onChange((data) => {
  guests = data.guests;
  settings = data.settings;
  renderAll();
});
setView("checkin");
renderWifiCard();
