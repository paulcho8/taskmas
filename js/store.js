// Data layer. Uses Firestore when js/config.js has a real config,
// otherwise falls back to a localStorage demo backend (single browser only).
import { firebaseConfig, isDemo } from "./config.js";

export const DEFAULT_SETTINGS = {
  partyName: "Friendsmas 2026",
  phase: "playing", // 'playing' | 'review' | 'guessing' | 'final'
  reviewIndex: 0, // which case is on the TV during the review round
  tvView: "auto", // 'auto' rotation | 'checkin' | 'board' pinned by the host
  reviewOrder: [], // case order frozen when the review round starts
  reviewGuestId: "", // authoritative: WHOSE case is up (never desyncs across screens)
  rotationSec: 300, // how long the TV stays on the check-in view
  boardSec: 60, // how long the TV stays on the leaderboard view
  musicMode: "spotify", // 'spotify' | 'youtube' | 'off'
  youtubePlaylist: "",
  punishment:
    "Last place performs a punishment chosen by the group — and the loser picks ONE other guest to do it with them. Don't finish last. Don't be pickable.",
  adminPin: "1225",
};

export function points(guest) {
  return Object.keys(guest.claims || {}).length + (guest.bonus || 0);
}

// +1 per guess that matches the target's actual mission.
export function guessPoints(guest, guests) {
  let n = 0;
  for (const [id, task] of Object.entries(guest.guesses || {})) {
    const target = guests.find((x) => x.id === id);
    if (target && target.task === task) n++;
  }
  return n;
}

// Mission points always; guess points only once results are revealed.
export function totalPoints(guest, guests, phase) {
  return points(guest) + (phase === "final" ? guessPoints(guest, guests) : 0);
}

// Case order for the review round. Frozen at review start (reviewOrder)
// so striking points mid-argument never reshuffles whose case is up;
// late check-ins get appended. Falls back to points-desc.
export function reviewPlayers(guests, settings) {
  const checked = guests.filter((g) => g.checkedIn);
  const order = settings?.reviewOrder;
  if (Array.isArray(order) && order.length) {
    const byId = new Map(checked.map((g) => [g.id, g]));
    const listed = order.map((id) => byId.get(id)).filter(Boolean);
    const rest = checked
      .filter((g) => !order.includes(g.id))
      .sort((a, b) => points(b) - points(a) || a.name.localeCompare(b.name));
    return [...listed, ...rest];
  }
  return [...checked].sort((a, b) => points(b) - points(a) || a.name.localeCompare(b.name));
}

// The single source of truth for which case is on the TV: the stored guest
// ID. Every screen resolves the same person regardless of local ordering;
// the index is only a fallback for state written by older builds.
export function currentReviewGuest(guests, settings) {
  const players = reviewPlayers(guests, settings);
  if (!players.length) return { player: null, index: 0, players };
  let index = settings?.reviewGuestId
    ? players.findIndex((g) => g.id === settings.reviewGuestId)
    : -1;
  if (index < 0) index = Math.min(Math.max(0, settings?.reviewIndex || 0), players.length - 1);
  return { player: players[index], index, players };
}
// ---------------------------------------------------------------- firebase
async function firebaseBackend() {
  const { initializeApp } = await import(
    "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"
  );
  const {
    getFirestore, collection, doc, onSnapshot, setDoc, updateDoc,
    deleteDoc, deleteField,
  } = await import(
    "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js"
  );

  const db = getFirestore(initializeApp(firebaseConfig));
  const guestsCol = collection(db, "guests");
  const settingsRef = doc(db, "settings", "app");

  let guests = [];
  let settings = { ...DEFAULT_SETTINGS };
  let ready = false; // true once the first real guests snapshot has arrived
  const listeners = new Set();
  const emit = () =>
    listeners.forEach((cb) => cb({ guests: [...guests], settings: { ...settings }, ready }));

  onSnapshot(guestsCol, (snap) => {
    guests = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    ready = true;
    emit();
  });
  onSnapshot(settingsRef, (snap) => {
    settings = { ...DEFAULT_SETTINGS, ...(snap.exists() ? snap.data() : {}) };
    emit();
  });

  return {
    demo: false,
    onChange(cb) {
      listeners.add(cb);
      cb({ guests: [...guests], settings: { ...settings }, ready });
      return () => listeners.delete(cb);
    },
    async addGuest(name, task) {
      const id = crypto.randomUUID();
      await setDoc(doc(db, "guests", id), {
        name, task, checkedIn: false, checkedInAt: null, claims: {}, bonus: 0,
        createdAt: Date.now(),
      });
      return id;
    },
    updateGuest: (id, patch) => updateDoc(doc(db, "guests", id), patch),
    removeGuest: (id) => deleteDoc(doc(db, "guests", id)),
    async importGuests(arr) {
      for (const g of arr) {
        const { id, ...data } = g;
        await setDoc(doc(db, "guests", id), data);
      }
    },
    claim: (id, victimId) =>
      updateDoc(doc(db, "guests", id), { [`claims.${victimId}`]: Date.now() }),
    unclaim: (id, victimId) =>
      updateDoc(doc(db, "guests", id), { [`claims.${victimId}`]: deleteField() }),
    updateSettings: (patch) => setDoc(settingsRef, patch, { merge: true }),
  };
}

// ------------------------------------------------------------------- demo
function demoBackend() {
  const KEY = "taskmas:db";
  const chan = "BroadcastChannel" in window ? new BroadcastChannel("taskmas") : null;
  const listeners = new Set();

  const load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { guests: {}, settings: { ...DEFAULT_SETTINGS } };
  };
  const save = (db) => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (_) {}
    chan?.postMessage("sync");
    emit(db);
  };
  const shape = (db) => ({
    guests: Object.entries(db.guests).map(([id, g]) => ({ id, ...g })),
    settings: { ...DEFAULT_SETTINGS, ...db.settings },
    ready: true, // localStorage reads are synchronous
  });
  const emit = (db) => listeners.forEach((cb) => cb(shape(db)));

  chan?.addEventListener("message", () => emit(load()));
  window.addEventListener("storage", (e) => { if (e.key === KEY) emit(load()); });

  const mutate = (fn) => { const db = load(); fn(db); save(db); };

  return {
    demo: true,
    onChange(cb) {
      listeners.add(cb);
      cb(shape(load()));
      return () => listeners.delete(cb);
    },
    async addGuest(name, task) {
      const id = crypto.randomUUID();
      mutate((db) => {
        db.guests[id] = {
          name, task, checkedIn: false, checkedInAt: null, claims: {}, bonus: 0,
          createdAt: Date.now(),
        };
      });
      return id;
    },
    async updateGuest(id, patch) {
      mutate((db) => { if (db.guests[id]) Object.assign(db.guests[id], patch); });
    },
    async removeGuest(id) { mutate((db) => { delete db.guests[id]; }); },
    async importGuests(arr) {
      mutate((db) => {
        for (const g of arr) {
          const { id, ...data } = g;
          db.guests[id] = data;
        }
      });
    },
    async claim(id, victimId) {
      mutate((db) => {
        const g = db.guests[id];
        if (g) (g.claims = g.claims || {})[victimId] = Date.now();
      });
    },
    async unclaim(id, victimId) {
      mutate((db) => { delete db.guests[id]?.claims?.[victimId]; });
    },
    async updateSettings(patch) {
      mutate((db) => { db.settings = { ...db.settings, ...patch }; });
    },
  };
}

// Guests entered while in demo mode (this browser's localStorage), so they
// can be imported into Firebase after the real config goes live.
export function localDemoData() {
  try {
    const raw = localStorage.getItem("taskmas:db");
    if (!raw) return null;
    const db = JSON.parse(raw);
    const guests = Object.entries(db.guests || {}).map(([id, g]) => ({ id, ...g }));
    return guests.length ? { guests, settings: db.settings || {} } : null;
  } catch {
    return null;
  }
}

let backendPromise;
export function getStore() {
  backendPromise ??= isDemo ? Promise.resolve(demoBackend()) : firebaseBackend();
  return backendPromise;
}
