// Brick wall + mantel + hanging Christmas stockings, one per guest.
// Checked-in guests get a filled stocking (cranberry / evergreen / gold,
// rotating); guests yet to arrive hang as pale linen stockings.
const rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Toe points left; leg spans x 34–102, cuff overhangs on top.
const BODY = "M34,36 L102,36 L102,100 C102,118 96,128 80,131 L48,135 C26,138 10,127 10,110 C10,96 22,88 36,86 Z";

const PALETTES = [
  { body: "url(#stRed)", text: "#fff6ee" },
  { body: "url(#stGreen)", text: "#f1f7f0" },
  { body: "url(#stGold)", text: "#463612" },
];

function stocking(hx, hy, s, g, idx) {
  let name = String(g.name || "").trim().split(/\s+/)[0];
  if (name.length > 10) name = name.slice(0, 9) + "…";
  const fs = Math.max(10, Math.min(17.5, 68 / (0.55 * Math.max(name.length, 3))));
  const p = g.checkedIn
    ? PALETTES[idx % PALETTES.length]
    : { body: "#f4f1e8", text: "#999fa3" };
  const patchOp = g.checkedIn ? 0.85 : 0.55;
  const ox = hx - 68 * s;
  const oy = hy + 8;
  return `
  <circle cx="${hx}" cy="${hy}" r="5" fill="url(#brass)"/>
  <line x1="${hx}" y1="${hy}" x2="${hx}" y2="${(oy + 18 * s).toFixed(1)}" stroke="#b9a66b" stroke-width="2.5"/>
  <g transform="translate(${ox.toFixed(1)},${oy}) scale(${s.toFixed(3)})" filter="url(#stShadow)">
    <clipPath id="sc${idx}"><path d="${BODY}"/></clipPath>
    <path d="${BODY}" fill="${p.body}" ${g.checkedIn ? "" : `stroke="#dcd7c8" stroke-width="1.5"`}/>
    <g clip-path="url(#sc${idx})">
      <ellipse cx="18" cy="118" rx="19" ry="15" fill="#f5eedc" opacity="${patchOp}"/>
      <circle cx="103" cy="110" r="17" fill="#f5eedc" opacity="${patchOp}"/>
      <rect x="0" y="36" width="140" height="9" fill="#ffffff" opacity="0.12"/>
    </g>
    <rect x="28" y="12" width="80" height="28" rx="11" fill="url(#fur)" stroke="#e8e2d3" stroke-width="1"/>
    ${[38, 52, 66, 80, 94].map((x, j) => `<circle cx="${x}" cy="${40 + (j % 2 ? 1.5 : 0)}" r="6.5" fill="url(#fur)"/>`).join("")}
    <text x="68" y="78" text-anchor="middle" font-family="'Dancing Script', cursive" font-weight="600" font-size="${fs.toFixed(1)}" fill="${p.text}">${esc(name)}</text>
  </g>`;
}

export function mantelSvg(list) {
  const W = 1000;
  const perRow = 6;
  const rows = Math.max(1, Math.ceil(list.length / perRow));
  const cols = Math.ceil(list.length / rows) || 1;
  const H = 150 + rows * 205;

  const defs = `<defs>
    <pattern id="bricks" width="128" height="64" patternUnits="userSpaceOnUse">
      <rect width="128" height="64" fill="#e7dfcd"/>
      <rect x="2" y="2" width="60" height="26" rx="2.5" fill="#f5efe2"/>
      <rect x="66" y="2" width="60" height="26" rx="2.5" fill="#f1ebdc"/>
      <rect x="-30" y="34" width="60" height="26" rx="2.5" fill="#f4ede0"/>
      <rect x="34" y="34" width="60" height="26" rx="2.5" fill="#f6f0e5"/>
      <rect x="98" y="34" width="60" height="26" rx="2.5" fill="#f0e9d9"/>
    </pattern>
    <radialGradient id="vign" cx="0.5" cy="0.4" r="0.85">
      <stop offset="0.55" stop-color="#5b4a2e" stop-opacity="0"/>
      <stop offset="1" stop-color="#5b4a2e" stop-opacity="0.12"/>
    </radialGradient>
    <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8d6c49"/><stop offset="1" stop-color="#63482d"/>
    </linearGradient>
    <linearGradient id="stRed" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#c25a51"/><stop offset="1" stop-color="#993d36"/>
    </linearGradient>
    <linearGradient id="stGreen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3e6d51"/><stop offset="1" stop-color="#27503a"/>
    </linearGradient>
    <linearGradient id="stGold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#dcb966"/><stop offset="1" stop-color="#ad873a"/>
    </linearGradient>
    <linearGradient id="fur" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eee8da"/>
    </linearGradient>
    <radialGradient id="brass" cx="0.35" cy="0.3" r="1">
      <stop offset="0" stop-color="#ecd494"/><stop offset="1" stop-color="#97772f"/>
    </radialGradient>
    <filter id="stShadow" x="-30%" y="-20%" width="160%" height="150%">
      <feDropShadow dx="0" dy="7" stdDeviation="7" flood-color="#3a2d18" flood-opacity="0.22"/>
    </filter>
    <clipPath id="frame"><rect width="${W}" height="${H}" rx="26"/></clipPath>
  </defs>`;

  let out = `<g clip-path="url(#frame)">`;
  out += `<rect width="${W}" height="${H}" fill="url(#bricks)"/>`;
  out += `<rect width="${W}" height="${H}" fill="url(#vign)"/>`;

  // mantel shelf
  out += `<rect x="0" y="80" width="${W}" height="24" fill="url(#wood)"/>
    <rect x="0" y="80" width="${W}" height="4" fill="#ffffff" opacity="0.18"/>
    <rect x="0" y="104" width="${W}" height="10" fill="#241a10" opacity="0.14"/>`;

  // pine garland swags with warm lights
  let gar = "";
  for (let x = 0; x < W; x += 200) gar += `M${x},102 Q${x + 100},170 ${x + 200},102 `;
  out += `<path d="${gar}" fill="none" stroke="#30593f" stroke-width="22" stroke-linecap="round"/>`;
  out += `<path d="${gar}" fill="none" stroke="#24492f" stroke-width="11" stroke-linecap="round" opacity="0.65"/>`;
  let lights = "";
  for (let x = 0; x < W; x += 200) {
    [[0.22, 130], [0.5, 152], [0.78, 130]].forEach(([t, y], j) => {
      lights += `<circle class="lt" cx="${(x + 200 * t).toFixed(0)}" cy="${y}" r="3.4" fill="#ffd98f" style="animation-delay:${(rnd(x + j * 7) * 2.6).toFixed(2)}s"/>`;
    });
  }
  out += lights;

  if (!list.length) {
    out += `<text x="${W / 2}" y="${H / 2 + 60}" text-anchor="middle" font-family="Inter, sans-serif" font-weight="600" font-size="22" fill="#9b9484">Add guests in the admin panel — a stocking appears for each one.</text>`;
  } else {
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const m = Math.min(cols, list.length - idx);
      if (m <= 0) break;
      const spacing = Math.min(172, (W - 90) / m);
      const s = Math.min(1.12, Math.max(0.78, (spacing - 10) / 140));
      const startX = (W - spacing * (m - 1)) / 2;
      const hy = 118 + r * 205;
      for (let j = 0; j < m; j++, idx++) {
        out += stocking(startX + j * spacing, hy, s, list[idx], idx);
      }
    }
  }

  out += `</g>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Guest stockings on the mantel">${defs}${out}</svg>`;
}
