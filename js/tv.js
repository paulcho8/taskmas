import { getStore, points } from "./store.js";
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
const guestUrl = new URL("guest.html", location.href).href;
new QRCode($("qr"), { text: guestUrl, width: 210, height: 210, correctLevel: QRCode.CorrectLevel.M });
$("qr-url").textContent = guestUrl.replace(/^https?:\/\//, "");

/* ── rendering ──────────────────────────────────────────── */
function renderAll() {
  $("party-name").textContent = settings.partyName || "Christmas Party";
  $("punish-mini").innerHTML = `<b>The stakes —</b> ${esc(settings.punishment || "")}`;
  renderTree();
  renderBoard();
  renderMusicMode();
}

/* ─────────── the tree ─────────── */
// deterministic pseudo-random, stable between renders
const rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function starPath(cx, cy, R, r) {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r : R;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    d += `${i ? "L" : "M"}${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`;
  }
  return d + "Z";
}

function treeSvg(list) {
  const W = 640, H = 800, cx = 320;
  const topY = 118, baseY = 618;
  const hw = (y) => 16 + ((y - topY) / (baseY - topY)) * 252;

  const defs = `<defs>
    <linearGradient id="frondA" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3b6e50"/><stop offset="1" stop-color="#1e4531"/>
    </linearGradient>
    <linearGradient id="frondB" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#346549"/><stop offset="1" stop-color="#19402c"/>
    </linearGradient>
    <linearGradient id="trunkG" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7a5a3a"/><stop offset="1" stop-color="#533c23"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.16"/>
      <stop offset="0.45" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="ornGold" cx="0.35" cy="0.3" r="0.9">
      <stop offset="0" stop-color="#f8e2a6"/><stop offset="0.55" stop-color="#d1a850"/>
      <stop offset="1" stop-color="#96722b"/>
    </radialGradient>
    <linearGradient id="capG" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#dcc582"/><stop offset="1" stop-color="#a8873e"/>
    </linearGradient>
    <linearGradient id="starG" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f4dc94"/><stop offset="1" stop-color="#c19a3f"/>
    </linearGradient>
    <filter id="goldGlow" x="-60%" y="-60%" width="220%" height="220%">
      <feDropShadow dx="0" dy="0" stdDeviation="7" flood-color="#dcb968" flood-opacity="0.75"/>
    </filter>
    <filter id="starGlow" x="-80%" y="-80%" width="260%" height="260%">
      <feDropShadow dx="0" dy="0" stdDeviation="9" flood-color="#e8c977" flood-opacity="0.9"/>
    </filter>
  </defs>`;

  let out = "";
  // snow mound + trunk
  out += `<ellipse cx="${cx}" cy="${baseY + 86}" rx="210" ry="30" fill="#ffffff" opacity="0.92"/>`;
  out += `<ellipse cx="${cx}" cy="${baseY + 80}" rx="150" ry="20" fill="#eef1f4"/>`;
  out += `<rect x="${cx - 24}" y="${baseY - 10}" width="48" height="82" rx="9" fill="url(#trunkG)"/>`;

  // frond layers, bottom to top. Each layer: soft shadow behind, body with
  // rounded droopy scallops, a sheen, and snow resting along the fringe.
  const layers = 6;
  const lights = [];
  for (let i = layers - 1; i >= 0; i--) {
    const y1 = topY + ((i + 1) * (baseY - topY)) / layers;
    const y0 = Math.max(topY, y1 - (baseY - topY) / layers - 38);
    const wBot = hw(y1) * 1.04;
    const wTop = hw(y0) * 0.46;
    const teeth = 6 + i * 2;
    // fringe: valleys near y1, droopy tips below, right → left
    const pts = [];
    for (let k = 0; k <= teeth * 2; k++) {
      const x = cx + wBot - (2 * wBot * k) / (teeth * 2);
      const tip = k % 2 === 1;
      const edge = Math.abs(x - cx) / wBot; // tips droop more near the sides
      const y = tip
        ? y1 + 16 + edge * 10 + rnd(i * 97 + k) * 8
        : y1 - 2 + rnd(i * 53 + k) * 5;
      pts.push([x, y]);
    }
    // rounded fringe path segment (quadratic through each tip)
    let fringe = "";
    for (let k = 1; k + 1 < pts.length; k += 2) {
      fringe += ` Q${pts[k][0].toFixed(1)},${pts[k][1].toFixed(1)} ${pts[k + 1][0].toFixed(1)},${pts[k + 1][1].toFixed(1)}`;
    }
    const shape = (dy) =>
      `M${cx - wTop},${y0 + dy} L${cx + wTop},${y0 + dy}` +
      ` C${cx + wTop + (wBot - wTop) * 0.3},${y0 + (y1 - y0) * 0.55 + dy} ${cx + wBot * 0.98},${y1 - 18 + dy} ${pts[0][0].toFixed(1)},${pts[0][1] + dy}` +
      fringe.replace(/,(-?[\d.]+)/g, (m, y) => `,${(parseFloat(y) + dy).toFixed(1)}`) +
      ` C${cx - wBot * 0.98},${y1 - 18 + dy} ${cx - wTop - (wBot - wTop) * 0.3},${y0 + (y1 - y0) * 0.55 + dy} ${cx - wTop},${y0 + dy} Z`;
    out += `<path d="${shape(7)}" fill="#13291c" opacity="0.5"/>`;
    out += `<path d="${shape(0)}" fill="url(#${i % 2 ? "frondB" : "frondA"})"/>`;
    out += `<path d="${shape(0)}" fill="url(#sheen)"/>`;
    // snow resting on the fringe
    const snow = `M${pts[0][0].toFixed(1)},${(pts[0][1] - 4).toFixed(1)}` +
      fringe.replace(/,(-?[\d.]+)/g, (m, y) => `,${(parseFloat(y) - 4).toFixed(1)}`);
    out += `<path d="${snow}" fill="none" stroke="#ffffff" stroke-width="${7 + (i / layers) * 4}" stroke-linejoin="round" stroke-linecap="round" opacity="${0.78 + rnd(i) * 0.14}"/>`;
    // warm lights at a few fringe tips
    for (let k = 1; k < pts.length; k += 2) {
      if (rnd(i * 13 + k * 7) < 0.4) {
        lights.push(
          `<circle class="lt" cx="${pts[k][0].toFixed(1)}" cy="${(pts[k][1] - 9).toFixed(1)}" r="2.8" fill="#ffd98f" style="animation-delay:${(rnd(k * 3 + i) * 2.6).toFixed(2)}s"/>`
        );
      }
    }
  }
  out += lights.join("");

  // star topper
  out += `<path d="${starPath(cx, 84, 27, 11)}" fill="url(#starG)" filter="url(#starGlow)"/>`;

  // ornaments
  if (list.length) {
    let rows = 1;
    while ((rows * (rows + 1)) / 2 < list.length) rows++;
    const yTop = 212, yBot = Math.min(598, 320 + rows * 56);
    let idx = 0;
    for (let r = 0; r < rows && idx < list.length; r++) {
      const y = rows === 1 ? (yTop + yBot) / 2 : yTop + ((yBot - yTop) * r) / (rows - 1);
      const m = Math.min(r + 1, list.length - idx);
      const u = Math.max(28, hw(y) - 38);
      const spacing = (2 * u) / m;
      const rad = Math.max(21, Math.min(34, spacing / 2 - 5));
      for (let j = 0; j < m; j++, idx++) {
        const g = list[idx];
        const x = m === 1 ? cx : cx - u + spacing * (j + 0.5);
        out += ornament(x, y, rad, g);
      }
    }
  }

  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Guest tree">${defs}${out}</svg>`;
}

function ornament(x, y, r, g) {
  let name = String(g.name || "").trim().split(/\s+/)[0];
  if (name.length > 10) name = name.slice(0, 9) + "…";
  const fs = Math.max(8, Math.min(14, (2.7 * r) / Math.max(name.length, 3)));
  const body = g.checkedIn
    ? `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#ornGold)" filter="url(#goldGlow)"/>`
    : `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" fill-opacity="0.93" stroke="#d9d5c9" stroke-width="1.3"/>`;
  const txt = g.checkedIn ? "#43320e" : "#8a8f94";
  return `<g>
    <line x1="${x}" y1="${y - r - 13}" x2="${x}" y2="${y - r + 2}" stroke="#b9a66b" stroke-width="1.3"/>
    <rect x="${x - 5}" y="${y - r - 10}" width="10" height="9" rx="2.5" fill="url(#capG)"/>
    ${body}
    <ellipse cx="${(x - r * 0.33).toFixed(1)}" cy="${(y - r * 0.4).toFixed(1)}" rx="${(r * 0.3).toFixed(1)}" ry="${(r * 0.18).toFixed(1)}" fill="#ffffff" opacity="${g.checkedIn ? 0.55 : 0.9}"/>
    <text x="${x}" y="${y + fs * 0.36}" text-anchor="middle" font-family="Inter, sans-serif" font-weight="700" font-size="${fs.toFixed(1)}" fill="${txt}">${esc(name)}</text>
  </g>`;
}

function renderTree() {
  const sorted = [...guests].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  $("tree").innerHTML = sorted.length
    ? treeSvg(sorted)
    : `${treeSvg([])}<p style="text-align:center;color:var(--muted);margin-top:-30px">Add guests in the admin panel</p>`;
}

/* ─────────── leaderboard ─────────── */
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
      const cls = idx === 0 && points(g) > 0 ? "first" : idx === list.length - 1 && list.length > 1 ? "last" : "";
      const medal = cls === "first" ? "👑 " : cls === "last" ? "💀 " : "";
      const pts = points(g);
      return `<div class="board-row ${cls}">
        <span class="rank">No. ${idx + 1}</span>${moveHtml}
        <span class="bname">${medal}${esc(g.name)}${g.checkedIn ? "" : `<small>awaiting arrival</small>`}</span>
        <span class="pts">${pts}<small>PT${pts === 1 ? "" : "S"}</small></span>
      </div>`;
    })
    .join("");
  $("board-foot").innerHTML = `<b>The stakes —</b> ${esc(settings.punishment || "")}`;
}

/* ─────────── view rotation ─────────── */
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

addEventListener("keydown", (e) => {
  if (e.code === "Space") { e.preventDefault(); setView(view === "checkin" ? "board" : "checkin"); }
});
$("title-block").addEventListener("click", () => setView(view === "checkin" ? "board" : "checkin"));

/* ─────────── music ─────────── */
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
      el.innerHTML = `<button class="link" id="sp-setup">♫ Set up Spotify</button>`;
      $("sp-setup")?.addEventListener("click", setupSpotify);
      return;
    }
    if (!spotify.isConnected()) {
      el.innerHTML = `<button class="link" id="sp-login">♫ Connect Spotify</button>`;
      $("sp-login")?.addEventListener("click", () => spotify.login());
      return;
    }
    const np = await spotify.nowPlaying().catch(() => null);
    if (np === undefined) {
      el.innerHTML = `<button class="link" id="sp-login">♫ Reconnect Spotify</button>`;
      $("sp-login")?.addEventListener("click", () => spotify.login());
      return;
    }
    if (!np) {
      el.innerHTML = `<div class="meta"><div class="title">♫ Nothing playing</div>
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

/* ─────────── boot ─────────── */
await spotify.handleRedirect(); // completes OAuth if returning from Spotify
store = await getStore();
store.onChange((data) => {
  guests = data.guests;
  settings = data.settings;
  renderAll();
});
setView("checkin");
