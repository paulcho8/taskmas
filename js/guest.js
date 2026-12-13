import { getStore, points, guessPoints, totalPoints } from "./store.js";
import { startSnow } from "./snow.js";
import { isDemo } from "./config.js";

const ME_KEY = "taskmas:me";
const screen = document.getElementById("screen");
const subtitle = document.getElementById("subtitle");

let store, guests = [], settings = {};
let pendingSheet = null;
let confirmTarget = null; // guest matched by name, awaiting "Check in" tap
let resumeTarget = null; // already-checked-in guest this device may resume as
let checkinError = "";
let lastTyped = ""; // survives the confirm screen so "go back" keeps the name
let justCheckedInAt = 0; // grace window so our own check-in write can land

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
  // host hit Un-check-in: this device is signed out (small grace window so
  // our own just-submitted check-in write isn't mistaken for a reset)
  if (
    my && !my.checkedIn &&
    (settings.phase || "playing") === "playing" &&
    Date.now() - justCheckedInAt > 5000
  ) {
    localStorage.removeItem(ME_KEY);
    confirmTarget = null;
    checkinError = "The host reset your check-in — enter your name to rejoin.";
    renderEnterInitials();
    return;
  }
  if (my) {
    if (settings.phase === "review") renderReview(my);
    else if (settings.phase === "guessing") renderGuessing(my);
    else if (settings.phase === "final") renderFinal(my);
    else renderMission(my);
  } else if (confirmTarget) {
    const t = guests.find((g) => g.id === confirmTarget.id);
    if (t && !t.checkedIn) renderConfirm(t);
    else if (t) {
      // got checked in elsewhere mid-confirm — offer the resume path
      confirmTarget = null;
      resumeTarget = t;
      renderResume(t);
    } else {
      checkinError = "That guest was removed by the host.";
      confirmTarget = null;
      renderEnterInitials();
    }
  } else if (resumeTarget) {
    const t = guests.find((g) => g.id === resumeTarget.id);
    if (t && t.checkedIn) renderResume(t);
    else if (t) {
      // host reset the check-in meanwhile — back to the normal confirm
      resumeTarget = null;
      confirmTarget = t;
      renderConfirm(t);
    } else {
      checkinError = "That guest was removed by the host.";
      resumeTarget = null;
      renderEnterInitials();
    }
  } else renderEnterInitials();
}

/* ── check-in: first name ─────────────────────────────────── */
function renderEnterInitials() {
  confirmTarget = null;
  resumeTarget = null;
  subtitle.textContent = "Check in to receive your mission";
  const prevEl = document.getElementById("initials");
  const prev = prevEl?.value ?? lastTyped;
  const hadFocus = document.activeElement === prevEl;
  screen.innerHTML = `
    <div class="card checkin-card">
      <div class="snowflake">❄</div>
      <h2>What's your name?</h2>
      <p>Type your name exactly as it appears<br/>on the party list.</p>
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
    lastTyped = raw;
    if (!raw) return;
    const val = raw.toLowerCase();
    // exact match on the full stored name only (case-insensitive) —
    // no initials, no partial matches
    const match = guests.find(
      (g) => String(g.name || "").trim().toLowerCase() === val
    );
    if (!match) {
      checkinError = `No guest named “${raw}” — type it exactly as on the list, or check with your host.`;
      render();
      return;
    }
    if (match.checkedIn) {
      // phone lost its session (Safari private tab, cleared storage, new
      // device) — let the guest resume themselves instead of dead-ending
      resumeTarget = match;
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
    justCheckedInAt = Date.now();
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

// The guest is already checked in but this device doesn't know them —
// Safari drops localStorage in private tabs / in-app browsers. Honor-system
// resume: no host needed, nothing about the check-in record changes.
function renderResume(g) {
  subtitle.textContent = "Welcome back?";
  screen.innerHTML = `
    <div class="card checkin-card">
      <div class="eyebrow">Already checked in</div>
      <div class="confirm-name">${esc(g.name)}</div>
      <p>${esc(g.name)} checked in earlier. If that's you and your phone
         just forgot, pick up where you left off — your mission and
         points are safe.</p>
      <button class="btn gold" id="resume" style="width:100%;max-width:260px">Yes, it's me — resume</button>
      <div class="checkin-note">Only resume as yourself — every claim goes on
        trial in the review round, and the host sees everything.</div>
      <div class="checkin-note"><a href="#" id="back" style="color:inherit">← Not me, go back</a></div>
    </div>`;
  document.getElementById("resume").addEventListener("click", () => {
    try { localStorage.setItem(ME_KEY, g.id); } catch (_) {}
    resumeTarget = null;
    justCheckedInAt = Date.now();
    render();
  });
  document.getElementById("back").addEventListener("click", (e) => {
    e.preventDefault();
    resumeTarget = null;
    render();
  });
}

/* ── mission screen ─────────────────────────────────────── */
function renderMission(my) {
  subtitle.textContent = `Welcome, ${my.name}`;
  guessDraft = null;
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

  // only guests who are actually at the party can earn you a point
  const others = [...guests]
    .filter((g) => g.id !== my.id && g.checkedIn)
    .sort((a, b) => a.name.localeCompare(b.name));
  const chips = others.map((g) => {
    const claimed = !!(my.claims || {})[g.id];
    return `<button class="victim ${claimed ? "claimed" : ""}" data-id="${g.id}">${esc(g.name)}</button>`;
  }).join("");

  screen.innerHTML = `
    ${missionHtml}
    <div class="punish"><b>The stakes —</b> ${esc(settings.punishment || "")}</div>
    <div class="score-row">
      <h2>Score a point</h2>
      <div class="mypoints">You: <b>${myPts}</b> pt${myPts === 1 ? "" : "s"} · No. ${rank || "–"}</div>
    </div>
    <p style="color:var(--muted);font-size:13px;margin:0;line-height:1.55">
      Pulled it off on someone? Tap their name — done. Tapped by mistake? Tap again to undo.
      One point max per guest — honor system, and the host sees everything.</p>
    <div class="victims">${chips || `<span style="color:var(--muted)">No other guests yet…</span>`}</div>
    <div class="switch-link">Not ${esc(my.name)}? <a href="#" id="switch">Switch player</a></div>`;

  document.getElementById("mission-toggle")?.addEventListener("click", () => {
    missionOpen = !missionOpen;
    clearTimeout(hideTimer);
    if (missionOpen) hideTimer = setTimeout(() => { missionOpen = false; render(); }, 15000);
    render();
  });

  // discreet one-tap scoring: tap to claim, tap again to undo — no modal
  screen.querySelectorAll(".victim").forEach((btn) =>
    btn.addEventListener("click", () => {
      const victim = guests.find((g) => g.id === btn.dataset.id);
      if (!victim) return;
      if ((my.claims || {})[victim.id]) store.unclaim(my.id, victim.id);
      else store.claim(my.id, victim.id);
    })
  );

  document.getElementById("switch")?.addEventListener("click", (e) => {
    e.preventDefault();
    openSheet(
      "Switch player?",
      `This device will forget you're ${esc(my.name)}. To get back in as ${esc(my.name)}, type the name again and tap “resume”.`,
      "Switch anyway",
      async () => {
        localStorage.removeItem(ME_KEY);
        render();
      }
    );
  });
}

/* ── endgame: review round (claims on trial, watch the TV) ─ */
function renderReview(my) {
  subtitle.textContent = "Order! The review round is on 👀";
  const myClaims = Object.keys(my.claims || {})
    .map((id) => guests.find((g) => g.id === id))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
  const pts = points(my);
  screen.innerHTML = `
    <div class="card" style="padding:22px">
      <div class="eyebrow">Review round</div>
      <p style="color:var(--muted);font-size:14px;line-height:1.6;margin:8px 0 0">
        Eyes on the TV — it walks through every player's claims and <b>reveals
        their mission</b> so the table can dispute the points. Your guesses are
        locked in. If the group overrules a claim, the host strikes it live.</p>
    </div>
    <div class="score-row">
      <h2>Your claims</h2>
      <div class="mypoints">You: <b>${pts}</b> pt${pts === 1 ? "" : "s"}</div>
    </div>
    <div class="victims">${
      myClaims.map((v) => `<span class="victim claimed">${esc(v.name)}</span>`).join("") ||
      `<span style="color:var(--muted)">No claims — nothing to defend.</span>`
    }</div>
    <div class="punish" style="margin-top:18px"><b>The stakes —</b> ${esc(settings.punishment || "")}</div>`;
}

/* ── endgame: guessing round ────────────────────────────── */
// Every pick is written to the store immediately — no Save button, so nobody
// loses points because they "didn't save" before the host moved on, and a
// refresh (or another device) restores the picks from the record itself.
let guessDraft = null; // local edits survive remote re-renders between writes

function renderGuessing(my) {
  subtitle.textContent = "The game is over — time to guess!";
  if (!guessDraft) guessDraft = { ...(my.guesses || {}) };

  const targets = guests
    .filter((g) => g.id !== my.id && g.checkedIn)
    .sort((a, b) => a.name.localeCompare(b.name));
  // your own mission is no mystery to you — leave it out of the dropdowns
  const taskOptions = [...new Set(
    guests.filter((g) => g.checkedIn && g.id !== my.id).map((g) => g.task)
  )].sort();

  const rows = targets.map((t) => {
    const chosen = guessDraft[t.id] || "";
    // a mission assigned to one guest disappears from everyone else's list
    const usedElsewhere = new Set(
      Object.entries(guessDraft)
        .filter(([id]) => id !== t.id)
        .map(([, task]) => task)
    );
    const opts = taskOptions
      .filter((task) => task === chosen || !usedElsewhere.has(task))
      .map((task) => `<option value="${esc(task)}" ${task === chosen ? "selected" : ""}>${esc(task)}</option>`)
      .join("");
    return `<div class="guess-row ${chosen ? "done" : ""}">
      <div class="gr-name">${esc(t.name)}</div>
      <select data-target="${t.id}">
        <option value="">— pick their mission —</option>${opts}
      </select>
    </div>`;
  }).join("");

  const picked = targets.filter((t) => guessDraft[t.id]).length;

  screen.innerHTML = `
    <div class="card" style="padding:20px 22px">
      <div class="eyebrow">Guessing round</div>
      <p style="color:var(--muted);font-size:14px;line-height:1.6;margin:8px 0 0">
        Everyone had a secret mission all night. Match each guest to the mission
        you think they had — <b>+1 point per correct guess</b>, added to your score
        at the final reveal. Each mission can only be assigned to one guest.
        Picks save by themselves; change them until the host starts the review.</p>
    </div>
    <div class="guess-list">${rows || `<p style="color:var(--muted)">No other players to guess.</p>`}</div>
    <div style="text-align:center;color:#3e7d58;font-weight:700;font-size:13.5px;margin-top:14px">
      ${picked}/${targets.length} picked · saved automatically ✓</div>
    <div class="punish" style="margin-top:6px"><b>The stakes —</b> ${esc(settings.punishment || "")}</div>`;

  screen.querySelectorAll(".guess-row select").forEach((sel) =>
    sel.addEventListener("change", () => {
      if (sel.value) guessDraft[sel.dataset.target] = sel.value;
      else delete guessDraft[sel.dataset.target];
      store.updateGuest(my.id, { guesses: { ...guessDraft } });
      render();
    })
  );
}

/* ── endgame: final results ─────────────────────────────── */
function renderFinal(my) {
  subtitle.textContent = "Final results 🏁";
  guessDraft = null;

  const players = guests.filter((g) => g.checkedIn);
  const standings = [...players].sort(
    (a, b) => totalPoints(b, guests, "final") - totalPoints(a, guests, "final") || a.name.localeCompare(b.name)
  );
  const myRank = standings.findIndex((g) => g.id === my.id) + 1;
  const gp = guessPoints(my, guests);
  const loserIds = standings.length > 1
    ? standings.filter((g) => totalPoints(g, guests, "final") === totalPoints(standings[standings.length - 1], guests, "final")).map((g) => g.id)
    : [];

  const guessResults = guests
    .filter((g) => g.id !== my.id && g.checkedIn)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((t) => {
      const guess = (my.guesses || {})[t.id];
      const right = guess && guess === t.task;
      return `<div class="result-row ${right ? "right" : "wrong"}">
        <div class="rr-head">${right ? "✓" : "✗"} ${esc(t.name)}</div>
        <div class="rr-task">${esc(t.task)}</div>
        ${guess && !right ? `<div class="rr-guess">you guessed: ${esc(guess)}</div>` : ""}
        ${!guess ? `<div class="rr-guess">no guess</div>` : ""}
      </div>`;
    }).join("");

  const board = standings.map((g, i) => {
    const tp = totalPoints(g, guests, "final");
    const tag = i === 0 ? "👑 " : loserIds.includes(g.id) ? "💀 " : "";
    return `<div class="mini-row ${g.id === my.id ? "me" : ""}">
      <span>${i + 1}. ${tag}${esc(g.name)}</span><b>${tp}</b></div>`;
  }).join("");

  screen.innerHTML = `
    <div class="card" style="text-align:center;padding:26px 22px">
      <div class="eyebrow">Your final score</div>
      <div style="font-family:var(--accent);font-size:40px;font-weight:800;color:var(--gold-deep);margin:6px 0 2px">
        ${totalPoints(my, guests, "final")}</div>
      <div style="color:var(--muted);font-size:13.5px">
        ${points(my)} mission pt${points(my) === 1 ? "" : "s"} + ${gp} correct guess${gp === 1 ? "" : "es"} · finishing <b>No. ${myRank}</b></div>
    </div>
    <div class="score-row"><h2>Standings</h2></div>
    <div class="card" style="padding:14px 18px">${board || "—"}</div>
    ${loserIds.includes(my.id) ? `<div class="punish" style="margin-top:14px"><b>Uh oh —</b> you're in last place. ${esc(settings.punishment || "")}</div>` : `<div class="punish" style="margin-top:14px"><b>The stakes —</b> ${esc(settings.punishment || "")}</div>`}
    <div class="score-row"><h2>Your guesses</h2></div>
    <div class="guess-list">${guessResults || `<p style="color:var(--muted)">No guesses.</p>`}</div>`;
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
