// Soft snowfall tuned for a light background: cool-toned flakes with
// a faint halo so they read against ivory.
export function startSnow(density = 80) {
  const c = document.createElement("canvas");
  c.id = "snow";
  document.body.appendChild(c);
  const ctx = c.getContext("2d");
  let W, H, flakes;
  const reset = () => {
    W = c.width = innerWidth;
    H = c.height = innerHeight;
    flakes = Array.from({ length: density }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: 1 + Math.random() * 2.4,
      s: 0.3 + Math.random() * 0.9,
      w: Math.random() * 2 * Math.PI,
      deep: Math.random() < 0.4, // further away: smaller, bluer, slower
    }));
  };
  reset();
  addEventListener("resize", reset);
  (function tick() {
    ctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.y += f.deep ? f.s * 0.6 : f.s;
      f.w += 0.008;
      f.x += Math.sin(f.w) * 0.35;
      if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
      // halo
      ctx.globalAlpha = f.deep ? 0.18 : 0.26;
      ctx.fillStyle = "#aebdd3";
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r + 1.6, 0, 7);
      ctx.fill();
      // core
      ctx.globalAlpha = f.deep ? 0.5 : 0.85;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  })();
}
