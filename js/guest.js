import { getStore, points } from "./store.js";
import { startSnow } from "./snow.js";
import { isDemo } from "./config.js";

const ME_KEY = "taskmas:me";
const screen = document.getElementById("screen");
const subtitle = document.getElementById("subtitle");

let store, guests = [], settings = {}, revealed = sessionStorage.getItem("taskmas:revealed") === "1";
let pendingSheet = null;

startSnow(45);
if (isDemo) {
  document.body.classList.add("has-demo");
  document.body.insertAdjacentHTML(
    "afterbegin",
    `<div class="demo-banner">DEMO MODE — data stays on this device. Add your Firebase config to go live.</div>`
  );
}

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const me = () => guests.find((g) => g.id === localStorage.getItem(ME_KEY));

function render() {
  const my = me();
  if (!my) renderPickName();
  else renderMission(my);
  if (pendingSheet) document.body.appendChild(pendingSheet);
}

/* ── check-in ───────────────────────────────────────────── */
function renderPickName() {
  subtitle.textContent = "Find your name to check in";
  if (!guests.length) {
    screen.innerHTML = `<div class="card" style="text-align:center">
      <p style="color:var(--muted)">No guests yet — ask the host to add you! 🎅</p></div>`;
    return;
  }
  const items = [...guests]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((g) =>
      `<button class="name-btn ${g.checkedIn ? "taken" : ""}" data-id="${g.id}">${esc(g.name)}</button>`
    ).join("");
  screen.innerHTML = `
    <div class="name-list">${items}</div>
    <p style="text-align:center;color:var(--muted);font-size:13px;margin-top:18px">
      Don't see your name? Ask the host to add you.</p>`;
  screen.querySelectorAll(".name-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      const g = guests.find((x) => x.id === btn.dataset.id);
      if (!g) return;
      if (g.checkedIn) {
        openSheet(
          `${esc(g.name)} already checked in`,
          "Someone already claimed this name. Is this you (maybe on a new device)?",
          "Yes, that's me",
          () => doCheckIn(g)
        );
      } else doCheckIn(g);
    })
  );
}

async function doCheckIn(g) {
  localStorage.setItem(ME_KEY, g.id);
  revealed = false;
  sessionStorage.removeItem("taskmas:revealed");
  await store.updateGuest(g.id, { checkedIn: true, checkedInAt: Date.now() });
  window.confetti?.({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
  render();
}

/* ── mission screen ─────────────────────────────────────── */
function renderMission(my) {
  subtitle.textContent = `Welcome, ${my.name}! 🤫`;
  const myPts = points(my);
  const rank =
    [...guests].sort((a, b) => points(b) - points(a)).findIndex((g) => g.id === my.id) + 1;

  const giftHtml = revealed
    ? taskCardHtml(my)
    : `<div class="gift-stage">
        <button class="gift" id="gift" aria-label="Open your gift to reveal your secret mission">
          <span class="bow">🎀</span><div class="lid"></div><div class="box"></div>
        </button>
        <div class="gift-hint">Tap the gift to reveal your secret mission…</div>
      </div>`;

  const others = [...guests]
    .filter((g) => g.id !== my.id)
    .sort((a, b) => a.name.localeCompare(b.name));
  const chips = others.map((g) => {
    const claimed = !!(my.claims || {})[g.id];
    return `<button class="victim ${claimed ? "claimed" : ""}" data-id="${g.id}" ${claimed ? "disabled" : ""}>${esc(g.name)}</button>`;
  }).join("");

  screen.innerHTML = `
    ${giftHtml}
    <div class="punish">🔥 <b>The stakes:</b> ${esc(settings.punishment || "")}</div>
    <div class="score-row">
      <h2>Score a point</h2>
      <div class="mypoints">You: <b>${myPts}</b> pt${myPts === 1 ? "" : "s"} · #${rank || "–"}</div>
    </div>
    <p style="color:var(--muted);font-size:13.5px;margin:0 0 12px">
      Pulled it off on someone? Tap their name to claim your point. One point max per guest — honor system, and the host can see everything. 👀</p>
    <div class="victims">${chips || `<span style="color:var(--muted)">No other guests yet…</span>`}</div>
    <div class="switch-link">Not ${esc(my.name)}? <a href="#" id="switch">Switch player</a></div>`;

  document.getElementById("gift")?.addEventListener("click", (e) => {
    const gift = e.currentTarget;
    gift.classList.add("open");
    window.confetti?.({ particleCount: 120, spread: 90, origin: { y: 0.45 } });
    setTimeout(() => {
      revealed = true;
      sessionStorage.setItem("taskmas:revealed", "1");
      render();
    }, 650);
  });

  screen.querySelectorAll(".victim:not(.claimed)").forEach((btn) =>
    btn.addEventListener("click", () => {
      const victim = guests.find((g) => g.id === btn.dataset.id);
      if (!victim) return;
      openSheet(
        `Got ${esc(victim.name)}? 🎯`,
        `Confirm that ${esc(victim.name)} just did your secret mission without catching on. This earns you 1 point.`,
        "Claim my point",
        async () => {
          await store.claim(my.id, victim.id);
          window.confetti?.({ particleCount: 160, spread: 100, origin: { y: 0.6 } });
        }
      );
    })
  );

  document.getElementById("switch")?.addEventListener("click", (e) => {
    e.preventDefault();
    localStorage.removeItem(ME_KEY);
    revealed = false;
    sessionStorage.removeItem("taskmas:revealed");
    render();
  });
}

function taskCardHtml(my) {
  return `<div class="task-card">
    <div class="label">🎁 YOUR SECRET MISSION</div>
    <div class="task-text">${esc(my.task)}</div>
    <div class="fine-print">Each guest who falls for it = 1 point (max one point per guest).
    Don't get caught — if they figure out it's your mission, no point for you.
    Keep this screen away from prying eyes! 🤫</div>
  </div>`;
}

/* ── confirm sheet ──────────────────────────────────────── */
function openSheet(title, body, confirmLabel, onConfirm) {
  closeSheet();
  const bg = document.createElement("div");
  bg.className = "sheet-bg";
  bg.innerHTML = `<div class="sheet">
    <h3>${title}</h3><p>${body}</p>
    <div class="row">
      <button class="btn secondary" data-x>Cancel</button>
      <button class="btn" data-ok>${confirmLabel}</button>
    </div></div>`;
  bg.addEventListener("click", (e) => { if (e.target === bg) closeSheet(); });
  bg.querySelector("[data-x]").addEventListener("click", closeSheet);
  bg.querySelector("[data-ok]").addEventListener("click", async () => {
    closeSheet();
    await onConfirm();
  });
  pendingSheet = bg;
  document.body.appendChild(bg);
}
function closeSheet() {
  pendingSheet?.remove();
  pendingSheet = null;
}

/* ── boot ───────────────────────────────────────────────── */
store = await getStore();
store.onChange((data) => {
  guests = data.guests;
  settings = data.settings;
  render();
});
