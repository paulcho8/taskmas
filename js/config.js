// ──────────────────────────────────────────────────────────────
// Firebase configuration
//
// Until you paste your real Firebase config below, the site runs
// in DEMO MODE: everything works, but data only lives in the one
// browser you're using (no cross-phone sync).
//
// Setup (5 min): see README.md → "1. Firebase setup"
// ──────────────────────────────────────────────────────────────
export const firebaseConfig = {
  apiKey: "AIzaSyAG1OwTvIpA-Z4vZlGllu8TcPl-VDZNL8g",
  authDomain: "taskmas-7693a.firebaseapp.com",
  projectId: "taskmas-7693a",
  storageBucket: "taskmas-7693a.firebasestorage.app",
  messagingSenderId: "884462922478",
  appId: "1:884462922478:web:ff6b8eb4690c7140d421ff",
};

// Demo mode when no real config is set — or forced with ?demo=1 in the URL
// (safe sandbox for testing: data stays in this browser, production untouched).
export const isDemo =
  firebaseConfig.apiKey.startsWith("PASTE") ||
  new URLSearchParams(location.search).has("demo");
