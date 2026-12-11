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
  apiKey: "PASTE_YOUR_API_KEY",
  authDomain: "PASTE.firebaseapp.com",
  projectId: "PASTE_PROJECT_ID",
  storageBucket: "PASTE.appspot.com",
  messagingSenderId: "PASTE",
  appId: "PASTE",
};

export const isDemo = firebaseConfig.apiKey.startsWith("PASTE");
