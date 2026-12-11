import { getStore, points } from "./store.js";
import { startSnow } from "./snow.js";
import { isDemo } from "./config.js";

const ME_KEY = "taskmas:me";
const screen = document.getElementById("screen");
const subtitle = document.getElementById("subtitle");

let store, guests = [], settings = {};
let pendingSheet = null;
let confirmTarget = null; // guest matched by name, awaiting "Check in" tap
let checkinError = "";

startSnow(40);
if (isDemo) {
  document.body.classList.add("has-demo");
  document.body.insertAdjacentHTML(
    "afterbegin",
    `<div class="demo-banner">Demo mode — data stays on this device. Add your Firebase config to go live.</div>`
  );
}

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const me = () => guests.find((g) => g.id === localStorage.getItem(ME_KEY));

// Mission stays opaque; tap to reveal, tap again to hide, auto-hides after 15s.
let missionOpen = false;
let hideTimer = null;

function render() {
  const my = me();
  if (my) renderMission(my);
  else if (confirmTarget && guests.some((g) => g.id === confirmTarget.id && !g.checkedIn))
    renderConfirm(guests.find((g) => g.id === confirmTarget.id));
  else renderEnterInitials();
}

/* ── check-in: first name ─────────────────────────────────── */
function renderEnterInitials() {
  confirmTarget = null;
  subtitle.textContent = "Check in to receive your mission";
  const prevEl = document.getElementById("initials");
  const prev = prevEl?.value ?? "";
  const hadFocus = document.activeElement === prevEl;
  screen.innerHTML = `
    <div class="card checkin-card">
      <div class="snowflake">❄</div>
      <h2>What's your first name?</h2>
      <p>Type your first name, just like<br/>on the invite list.</p>
      <input class="initials-input" id="initials" maxlength="24" autocomplete="off"
             autocapitalize="words" spellcheck="false" placeholder="e.g. Noelle" value="${esc(prev)}" />
      <div class="checkin-err" id="err">${esc(checkinError)}</div>
      <button class="btn" id="find" style="width:100%;max-width:260px">Find me</button>
      <div class="checkin-note">Not on the list? Ask your host.</div>
    </div>`;
  const input = document.getElementById("initials");
  const submit = () => {
    checkinError = "";
    const raw = input.value.trim();
    if (!raw) return;
    const val = raw.toLowerCase();
    // match the stored name, or its first word, case-insensitively
    const match = guests.find((g) => {
      const n = String(g.name || "").trim().toLowerCase();
      return n === val || n.split(/\s+/)[0] === val;
    });
    if (!match) {
      checkinError = `No guest named “${raw}” — double-check with your host.`;
      render();
      return;
    }
    if (match.checkedIn) {
      checkinError = `${match.name} has already checked in. If that's you, ask the host to reset your check-in.`;
      render();
      return;
    }
    confirmTarget = match;
    render();
  };
  document.getElementById("find").addEventListener("click", submit);
  input.addEventListener("keydown", (e) => e.key === "Enter" && submit());
  if (hadFocus) {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
}

function renderConfirm(g) {
  subtitle.textContent = "Is this you?";
  screen.innerHTML = `
    <div class="card checkin-card">
      <div class="eyebrow">Welcome</div>
      <div class="confirm-name">${esc(g.name)}</div>
      <p>Ready to receive your secret mission?</p>
      <button class="btn gold" id="checkin" style="width:100%;max-width:260px">Check me in</button>
      <div class="checkin-note"><a href="#" id="back" style="color:inherit">← Not me, go back</a></div>
    </div>`;
  document.getElementById("checkin").addEventListener("click", async () => {
    const fresh = guests.find((x) => x.id === g.id);
    if (!fresh || fresh.checkedIn) {
      confirmTarget = null;
      checkinError = fresh ? `${fresh.name} just checked in on another device.` : "That guest was removed.";
      render();
      return;
    }
    localStorage.setItem(ME_KEY, g.id);
    confirmTarget = null;
    await store.updateGuest(g.id, { checkedIn: true, checkedInAt: Date.now() });
    window.confetti?.({ particleCount: 90, spread: 75, origin: { y: 0.6 }, colors: ["#b08a3c", "#ffffff", "#234b35", "#e8d9b0"] });
    render();
  });
  document.getElementById("back").addEventListener("click", (e) => {
    e.preventDefault();
    confirmTarget = null;
    render();
  });
}

/* ── mission screen ─────────────────────────────────────── */
function renderMission(my) {
  subtitle.textContent = `Welcome, ${my.name}`;
  const myPts = points(my);
  const rank =
    [...guests].sort((a, b) => points(b) - points(a)).findIndex((g) => g.id === my.id) + 1;

  const missionHtml = `
    <button class="mission-card ${missionOpen ? "open" : ""}" id="mission-toggle" aria-expanded="${missionOpen}">
      <div class="mc-top">
        <span class="eyebrow">Your secret mission</span>
        <span class="mc-hint">${missionOpen ? "Tap to hide" : "Tap to reveal"}</span>
      </div>
      ${missionOpen
        ? `<div class="task-text">${esc(my.task)}</div>
           <div class="fine-print">Each guest who falls for it = 1 point (max one point per guest).
           Don't get caught — if they figure out it's your mission, no point for you.
           This hides itself again in a few seconds.</div>`
        : `<div class="mc-closed"><span class="mc-ico">🎁</span>
           Tap to reveal — make sure nobody's peeking.</div>`}
    </button>`;

  const others = [...guests]
    .filter((g) => g.id !== my.id)
    .sort((a, b) => a.name.localeCompare(b.name));
  const chips = others.map((g) => {
    const claimed = !!(my.claims || {})[g.id];
    return `<button class="victim ${claimed ? "claimed" : ""}" data-id="${g.id}" ${claimed ? "disabled" : ""}>${esc(g.name)}</button>`;
  }).join("");

  screen.innerHTML = `
    ${missionHtml}
    <div class="punish"><b>The stakes —</b> ${esc(settings.punishment || "")}</div>
    <div class="score-row">
      <h2>Score a point</h2>
      <div class="mypoints">You: <b>${myPts}</b> pt${myPts === 1 ? "" : "s"} · No. ${rank || "–"}</div>
    </div>
    <p style="color:var(--muted);font-size:13px;margin:0;line-height:1.55">
      Pulled it off on someone? Tap their name to claim your point. One point max per guest —
      honor system, and the host sees everything.</p>
    <div class="victims">${chips || `<span style="color:var(--muted)">No other guests yet…</span>`}</div>
    <div class="switch-link">Not ${esc(my.name)}? <a href="#" id="switch">Switch player</a></div>`;

  document.getElementById("mission-toggle")?.addEventListener("click", () => {
    missionOpen = !missionOpen;
    clearTimeout(hideTimer);
    if (missionOpen) hideTimer = setTimeout(() => { missionOpen = false; render(); }, 15000);
    render();
  });

  screen.querySelectorAll(".victim:not(.claimed)").forEach((btn) =>
    btn.addEventListener("click", () => {
      const victim = guests.find((g) => g.id === btn.dataset.id);
      if (!victim) return;
      openSheet(
        `Got ${esc(victim.name)}?`,
        `Confirm that ${esc(victim.name)} just did your secret mission without catching on. This earns you 1 point.`,
        "Claim my point",
        async () => {
          await store.claim(my.id, victim.id);
          window.confetti?.({ particleCount: 160, spread: 100, origin: { y: 0.6 }, colors: ["#b08a3c", "#ffffff", "#234b35", "#e8d9b0"] });
        }
      );
    })
  );

  document.getElementById("switch")?.addEventListener("click", (e) => {
    e.preventDefault();
    openSheet(
      "Switch player?",
      `This device will forget you're ${esc(my.name)}. Since ${esc(my.name)} is already checked in, you'd need the host to reset that check-in to get back in as them.`,
      "Switch anyway",
      async () => {
        localStorage.removeItem(ME_KEY);
        render();
      }
    );
  });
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
