#!/bin/sh
# Serve Taskmas on the home network only (Wi-Fi-only party mode).
# Guests on the same Wi-Fi open the printed URL; nobody outside can reach it.
# Note: Spotify login only works on this machine itself via the 127.0.0.1 URL
# (Spotify refuses plain-http LAN addresses as redirect URIs).
set -eu
cd "$(dirname "$0")"
PORT="${1:-8080}"
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "YOUR-LAN-IP")
echo ""
echo "  Taskmas — Wi-Fi-only party mode"
echo "  --------------------------------"
echo "  TV (this machine):  http://127.0.0.1:${PORT}/"
echo "  Guests' phones:     http://${IP}:${PORT}/guest.html"
echo "  Admin (your phone): http://${IP}:${PORT}/admin.html"
echo "  Door card:          http://${IP}:${PORT}/wifi.html"
echo ""
echo "  Ctrl+C stops the party server."
echo ""
exec python3 -m http.server "$PORT" --bind 0.0.0.0
