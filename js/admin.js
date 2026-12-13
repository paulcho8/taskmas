import { getStore, points, localDemoData, reviewPlayers, currentReviewGuest } from "./store.js";
import { randomTask } from "./tasks.js";
import { isDemo } from "./config.js";

const app = document.getElementById("app");
let store, guests = [], settings = {}, storeReady = false;
let strikeStack = []; // strikes made from the review case card, for Undo
let unlocked = sessionStorage.getItem("taskmas:admin") === "1";

if (isDemo) {
  document.body.classList.add("has-demo");
  document.body.insertAdjacentHTML(
    "afterbegin",
    `<div class="demo-banner">DEMO MODE — data stays in this browser. Add your Firebase config (js/config.js) to go live.</div>`
  );
}

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(msg) {
  document.querySelector(".toast")?.remove();
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

/* ── PIN gate ───────────────────────────────────────────── */
function renderGate() {
  const pinVal = document.getElementById("pin")?.value ?? "";
  const pinHadFocus = document.activeElement?.id === "pin";
  app.innerHTML = `
    <div class="pin-gate card">
      <h1 style="margin:0">Admin</h1>
      <p style="color:var(--muted)">Enter the admin PIN</p>
      <input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="12" />
      <button class="btn" id="go" style="width:100%">Unlock</button>
      <p style="color:var(--muted);font-size:12px;margin-top:14px">Default PIN: 1225 (change it in Settings)</p>
    </div>`;
  const tryUnlock = () => {
    if (document.getElementById("pin").value === String(settings.adminPin ?? "1225")) {
      unlocked = true;
      sessionStorage.setItem("taskmas:admin", "1");
      render();
    } else toast("Wrong PIN ❌");
  };
  document.getElementById("go").addEventListener("click", tryUnlock);
  document.getElementById("pin").addEventListener("keydown", (e) => e.key === "Enter" && tryUnlock());
  const pin = document.getElementById("pin");
  pin.value = pinVal; // survive re-renders from remote data changes
  if (pinHadFocus) pin.focus();
}

/* ── main panel ─────────────────────────────────────────── */
function render() {
  if (!unlocked) return renderGate();
  // remote changes re-render constantly during a party — carry the host's
  // in-progress typing across the rebuild
  const activeEl = document.activeElement;
  const activeId = activeEl?.dataset?.focusKey;
  const activeVal = activeId && "value" in (activeEl || {}) ? activeEl.value : null;
  const draftNew = document.getElementById("new-name")?.value ?? "";
  const draftBulk = document.getElementById("bulk-names")?.value ?? "";
  const bulkOpen = !!document.getElementById("bulk") && !document.getElementById("bulk").hidden;

  // guests check in by first name, so duplicate first names break check-in
  const nameCount = {};
  for (const g of guests) {
    const key = String(g.name || "").trim().split(/\s+/)[0].toLowerCase();
    nameCount[key] = (nameCount[key] || 0) + 1;
  }

  const cards = [...guests]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((g) => {
      const pts = points(g);
      const claimChips = Object.keys(g.claims || {})
        .map((vid) => {
          const v = guests.find((x) => x.id === vid);
          return `<span class="chip">from ${esc(v?.name || "ghost")}
            <button title="Revoke" data-act="unclaim" data-id="${g.id}" data-vid="${vid}">×</button></span>`;
        })
        .join("");
      const dup = nameCount[String(g.name || "").trim().split(/\s+/)[0].toLowerCase()] > 1;
      return `<div class="gcard" data-gid="${g.id}">
        <div class="gtop">
          <div class="gname"><input value="${esc(g.name)}" data-act="rename" data-id="${g.id}" data-focus-key="name-${g.id}" />
            ${dup ? `<span class="initials-tag dup" title="Duplicate name! Guests check in by first name — make these unique (e.g. add a last initial).">duplicate ⚠</span>` : ""}</div>
          <span class="tag ${g.checkedIn ? "in" : "out"}">${g.checkedIn ? "✓ checked in" : "not here"}</span>
          ${(settings.phase || "playing") !== "playing" ? `<span class="tag ${Object.keys(g.guesses || {}).length ? "in" : "out"}">🎯 ${Object.keys(g.guesses || {}).length} guessed</span>` : ""}
          <span class="gpts">${pts} pt${pts === 1 ? "" : "s"}</span>
          <button class="btn secondary mini" data-act="togglein" data-id="${g.id}">${g.checkedIn ? "Un-check-in" : "Check in"}</button>
          <button class="btn secondary mini" data-act="reroll" data-id="${g.id}" title="New random task">🎲 New task</button>
          <button class="btn danger mini" data-act="remove" data-id="${g.id}">Remove</button>
        </div>
        <textarea data-act="task" data-id="${g.id}" data-focus-key="task-${g.id}" spellcheck="false">${esc(g.task)}</textarea>
        <div class="grow">
          ${claimChips || `<span style="color:var(--muted);font-size:13px">No points yet</span>`}
          <span style="flex:1"></span>
          <label style="color:var(--muted);font-size:13px;font-weight:700">Bonus
            <input type="number" value="${g.bonus || 0}" data-act="bonus" data-id="${g.id}" data-focus-key="bonus-${g.id}"
              style="width:64px;margin-left:6px;background:#faf9f5;color:var(--ink);border:1px solid var(--hairline);border-radius:8px;padding:5px 8px" />
          </label>
        </div>
      </div>`;
    })
    .join("");

  const phase = settings.phase || "playing";
  const phaseLabel = {
    playing: "Missions in progress",
    review: "Review round — claims on trial",
    guessing: "Guessing round",
    final: "Final results revealed",
  }[phase];
  // game flow: playing → guessing → review → final. Guesses lock when the
  // review starts, because the review discussion reveals everyone's mission.
  const phaseButtons =
    phase === "playing"
      ? `<button class="btn gold" id="ph-guess-start">🎯 End game — start guessing round</button>`
      : phase === "guessing"
        ? `<button class="btn gold" id="ph-review">🔍 Lock guesses — start review round</button>
           <button class="btn secondary" id="ph-play">↩ Resume missions</button>`
        : phase === "review"
          ? `<button class="btn secondary" id="rv-prev">◀ Prev</button>
             <button class="btn" id="rv-next">Next case ▶</button>
             <button class="btn gold" id="ph-final">🏁 Reveal final results</button>
             <button class="btn secondary" id="ph-guess">↩ Back to guessing</button>`
          : `<button class="btn secondary" id="ph-review-back">↩ Reopen review</button>
             <button class="btn secondary" id="ph-play">↩ Resume missions</button>`;

  const demo = localDemoData();
  const importCard =
    !isDemo && storeReady && guests.length === 0 && demo
      ? `<div class="card" style="border-color:var(--gold);margin-bottom:16px">
          <b>Found ${demo.guests.length} guest${demo.guests.length === 1 ? "" : "s"} saved in this browser from demo mode.</b>
          <p style="color:var(--muted);font-size:13.5px;margin:6px 0 12px">Import them (tasks, check-ins and points included) into Firebase so every device sees them?</p>
          <button class="btn" id="import-demo">⬆ Import demo data</button>
        </div>`
      : "";

  app.innerHTML = `
    <h1>Taskmas <span class="amp">Admin</span></h1>
    <p style="color:var(--muted);font-size:13.5px;margin:-14px 0 18px;line-height:1.55">
      Guests check in by typing their <b>first name</b> (case-insensitive) — add first names only,
      and keep them unique (duplicates get flagged red; add a last initial to tell two Alexes apart).
      Once a name is checked in it's locked; if someone loses access, hit <b>Un-check-in</b> and have them check in again.</p>
    ${importCard}
    <div class="card" style="margin-bottom:16px;display:flex;flex-wrap:wrap;align-items:center;gap:12px">
      <span class="initials-tag" style="font-size:12px">${phaseLabel}</span>
      <span style="flex:1"></span>
      ${phaseButtons}
    </div>
    ${phase === "review" ? (() => {
      const { player: rv, index: idx, players } = currentReviewGuest(guests, settings);
      if (!rv) return "";
      const pts = points(rv);
      const chips = Object.keys(rv.claims || {}).map((vid) => {
        const v = guests.find((x) => x.id === vid);
        return `<span class="chip">✓ ${esc(v?.name || "ghost")}
          <button title="Strike this point" data-rv-strike="${vid}">×</button></span>`;
      }).join("");
      const undo = strikeStack.length
        ? `<button class="btn secondary mini" id="rv-undo">↩ Undo strike (${esc(strikeStack[strikeStack.length - 1].victimName)})</button>`
        : "";
      return `<div class="card" style="margin-bottom:16px;border-color:var(--gold)">
        <div class="eyebrow">On the TV — case ${idx + 1} of ${players.length}</div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:8px 0 10px">
          <span style="font-size:21px;font-weight:800">${esc(rv.name)}</span>
          <span class="gpts">${pts} pt${pts === 1 ? "" : "s"}</span>
          <span style="flex:1"></span>
          <button class="btn secondary mini" id="rv-minus" title="Host adjustment −1">−1</button>
          <button class="btn secondary mini" id="rv-plus" title="Host adjustment +1">+1</button>
        </div>
        <div class="grow" style="margin-top:0">
          ${chips || `<span style="color:var(--muted);font-size:13px">No claims to review</span>`}
          ${undo}
        </div>
      </div>`;
    })() : ""}
    ${phase === "playing" ? `
    <div class="card" style="margin-bottom:16px;display:flex;flex-wrap:wrap;align-items:center;gap:10px">
      <span style="color:var(--muted);font-weight:700;font-size:13px;letter-spacing:.5px">📺 TV SHOWS</span>
      <button class="btn ${ (settings.tvView||"auto")==="auto" ? "" : "secondary"} mini" id="tv-auto">Auto-rotate</button>
      <button class="btn ${ settings.tvView==="checkin" ? "" : "secondary"} mini" id="tv-checkin">Check-in wall</button>
      <button class="btn ${ settings.tvView==="board" ? "" : "secondary"} mini" id="tv-board">Leaderboard</button>
      <span style="color:var(--faint);font-size:12px">pinned views stay until you change them</span>
    </div>` : ""}
    <div class="addrow">
      <input id="new-name" placeholder="Guest name…" data-focus-key="new-name" />
      <button class="btn" id="add">+ Add guest</button>
      <button class="btn secondary" id="bulk-toggle">Bulk add</button>
    </div>
    <div class="bulk" id="bulk" hidden>
      <div class="field"><label>One name per line</label>
        <textarea id="bulk-names" rows="5" placeholder="Alice&#10;Bob&#10;Carol"></textarea></div>
      <button class="btn" id="bulk-add" style="margin:8px 0 16px">Add all</button>
    </div>
    <div class="admin-grid">${cards || `<p style="color:var(--muted)">No guests yet — add your first above.</p>`}</div>

    <div class="admin-section">
      <h2>⚙️ Settings</h2>
      <div class="card">
        <div class="form-grid">
          <div class="field"><label>Party name (TV header)</label>
            <input id="s-party" value="${esc(settings.partyName)}" data-focus-key="s-party" /></div>
          <div class="field"><label>Check-in view (minutes)</label>
            <input id="s-rot" type="number" min="0.5" step="0.5" value="${(settings.rotationSec || 300) / 60}" data-focus-key="s-rot" /></div>
          <div class="field"><label>Leaderboard view (minutes)</label>
            <input id="s-board" type="number" min="0.5" step="0.5" value="${(settings.boardSec || 60) / 60}" data-focus-key="s-board" /></div>
          <div class="field"><label>Music mode</label>
            <select id="s-music" data-focus-key="s-music">
              <option value="spotify" ${settings.musicMode === "spotify" ? "selected" : ""}>Spotify now-playing</option>
              <option value="youtube" ${settings.musicMode === "youtube" ? "selected" : ""}>YouTube playlist</option>
              <option value="off" ${settings.musicMode === "off" ? "selected" : ""}>Off</option>
            </select></div>
          <div class="field"><label>YouTube playlist ID (for YouTube mode)</label>
            <input id="s-yt" value="${esc(settings.youtubePlaylist)}" placeholder="PLxxxxxxxx" data-focus-key="s-yt" /></div>
          <div class="field"><label>Admin PIN</label>
            <input id="s-pin" value="${esc(settings.adminPin)}" data-focus-key="s-pin" /></div>
        </div>
        <div class="field" style="margin-top:14px"><label>Punishment text (shown to all guests + on TV)</label>
          <textarea id="s-punish" data-focus-key="s-punish">${esc(settings.punishment)}</textarea></div>
        <button class="btn" id="save-settings" style="margin-top:12px">Save settings</button>
      </div>
    </div>

    <div class="admin-section">
      <h2>🧨 Danger zone</h2>
      <div class="card" style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn secondary" id="reset-checkins">Reset all check-ins</button>
        <button class="btn secondary" id="reset-scores">Reset all scores</button>
        <button class="btn secondary" id="retask-all">🎲 Re-deal all tasks</button>
        <button class="btn danger" id="nuke">Delete ALL guests</button>
      </div>
    </div>
    <p style="color:var(--muted);font-size:12.5px;margin-top:20px">
      TV page: <a style="color:var(--gold)" href="index.html">index.html</a> ·
      Guest page: <a style="color:var(--gold)" href="guest.html">guest.html</a></p>`;

  // restore drafts + focus (re-render happens on every remote change)
  const newEl = document.getElementById("new-name");
  if (newEl && draftNew) newEl.value = draftNew;
  const bulkEl = document.getElementById("bulk-names");
  if (bulkEl && draftBulk) bulkEl.value = draftBulk;
  if (bulkOpen) { const b = document.getElementById("bulk"); if (b) b.hidden = false; }
  if (activeId) {
    const el = app.querySelector(`[data-focus-key="${activeId}"]`);
    if (el) {
      if (activeVal != null && "value" in el && el.value !== activeVal) el.value = activeVal;
      el.focus();
      if (el.setSelectionRange && el.type !== "number") { const n = el.value.length; el.setSelectionRange(n, n); }
    }
  }

  wire();
}

function currentTasks() { return guests.map((g) => g.task); }

function wire() {
  const $ = (id) => document.getElementById(id);

  $("tv-auto")?.addEventListener("click", () => store.updateSettings({ tvView: "auto" }));
  $("tv-checkin")?.addEventListener("click", () => store.updateSettings({ tvView: "checkin" }));
  $("tv-board")?.addEventListener("click", () => store.updateSettings({ tvView: "board" }));

  $("ph-guess-start")?.addEventListener("click", async () => {
    if (!confirm("End the mission game and start the GUESSING round? New claims freeze and every guest's phone switches to the guess form. Picks save automatically."))
      return;
    await store.updateSettings({ phase: "guessing" });
    toast("Guessing round started 🎯");
  });
  $("ph-review")?.addEventListener("click", async () => {
    if (!confirm("Start the REVIEW round? Everyone's current guesses lock in as they are. The TV then walks through each player's claims — and reveals their mission — so the table can dispute points."))
      return;
    // freeze the case order so striking points can't reshuffle mid-argument
    const order = reviewPlayers(guests, { reviewOrder: [] }).map((g) => g.id);
    strikeStack = [];
    await store.updateSettings({ phase: "review", reviewIndex: 0, reviewOrder: order, reviewGuestId: order[0] || "" });
    toast("Review round started 🔍");
  });
  const reviewCount = () => reviewPlayers(guests, settings).length;

  // review case card: strike / undo / quick host adjustments.
  // Everything keys off the shared reviewGuestId so the admin card and the
  // TV can never act on different people.
  const rvCurrent = () => currentReviewGuest(guests, settings).player;
  app.querySelectorAll("[data-rv-strike]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const rv = rvCurrent();
      if (!rv) return;
      const vid = btn.dataset.rvStrike;
      const victim = guests.find((x) => x.id === vid);
      strikeStack.push({ guestId: rv.id, victimId: vid, victimName: victim?.name || "?" });
      await store.unclaim(rv.id, vid);
      toast(`Struck: point from ${victim?.name || "?"} ❌`);
    })
  );
  $("rv-undo")?.addEventListener("click", async () => {
    const s = strikeStack.pop();
    if (!s) return;
    await store.claim(s.guestId, s.victimId);
    toast(`Restored: point from ${s.victimName} ✓`);
  });
  $("rv-minus")?.addEventListener("click", () => {
    const rv = rvCurrent();
    if (rv) store.updateGuest(rv.id, { bonus: (rv.bonus || 0) - 1 });
  });
  $("rv-plus")?.addEventListener("click", () => {
    const rv = rvCurrent();
    if (rv) store.updateGuest(rv.id, { bonus: (rv.bonus || 0) + 1 });
  });
  const rvStep = (delta) => {
    const { index, players } = currentReviewGuest(guests, settings);
    if (!players.length) return;
    const n = (index + delta + players.length) % players.length;
    store.updateSettings({ reviewIndex: n, reviewGuestId: players[n].id });
  };
  $("rv-next")?.addEventListener("click", () => rvStep(1));
  $("rv-prev")?.addEventListener("click", () => rvStep(-1));
  $("ph-final")?.addEventListener("click", async () => {
    if (!confirm("Reveal final results? Guess points get added to mission points and everyone sees the final tally."))
      return;
    await store.updateSettings({ phase: "final" });
    toast("Final results revealed 🏁");
  });
  $("ph-guess")?.addEventListener("click", async () => {
    if (!confirm("Back to guessing? Missions already revealed on the TV stay spoiled — only do this if you started the review too early.")) return;
    await store.updateSettings({ phase: "guessing" });
    toast("Back to guessing");
  });
  $("ph-review-back")?.addEventListener("click", async () => {
    await store.updateSettings({ phase: "review" });
    toast("Review reopened 🔍");
  });
  $("ph-play")?.addEventListener("click", async () => {
    if (!confirm("Resume the mission game? Saved guesses are kept.")) return;
    await store.updateSettings({ phase: "playing" });
    toast("Missions resumed");
  });
  $("import-demo")?.addEventListener("click", async () => {
    const d = localDemoData();
    if (!d) return;
    if (!storeReady || guests.length > 0) {
      toast("The live database already has guests — import cancelled.");
      return;
    }
    if (!confirm(`Import ${d.guests.length} guests and settings from this browser's demo data into Firebase?`)) return;
    await store.importGuests(d.guests);
    // never let demo data overwrite the live PIN or game phase
    const { phase: _p, adminPin: _a, ...rest } = d.settings;
    await store.updateSettings(rest);
    toast(`Imported ${d.guests.length} guests ✓`);
  });

  $("add").addEventListener("click", async () => {
    const name = $("new-name").value.trim();
    if (!name) return;
    await store.addGuest(name, randomTask(currentTasks()));
    $("new-name").value = "";
    toast(`Added ${name} 🎄`);
  });
  $("new-name").addEventListener("keydown", (e) => e.key === "Enter" && $("add").click());
  $("bulk-toggle").addEventListener("click", () => ($("bulk").hidden = !$("bulk").hidden));
  $("bulk-add").addEventListener("click", async () => {
    const names = $("bulk-names").value.split("\n").map((s) => s.trim()).filter(Boolean);
    // track dealt missions locally: the remote snapshot can lag the loop
    const used = currentTasks();
    for (const n of names) {
      const t = randomTask(used);
      used.push(t);
      await store.addGuest(n, t);
    }
    $("bulk-names").value = "";
    toast(`Added ${names.length} guests 🎄`);
  });

  app.querySelectorAll("[data-act]").forEach((el) => {
    const { act, id, vid } = el.dataset;
    if (act === "rename")
      el.addEventListener("change", () => store.updateGuest(id, { name: el.value.trim() || "???" }));
    if (act === "task") {
      let t;
      el.addEventListener("input", () => {
        clearTimeout(t);
        t = setTimeout(() => store.updateGuest(id, { task: el.value.trim() }), 600);
      });
    }
    if (act === "bonus")
      el.addEventListener("change", () => store.updateGuest(id, { bonus: parseInt(el.value, 10) || 0 }));
    if (act === "togglein")
      el.addEventListener("click", () => {
        const g = guests.find((x) => x.id === id);
        store.updateGuest(id, { checkedIn: !g.checkedIn, checkedInAt: g.checkedIn ? null : Date.now() });
      });
    if (act === "reroll")
      el.addEventListener("click", () => {
        store.updateGuest(id, { task: randomTask(currentTasks()) });
        toast("New task dealt 🎲");
      });
    if (act === "remove")
      el.addEventListener("click", () => {
        const g = guests.find((x) => x.id === id);
        if (confirm(`Remove ${g?.name}? Their points and any points others earned from them stay as-is for others.`))
          store.removeGuest(id);
      });
    if (act === "unclaim")
      el.addEventListener("click", () => store.unclaim(id, vid));
  });

  $("save-settings").addEventListener("click", async () => {
    await store.updateSettings({
      partyName: $("s-party").value.trim() || "Christmas Party",
      rotationSec: Math.max(30, Math.round(parseFloat($("s-rot").value || "5") * 60)),
      boardSec: Math.max(30, Math.round(parseFloat($("s-board").value || "1") * 60)),
      musicMode: $("s-music").value,
      youtubePlaylist: $("s-yt").value.trim(),
      adminPin: $("s-pin").value.trim() || "1225",
      punishment: $("s-punish").value.trim(),
    });
    toast("Settings saved ✓");
  });

  $("reset-checkins").addEventListener("click", async () => {
    if (!confirm("Mark everyone as not checked in?")) return;
    for (const g of guests) await store.updateGuest(g.id, { checkedIn: false, checkedInAt: null });
    toast("Check-ins reset");
  });
  $("reset-scores").addEventListener("click", async () => {
    if (!confirm("Clear ALL claims, bonuses and guesses? This zeroes the leaderboard.")) return;
    for (const g of guests) await store.updateGuest(g.id, { claims: {}, bonus: 0, guesses: {} });
    toast("Scores reset");
  });
  $("retask-all").addEventListener("click", async () => {
    if (!confirm("Deal every guest a fresh random task?")) return;
    const used = [];
    for (const g of guests) {
      const t = randomTask(used);
      used.push(t);
      await store.updateGuest(g.id, { task: t });
    }
    toast("Tasks re-dealt 🎲");
  });
  $("nuke").addEventListener("click", async () => {
    if (!confirm("Delete ALL guests? This cannot be undone.")) return;
    if (!confirm("Really? Everything will be gone.")) return;
    for (const g of guests) await store.removeGuest(g.id);
    toast("All guests deleted");
  });
}

/* ── boot ───────────────────────────────────────────────── */
store = await getStore();
store.onChange((data) => {
  guests = data.guests;
  settings = data.settings;
  storeReady = data.ready !== false;
  render();
});
