import { getStore, points } from "./store.js";
import { startSnow } from "./snow.js";
import { isDemo } from "./config.js";
import * as spotify from "./spotify.js";

let store, guests = [], settings = {};
let view = "checkin"; // 'checkin' | 'board'
let switchAt = Date.now() + 300_000;
let lastRanks = JSON.parse(localStorage.getItem("taskmas:lastRanks") || "{}");
let boardMoves = {}; // computed when board view activates

startSnow(90);
if (isDemo) {
  document.body.classList.add("has-demo");
  document.body.insertAdjacentHTML(
    "afterbegin",
    `<div class="demo-banner">DEMO MODE — data stays in this browser. Add your Firebase config (js/config.js) to sync phones. See README.</div>`
  );
}

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ── QR code ────────────────────────────────────────────── */
const guestUrl = new URL("guest.html", location.href).href;
new QRCode($("qr"), { text: guestUrl, width: 220, height: 220, correctLevel: QRCode.CorrectLevel.M });
$("qr-url").textContent = guestUrl.replace(/^https?:\/\//, "");

/* ── rendering ──────────────────────────────────────────── */
function renderAll() {
  $("party-name").textContent = `🎄 ${settings.partyName || "Christmas Party"}`;
  $("punish-mini").innerHTML = `🔥 <b>Loser alert:</b> ${esc(settings.punishment || "")}`;
  renderTree();
  renderBoard();
  renderMusicMode();
}

function renderTree() {
  const tree = $("tree");
  const sorted = [...guests].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  let html = `<div class="star">⭐</div>`;
  let i = 0, row = 1;
  while (i < sorted.length) {
    const slice = sorted.slice(i, i + row);
    html += `<div class="tree-row">${slice
      .map((g) => `<div class="ornament ${g.checkedIn ? "in" : ""}">${esc(g.name)}</div>`)
      .join("")}</div>`;
    i += row;
    row++;
  }
  if (!sorted.length)
    html += `<div style="color:var(--muted);padding:30px 10px;font-size:18px">Add guests in the admin panel 🎅</div>`;
  html += `<div class="trunk"></div>`;
  tree.innerHTML = html;
}

function ranked() {
  return [...guests].sort(
    (a, b) => points(b) - points(a) || a.name.localeCompare(b.name)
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

function renderBoard() {
  const list = ranked();
  const board = $("board");
  if (!list.length) {
    board.innerHTML = `<div class="board-empty">No guests yet… 🎅</div>`;
    $("board-foot").textContent = "";
    return;
  }
  board.innerHTML = list
    .map((g, idx) => {
      const mv = boardMoves[g.id] || "same";
      let moveHtml = `<span class="move same">—</span>`;
      if (mv === "new") moveHtml = `<span class="move new">NEW</span>`;
      else if (mv.startsWith("up")) moveHtml = `<span class="move up">▲${mv.split(":")[1]}</span>`;
      else if (mv.startsWith("down")) moveHtml = `<span class="move down">▼${mv.split(":")[1]}</span>`;
      const cls = idx === 0 && points(g) > 0 ? "first" : idx === list.length - 1 && list.length > 1 ? "last" : "";
      const medal = idx === 0 ? "👑 " : idx === list.length - 1 && list.length > 1 ? "💀 " : "";
      const pts = points(g);
      return `<div class="board-row ${cls}">
        <span class="rank">#${idx + 1}</span>${moveHtml}
        <span class="bname">${medal}${esc(g.name)}${g.checkedIn ? "" : ` <small style="color:var(--muted);font-size:.6em">not here yet</small>`}</span>
        <span class="pts">${pts}<small>pt${pts === 1 ? "" : "s"}</small></span>
      </div>`;
    })
    .join("");
  $("board-foot").innerHTML = `🔥 ${esc(settings.punishment || "")}`;
}

/* ── view rotation ──────────────────────────────────────── */
function setView(v) {
  view = v;
  if (view === "board") {
    boardMoves = computeMoves();
    renderBoard();
    snapshotRanks();
  }
  $("view-checkin").classList.toggle("active", view === "checkin");
  $("view-board").classList.toggle("active", view === "board");
  $("next-view-label").textContent = view === "checkin" ? "Leaderboard in" : "Check-in in";
  switchAt = Date.now() + (settings.rotationSec || 300) * 1000;
}

setInterval(() => {
  const total = (settings.rotationSec || 300) * 1000;
  const left = switchAt - Date.now();
  if (left <= 0) {
    setView(view === "checkin" ? "board" : "checkin");
    return;
  }
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  $("countdown").textContent = `${m}:${String(s).padStart(2, "0")}`;
  $("ring-prog").style.strokeDashoffset = (100.5 * (1 - left / total)).toFixed(1);
}, 250);

// host shortcuts: space/click header toggles views early
addEventListener("keydown", (e) => {
  if (e.code === "Space") { e.preventDefault(); setView(view === "checkin" ? "board" : "checkin"); }
});
$("party-name").addEventListener("click", () => setView(view === "checkin" ? "board" : "checkin"));

/* ── music ──────────────────────────────────────────────── */
let pollTimer = null;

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
      el.innerHTML = `<button class="link" id="sp-setup">🎵 Set up Spotify</button>`;
      $("sp-setup")?.addEventListener("click", setupSpotify);
      return;
    }
    if (!spotify.isConnected()) {
      el.innerHTML = `<button class="link" id="sp-login">🎵 Connect Spotify</button>`;
      $("sp-login")?.addEventListener("click", () => spotify.login());
      return;
    }
    const np = await spotify.nowPlaying().catch(() => null);
    if (np === undefined) {
      el.innerHTML = `<button class="link" id="sp-login">🎵 Reconnect Spotify</button>`;
      $("sp-login")?.addEventListener("click", () => spotify.login());
      return;
    }
    if (!np) {
      el.innerHTML = `<div class="meta"><div class="title">🎵 Nothing playing</div>
        <div class="artist">Play something on Spotify…</div></div>`;
      return;
    }
    const pct = np.duration ? Math.min(100, (np.progress / np.duration) * 100) : 0;
    el.innerHTML = `
      ${np.art ? `<img class="art" src="${np.art}" alt="" />` : ""}
      <div class="meta">
        <div class="title">${np.playing ? `<span class="eq"><i></i><i></i><i></i></span>` : "⏸ "}${esc(np.title)}</div>
        <div class="artist">${esc(np.artist)}</div>
        <div class="bar"><i style="width:${pct}%"></i></div>
      </div>`;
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

/* ── boot ───────────────────────────────────────────────── */
await spotify.handleRedirect(); // completes OAuth if returning from Spotify
store = await getStore();
store.onChange((data) => {
  guests = data.guests;
  settings = data.settings;
  renderAll();
});
setView("checkin");
