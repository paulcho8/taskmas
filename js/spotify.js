// Spotify "now playing" via Authorization Code + PKCE (no backend needed).
// Requires a (free) Spotify developer app; its Client ID is entered once on
// the TV and stored in this browser's localStorage. See README → Spotify.
const TOKENS_KEY = "taskmas:spotifyTokens";
const CLIENT_KEY = "taskmas:spotifyClientId";
const VERIFIER_KEY = "taskmas:pkceVerifier";
// streaming + read-email/private are required by the Web Playback SDK
// (lets this page act as a Spotify Connect device and play audio);
// modify-playback lets the "Play here" button transfer playback to the TV.
const SCOPES =
  "user-read-currently-playing user-read-playback-state user-modify-playback-state streaming user-read-email user-read-private";

// Canonical form: directory URL with trailing slash, never ".../index.html",
// so only ONE redirect URI ever needs to be registered in the Spotify app.
export const redirectUri = () =>
  location.origin + location.pathname.replace(/index\.html$/, "");

export const getClientId = () => localStorage.getItem(CLIENT_KEY) || "";
export const setClientId = (id) => localStorage.setItem(CLIENT_KEY, id.trim());
export const isConnected = () => valid(load());
export function disconnect() { localStorage.removeItem(TOKENS_KEY); }

function load() {
  try { return JSON.parse(localStorage.getItem(TOKENS_KEY)); } catch { return null; }
}
function saveTokens(t) {
  const prev = load() || {};
  localStorage.setItem(TOKENS_KEY, JSON.stringify({
    access_token: t.access_token,
    refresh_token: t.refresh_token || prev.refresh_token,
    expires_at: Date.now() + (t.expires_in - 60) * 1000,
    scopes: SCOPES,
  }));
}

// Tokens granted under an older scope list can't drive the playback SDK;
// treat them as disconnected so the UI offers a clean re-login.
function valid(t) {
  return t && t.scopes === SCOPES;
}

function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function login() {
  const clientId = getClientId();
  if (!clientId) throw new Error("No Spotify client ID set");
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  const challenge = b64url(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
  );
  const p = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: SCOPES,
    redirect_uri: redirectUri(),
    code_challenge_method: "S256",
    code_challenge: challenge,
  });
  location.href = "https://accounts.spotify.com/authorize?" + p;
}

// Call on page load; exchanges ?code= if present. Returns true if handled.
export async function handleRedirect() {
  const code = new URLSearchParams(location.search).get("code");
  if (!code) return false;
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  history.replaceState({}, "", location.pathname); // clean the URL
  if (!verifier) return false;
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(),
      client_id: getClientId(),
      code_verifier: verifier,
    }),
  });
  if (res.ok) saveTokens(await res.json());
  return res.ok;
}

async function accessToken() {
  const t = load();
  if (!valid(t)) return null;
  if (Date.now() < t.expires_at) return t.access_token;
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: t.refresh_token,
      client_id: getClientId(),
    }),
  });
  if (!res.ok) { disconnect(); return null; }
  saveTokens(await res.json());
  return load().access_token;
}

// Fresh token for the Web Playback SDK's getOAuthToken callback.
export function token() {
  return accessToken();
}

// Make the given Connect device (our TV player) the active playback target.
export async function transferTo(deviceId) {
  const t = await accessToken();
  if (!t) return false;
  const res = await fetch("https://api.spotify.com/v1/me/player", {
    method: "PUT",
    headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" },
    body: JSON.stringify({ device_ids: [deviceId], play: true }),
  });
  return res.ok || res.status === 204;
}

// → { title, artist, art, progress, duration, playing } | null (nothing playing)
// → undefined when not connected / auth lost
export async function nowPlaying() {
  const token = await accessToken();
  if (!token) return undefined;
  const res = await fetch(
    "https://api.spotify.com/v1/me/player/currently-playing",
    { headers: { Authorization: "Bearer " + token } }
  );
  if (res.status === 204) return null;
  if (!res.ok) return res.status === 401 ? undefined : null;
  const d = await res.json();
  if (!d?.item) return null;
  return {
    title: d.item.name,
    artist: (d.item.artists || []).map((a) => a.name).join(", "),
    art: d.item.album?.images?.[1]?.url || d.item.album?.images?.[0]?.url || "",
    progress: d.progress_ms || 0,
    duration: d.item.duration_ms || 0,
    playing: !!d.is_playing,
  };
}
